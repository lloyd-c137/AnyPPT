import { createServer } from "node:http";
import next from "next";
import { WebSocket, WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { URL } from "node:url";
import type { TranscriptSegment } from "./src/lib/contracts";
import { addMetric, advanceSession, broadcast, getSession, restoreHistory, returnToMainline, snapshot, teardown, type Session } from "./src/server/session-store";
import { predictAndGenerate } from "./src/server/intelligence";
import { createSession } from "./src/server/session-store";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT || 3000);
const app = next({ dev, hostname: "0.0.0.0", port });
const handle = app.getRequestHandler();
const webSockets = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
const sonioxStreams = new Map<WebSocket, WebSocket>();
const audioQuota = new WeakMap<WebSocket, { at: number; bytes: number }>();

function send(socket: WebSocket, type: string, data: object = {}) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, ...data }));
}

function sessionBroadcast(session: Session, type: string, data: object = {}) {
  broadcast(session, type, data);
}

function sendSnapshot(socket: WebSocket, session: Session, role: "presenter" | "audience") {
  send(socket, "snapshot", { snapshot: snapshot(session, role) });
}

function stopSpeech(socket: WebSocket, session: Session) {
  const upstream = sonioxStreams.get(socket);
  if (upstream) {
    try { upstream.send(JSON.stringify({ type: "finalize" })); } catch {}
    setTimeout(() => upstream.close(1000, "session paused"), 250);
    sonioxStreams.delete(socket);
  }
  if (session.jobs.size) addMetric(session, "generation.canceled", undefined, { count: session.jobs.size });
  session.jobs.forEach((job) => job.abort());
  session.jobs.clear();
  session.timers.forEach(clearTimeout);
  session.timers.clear();
}

function intentWorthVisual(text: string) {
  return text.length >= 88 || /\b(why|how|compare|difference|architecture|process|roadmap|question|because|therefore|for example|strategy|trade-?off)\b|为什么|怎么|如何|区别|对比|架构|流程|路线|问题|因为|因此|例如|方案|取舍|扩展/i.test(text) && text.length >= 24;
}

function startPrediction(session: Session, text: string, segment: TranscriptSegment) {
  if (session.status !== "listening" || !intentWorthVisual(text) || session.candidates.some((candidate) => candidate.sourceSegmentId === segment.id)) return;
  const previous = session.jobs.get(segment.id);
  if (previous) return;
  const last = session.lastInference.get(segment.id);
  if (last && (Date.now() - last.at < 1500 || text.length - last.text.length < 40)) return;
  session.lastInference.set(segment.id, { at: Date.now(), text });
  const controller = new AbortController();
  session.jobs.set(segment.id, controller);
  const revisionAtStart = segment.revision;
  addMetric(session, "transcript.usable", segment.id, { textLength: text.length, final: segment.final });
  void predictAndGenerate(session, text, segment.id, revisionAtStart, controller).then((result) => {
    if (!result || session.status !== "listening") return;
    if (result.candidate) sessionBroadcast(session, "candidate.updated", { candidate: result.candidate, decision: result.decision });
    else sessionBroadcast(session, "decision", { decision: result.decision });
  }).catch((error) => {
    if (controller.signal.aborted) return;
    addMetric(session, "generation.failed", segment.id, { reason: error instanceof Error ? error.message : "request_failed" });
    sessionBroadcast(session, "error.recoverable", { message: error instanceof Error ? error.message : "Slide generation failed. Existing slides remain available." });
  }).finally(() => {
    if (session.jobs.get(segment.id) === controller) session.jobs.delete(segment.id);
  });
}

function attachSoniox(socket: WebSocket, session: Session) {
  const apiKey = process.env.SONIOX_API_KEY;
  if (!apiKey) {
    session.status = "degraded";
    send(socket, "session.status", { status: session.status, message: "SONIOX_API_KEY is not configured. Add it with fnox before starting live speech." });
    return;
  }
  const upstream = new WebSocket("wss://stt-rt.soniox.com/transcribe-websocket", { headers: { Authorization: `Bearer ${apiKey}` }, handshakeTimeout: 12_000, maxPayload: 4 * 1024 * 1024 });
  sonioxStreams.set(socket, upstream);
  let stableText = "";
  let partialText = "";
  let segmentId = `${session.topicEpoch}:${randomUUID()}`;
  let revision = 0;
  let startMs = 0;
  let endMs = 0;
  let speakerIds = new Set<string>();
  let seenTokens = new Set<string>();
  let lastSignature = "";
  let lastFinalAt = -1;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  const clearDebounce = () => {
    if (!debounce) return;
    clearTimeout(debounce);
    session.timers.delete(debounce);
    debounce = undefined;
  };

  const replaceTranscript = (final: boolean) => {
    const text = `${stableText}${partialText}`.replace(/\s+/g, " ").trim();
    if (!text) return;
    if (/\b(actually|wait|sorry|i mean|correction)\b|其实|等一下|不对|我是说|更正/i.test(text) && session.priorStableText && !segmentId.includes("corrected")) {
      session.topicEpoch++;
      for (const job of session.jobs.values()) job.abort(new Error("The speaker corrected their direction."));
      if (session.jobs.size) addMetric(session, "generation.canceled", segmentId, { count: session.jobs.size, reason: "correction" });
      session.jobs.clear();
      session.candidates = session.candidates.filter((candidate) => candidate.status === "locked");
      segmentId = `${session.topicEpoch}:corrected-${randomUUID()}`;
      revision = 0;
      sessionBroadcast(session, "candidate.invalidated", { reason: "The live direction changed." });
    }
    revision++;
    const segment: TranscriptSegment = { id: segmentId, revision, startMs, endMs, text, final, speakerId: speakerIds.size === 1 ? `speaker-${[...speakerIds][0]}` : null };
    const obsoleteJobs = [...session.jobs.entries()].filter(([jobSegmentId]) => jobSegmentId !== segment.id);
    for (const [jobSegmentId, controller] of obsoleteJobs) {
      controller.abort(new Error("A newer transcript segment superseded this prediction."));
      session.jobs.delete(jobSegmentId);
    }
    if (obsoleteJobs.length) addMetric(session, "generation.canceled", segment.id, { count: obsoleteJobs.length, reason: "new_transcript_segment" });
    session.currentPartial = segment;
    if (final) {
      session.transcripts.push(segment);
      session.transcripts = session.transcripts.slice(-100);
      addMetric(session, "utterance.ended", segmentId, { utteranceEndAt: Date.now(), segmentEndMs: endMs });
      sessionBroadcast(session, "transcript.final", { segment });
      clearDebounce();
      if (!session.candidates.some(({ sourceSegmentId }) => sourceSegmentId === segmentId) && !session.jobs.has(segmentId)) startPrediction(session, text, segment);
      segmentId = `${session.topicEpoch}:${randomUUID()}`;
      stableText = "";
      partialText = "";
      speakerIds = new Set();
      seenTokens = new Set();
      session.priorStableText = text;
      return;
    }
    sessionBroadcast(session, "transcript.partial", { segment });
    clearDebounce();
    const scheduled = setTimeout(() => {
      session.timers.delete(scheduled);
      if (session.currentPartial?.id !== segmentId || session.currentPartial.revision !== revision || session.currentPartial.final) return;
      startPrediction(session, session.currentPartial.text, session.currentPartial);
    }, 650);
    debounce = scheduled;
    session.timers.add(scheduled);
  };

  upstream.on("open", () => {
    upstream.send(JSON.stringify({ model: "stt-rt-v6", audio_format: "pcm_s16le", sample_rate: 16000, num_channels: 1, language_hints: ["en", "zh"], enable_speaker_diarization: true, enable_endpoint_detection: true, max_endpoint_delay_ms: 1400, client_reference_id: session.id }));
    session.status = "listening";
    addMetric(session, "session.listening");
    send(socket, "session.status", { status: session.status });
  });
  upstream.on("message", (raw) => {
    let response: { tokens?: { text?: string; is_final?: boolean; start_ms?: number; end_ms?: number; speaker?: string }[]; final_audio_proc_ms?: number; total_audio_proc_ms?: number; error_code?: number; error_message?: string };
    try { response = JSON.parse(raw.toString()); } catch { return; }
    if (response.error_message) {
      session.status = "degraded";
      sessionBroadcast(session, "session.status", { status: session.status, message: "The speech provider returned an error. Existing slides remain available." });
      return;
    }
    const tokens = response.tokens ?? [];
    const signature = JSON.stringify([response.final_audio_proc_ms, response.total_audio_proc_ms, tokens.map(({ text, is_final, start_ms, end_ms, speaker }) => [text, is_final, start_ms, end_ms, speaker])]);
    if (signature === lastSignature) return;
    lastSignature = signature;
    const finals = tokens.filter((token) => token.is_final);
    const provisional = tokens.filter((token) => !token.is_final);
    if (finals.length || provisional.length) {
      const timed = tokens.filter((token) => typeof token.start_ms === "number");
      if (!stableText && !partialText) startMs = timed[0]?.start_ms ?? endMs;
      if (timed.length) endMs = timed[timed.length - 1]?.end_ms ?? endMs;
      for (const token of finals) {
        const key = `${token.start_ms}:${token.end_ms}:${token.text}`;
        if (seenTokens.has(key)) continue;
        seenTokens.add(key);
        stableText += token.text ?? "";
        if (token.speaker) speakerIds.add(token.speaker);
      }
      partialText = provisional.map((token) => {
        if (token.speaker) speakerIds.add(token.speaker);
        return token.text ?? "";
      }).join("");
      replaceTranscript(false);
    }
    const finalAt = response.final_audio_proc_ms ?? -1;
    const totalAt = response.total_audio_proc_ms ?? -2;
    if (stableText.trim() && finalAt >= totalAt && totalAt >= 0 && finalAt > lastFinalAt) {
      lastFinalAt = finalAt;
      partialText = "";
      replaceTranscript(true);
    }
  });
  upstream.on("error", () => {
    if (sonioxStreams.get(socket) !== upstream) return;
    session.status = "degraded";
    send(socket, "session.status", { status: session.status, message: "Speech connection failed. Your prepared slides are still available." });
  });
  upstream.on("close", () => {
    if (sonioxStreams.get(socket) === upstream) sonioxStreams.delete(socket);
    if (session.status === "listening") {
      session.status = "degraded";
      send(socket, "session.status", { status: session.status, message: "Speech connection closed. Reconnect or continue with prepared slides." });
    }
  });
}

async function readJson(request: import("node:http").IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 45 * 1024 * 1024) throw new Error("Request is too large.");
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function json(response: import("node:http").ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}

function apiRequest(request: import("node:http").IncomingMessage, response: import("node:http").ServerResponse) {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const origin = request.headers.origin;
  if (origin && new URL(origin).host !== request.headers.host) return json(response, 403, { error: "Cross-origin request rejected." });
  if (url.pathname === "/api/status" && request.method === "GET") return json(response, 200, { speech: Boolean(process.env.SONIOX_API_KEY), generation: Boolean(process.env.DEEPSEEK_API_KEY), model: process.env.DEEPSEEK_MODEL || "deepseek-chat" });
  if (url.pathname === "/api/sessions" && request.method === "POST") {
    const session = createSession();
    return json(response, 201, { id: session.id, presenterToken: session.presenterToken, audienceToken: session.audienceToken });
  }
  const route = url.pathname.match(/^\/api\/sessions\/([^/]+)(?:\/(.*))?$/);
  if (!route) return json(response, 404, { error: "Not found." });
  const [, id, tail = ""] = route;
  const session = getSession(decodeURIComponent(id));
  const access = request.headers.authorization?.replace(/^Bearer\s+/i, "") ?? "";
  if (!session || (access !== session.presenterToken && access !== session.audienceToken)) return json(response, 404, { error: "Session not found." });
  if (tail === "snapshot" && request.method === "GET") return json(response, 200, snapshot(session, access === session.audienceToken ? "audience" : "presenter"));
  if (tail === "materials" && request.method === "POST" && access === session.presenterToken) {
    return void (async () => {
      try {
        const body = await readJson(request) as { files?: { name: string; data: string }[] };
        const files = body.files ?? [];
        if (!files.length || files.some((file) => typeof file.name !== "string" || typeof file.data !== "string")) return json(response, 400, { error: "Choose a PDF, Markdown, or text file." });
        if (files.length > 10 || files.some((file) => file.data.length > 28 * 1024 * 1024)) return json(response, 413, { error: "Import up to 10 files, each under 20 MB." });
        const added: string[] = [];
        for (const file of files) {
          const name = file.name.slice(0, 160);
          const extension = name.toLowerCase().split(".").pop();
          const bytes = Buffer.from(file.data, "base64");
          if (extension === "pdf") {
            if (bytes.subarray(0, 5).toString() !== "%PDF-") return json(response, 415, { error: `${name} is not a valid PDF.` });
            const documentId = randomUUID();
            const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
            const parsed = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
            if (parsed.numPages > 100) return json(response, 413, { error: `${name} exceeds the 100-page limit.` });
            session.documents.push({ id: documentId, name, bytes: new Uint8Array(bytes) });
            for (let pageNumber = 1; pageNumber <= parsed.numPages; pageNumber++) {
              const page = await parsed.getPage(pageNumber);
              const text = (await page.getTextContent()).items.map((item) => "str" in item ? item.str : "").join(" ").replace(/\s+/g, " ").trim();
              session.mainline.push({ id: `${documentId}:${pageNumber}`, title: text.slice(0, 80) || `Page ${pageNumber}`, text, index: session.mainline.length, documentId, pageNumber });
            }
            added.push(`${name} · ${parsed.numPages} pages`);
          } else if (extension === "md" || extension === "txt") {
            const text = bytes.toString("utf8").slice(0, 500_000);
            session.materials.push({ id: randomUUID(), name, text });
            added.push(name);
          } else return json(response, 415, { error: `${name}: use PDF, Markdown, or TXT.` });
        }
        return json(response, 200, { added, pageCount: session.mainline.length, materialCount: session.materials.length });
      } catch (error) {
        return json(response, 400, { error: error instanceof Error && error.message === "Request is too large." ? error.message : "Could not parse these materials. Check that the files are valid PDF, Markdown, or TXT." });
      }
    })();
  }
  if (tail.startsWith("document/") && request.method === "GET") {
    const documentId = tail.slice("document/".length);
    const document = session.documents.find((item) => item.id === documentId);
    if (!document) return json(response, 404, { error: "Not found." });
    response.writeHead(200, { "Content-Type": "application/pdf", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    return response.end(Buffer.from(document.bytes));
  }
  if (!tail && request.method === "DELETE" && access === session.presenterToken) {
    teardown(session);
    return json(response, 200, { ended: true });
  }
  return json(response, 404, { error: "Not found." });
}

function navigate(session: Session, message: Record<string, unknown>) {
  const commandAt = Date.now();
  const commandId = typeof message.commandId === "string" ? message.commandId : "";
  if (!commandId || session.commandIds.has(commandId)) {
    addMetric(session, "navigation.ignored", undefined, { reason: "missing_or_duplicate_command_id", commandAt });
    return;
  }
  session.commandIds.add(commandId);
  if (session.commandIds.size > 500) session.commandIds.delete(session.commandIds.values().next().value!);
  if (message.expectedDisplayVersion !== undefined && message.expectedDisplayVersion !== session.displayVersion) {
    addMetric(session, "navigation.ignored", undefined, { reason: "stale_display_version", commandAt, displayVersion: session.displayVersion });
    return;
  }
  const committed = advanceSession(session, typeof message.candidateId === "string" ? message.candidateId : undefined);
  addMetric(session, "navigation.command", undefined, { commandId, commandAt, displayVersion: session.displayVersion, committed });
}

app.prepare().then(() => {
  const server = createServer((request, response) => request.url?.startsWith("/api/") ? apiRequest(request, response) : handle(request, response));
  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    if (url.pathname !== "/ws/session") return;
    if (request.headers.origin && new URL(request.headers.origin).host !== request.headers.host) return socket.destroy();
    webSockets.handleUpgrade(request, socket, head, (client) => webSockets.emit("connection", client, request, url));
  });
  webSockets.on("connection", (socket: WebSocket & { anypptRole?: "presenter" | "audience" }, _request) => {
    const url = new URL(_request.url ?? "/", `http://${_request.headers.host ?? "localhost"}`);
    const session = getSession(url.searchParams.get("sessionId") ?? "");
    const protocols = (_request.headers["sec-websocket-protocol"] ?? "").split(",").map((part: string) => part.trim());
    const credential = protocols.find((part: string) => part.startsWith("anyppt."));
    const [scheme, role, access] = credential?.split(".") ?? [];
    if (!session || scheme !== "anyppt" || (role !== "presenter" && role !== "audience") || access !== (role === "presenter" ? session.presenterToken : session.audienceToken)) {
      socket.close(1008, "unauthorized session");
      return;
    }
    socket.anypptRole = role;
    session.peers.add(socket);
    sendSnapshot(socket, session, role);
    socket.on("message", (payload, isBinary) => {
      if (role === "audience") {
        if (!isBinary) {
          try {
            const message = JSON.parse(payload.toString());
            if (message.type === "display.rendered" && Number.isInteger(message.displayVersion)) {
              session.displayAck.set(message.displayVersion, Date.now());
              addMetric(session, "audience.rendered", undefined, { displayVersion: message.displayVersion, audienceAckAt: Date.now(), renderMs: Number(message.renderMs) || null });
            }
          } catch {}
        }
        return;
      }
      if (isBinary) {
        const quota = audioQuota.get(socket) ?? { at: Date.now(), bytes: 0 };
        if (Date.now() - quota.at > 1000) { quota.at = Date.now(); quota.bytes = 0; }
        quota.bytes += Array.isArray(payload) ? Buffer.concat(payload).byteLength : payload instanceof ArrayBuffer ? payload.byteLength : ArrayBuffer.isView(payload) ? payload.byteLength : 0;
        audioQuota.set(socket, quota);
        if (quota.bytes > 64 * 1024) {
          stopSpeech(socket, session);
          session.status = "degraded";
          send(socket, "session.status", { status: session.status, message: "Microphone stream exceeded the local audio limit." });
          return;
        }
        const upstream = sonioxStreams.get(socket);
        if (upstream?.readyState === WebSocket.OPEN) upstream.send(payload, { binary: true });
        return;
      }
      let message: Record<string, unknown>;
      try { message = JSON.parse(payload.toString()); } catch { return; }
      if (message.type === "session.start" || message.type === "session.resume") {
        if (!process.env.SONIOX_API_KEY) {
          session.status = "degraded";
          send(socket, "session.status", { status: session.status, message: "SONIOX_API_KEY is not configured. Add it with fnox before starting live speech." });
        } else {
          if (session.status === "degraded" || session.status === "paused") session.status = "ready";
          attachSoniox(socket, session);
        }
      } else if (message.type === "session.pause") {
        stopSpeech(socket, session);
        session.status = "paused";
        addMetric(session, "session.paused");
        sessionBroadcast(session, "session.status", { status: session.status });
      } else if (message.type === "session.stop") {
        stopSpeech(socket, session);
        session.status = "ended";
        session.candidates = [];
        session.transcripts = [];
        session.currentPartial = null;
        addMetric(session, "session.stopped");
        sessionBroadcast(session, "session.status", { status: session.status });
      } else if (message.type === "navigation.next") navigate(session, message);
      else if (message.type === "navigation.prev") {
        if (session.displayHistoryCursor > 0) restoreHistory(session, session.displayHistoryCursor - 1);
      } else if (message.type === "navigation.return") {
        returnToMainline(session);
      } else if (message.type === "candidate.lock") {
        const candidate = session.candidates.find((item) => item.id === message.candidateId);
        if (candidate) {
          candidate.status = "locked";
          session.revision++;
          sessionBroadcast(session, "candidate.updated", { candidate });
        }
      } else if (message.type === "candidate.unlock") {
        const candidate = session.candidates.find((item) => item.id === message.candidateId);
        if (candidate?.status === "locked") {
          candidate.status = "ready";
          session.revision++;
          sessionBroadcast(session, "candidate.updated", { candidate });
        }
      } else if (message.type === "candidate.skip") {
        const id = String(message.candidateId ?? "");
        session.candidates = session.candidates.filter((item) => item.id !== id || item.status === "locked");
        session.revision++;
        sessionBroadcast(session, "candidate.skipped", { candidateId: id });
      } else if (message.type === "snapshot.get") sendSnapshot(socket, session, "presenter");
    });
    socket.on("close", () => {
      session.peers.delete(socket);
      if (role === "presenter") stopSpeech(socket, session);
    });
    socket.on("error", () => {
      session.peers.delete(socket);
      if (role === "presenter") stopSpeech(socket, session);
    });
  });
  server.listen(port, "0.0.0.0", () => console.log(`AnyPPT ready on http://localhost:${port}`));
});
