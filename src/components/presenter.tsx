"use client";

import { useEffect, useRef, useState } from "react";
import { Simulator } from "@/components/simulator";
import { ConsoleOverview, ConsoleActivity, CandidateReadiness, candidateExpired, type ConsoleStatus } from "@/components/console-status";
import { SlideCanvas } from "@/components/slides/slide-canvas";
import type { Candidate, Slide, TranscriptSegment } from "@/lib/contracts";

type DisplaySlide = Slide | { id: string; kind: "original"; title: string; text: string; index: number; pageNumber: number; documentId: string } | null;
type Snapshot = { console?: ConsoleStatus; theme: "light" | "dark"; status: string; displayVersion: number; visibleSlide: DisplaySlide; candidates: Candidate[]; transcripts: TranscriptSegment[]; mainline: { id: string; title: string; index: number }[]; mainCursor: number; branchAnchor: number | null; metrics: { type: string; at: number; detail?: Record<string, unknown> }[] };

function CandidateActions({ candidate, onLock, onSkip }: { candidate: Candidate; onLock: (candidate: Candidate) => void; onSkip: (candidate: Candidate) => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(timer); }, []);
  const expired = candidateExpired(candidate, now);
  const locked = candidate.status === "locked";
  const unavailable = !locked && (!candidate.previewed || expired);
  return <div className="candidate-actions">
    <button disabled={unavailable} onClick={() => onLock(candidate)}>{locked ? "Unlock" : !candidate.previewed ? "Rendering preview" : expired ? "Expired" : "Lock candidate"}</button>
    <button onClick={() => onSkip(candidate)}>Skip</button>
  </div>;
}

export function Presenter({ id }: { id: string }) {
  const [token, setToken] = useState("");
  const [audienceToken, setAudienceToken] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState("");
  const [connection, setConnection] = useState("connecting");
  const [error, setError] = useState("");
  const [inputSource, setInputSource] = useState("simulator");
  const [generating, setGenerating] = useState(false);
  const [runtime, setRuntime] = useState<ConsoleStatus | null>(null);
  const [modelConfigured, setModelConfigured] = useState<boolean | null>(null);
  const [modelName, setModelName] = useState("");
  const [speechReady, setSpeechReady] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [showTranscript, setShowTranscript] = useState(true);
  const socketRef = useRef<WebSocket | null>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const candidateIdRef = useRef("");
  const snapshotRef = useRef<Snapshot | null>(null);

  useEffect(() => { candidateIdRef.current = selectedCandidate; }, [selectedCandidate]);
  useEffect(() => { snapshotRef.current = snapshot; }, [snapshot]);
  useEffect(() => { fetch("/api/status").then((response) => response.json()).then((status: { speech?: boolean; generation?: boolean; model?: string }) => { setSpeechReady(status.speech === true); setModelConfigured(status.generation === true); setModelName(status.model ?? ""); }).catch(() => setSpeechReady(false)); }, []);

  useEffect(() => {
    const access = sessionStorage.getItem(`anyppt:${id}:presenter`) ?? "";
    setInputSource(sessionStorage.getItem(`anyppt:${id}:input`) || "simulator");
    setToken(access);
    setAudienceToken(sessionStorage.getItem(`anyppt:${id}:audience`) ?? "");
    if (!access) { setError("Presenter access is available only in the browser tab that started the session."); setConnection("expired"); return; }
    let disposed = false;
    let retry = 0;
    const connect = () => {
      if (disposed) return;
      const scheme = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${scheme}://${location.host}/ws/session?sessionId=${id}`, `anyppt.presenter.${access}`);
      socketRef.current = ws;
      ws.onopen = () => { retry = 0; setConnection("connected"); ws.send(JSON.stringify({ type: "session.configure", theme: sessionStorage.getItem(`anyppt:${id}:theme`) || "light" })); ws.send(JSON.stringify({ type: "snapshot.get" })); };
      ws.onmessage = (event) => {
        let message: Record<string, unknown>;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === "snapshot") {
          const value = message.snapshot as Snapshot;
          setSnapshot(value);
          setRuntime(value.console ?? null);
          setGenerating(Boolean(value.console?.jobs.length));
          setConnection(value.status === "degraded" ? "degraded" : "connected");
        } else if (message.type === "console.status") {
          const state = message.console as ConsoleStatus;
          setRuntime(state);
          setGenerating(state.jobs.length > 0);
          setSnapshot((current) => current ? { ...current, status: state.status, transcripts: state.status === "ended" ? [] : current.transcripts, mainCursor: state.mainCursor, branchAnchor: state.branchAnchor, candidates: state.candidates.map((candidate) => { const prior = current.candidates.find((item) => item.id === candidate.id); return prior ? { ...candidate, slide: prior.slide } as Candidate : candidate; }) } : current);
        } else if (message.type === "session.status") {
          const status = String(message.status || "unknown");
          setSnapshot((current) => current ? { ...current, status } : current);
          setConnection(status === "degraded" ? "degraded" : status === "listening" ? "connected" : "connected");
          if (status === "degraded") {
            setError(String(message.message || "A live service is unavailable."));
            void releaseAudio();
          } else if (status === "listening") setError("");
        } else if (message.type === "transcript.partial" || message.type === "transcript.final") {
          const segment = message.segment as TranscriptSegment;
          setSnapshot((current) => {
            if (!current) return current;
            const transcripts = current.transcripts.filter((item) => item.id !== segment.id).concat(segment).slice(-30);
            return { ...current, transcripts };
          });
        } else if (message.type === "candidate.updated") {
          const candidate = message.candidate as Candidate;
          setSnapshot((current) => current ? { ...current, candidates: [...current.candidates.filter((item) => item.id !== candidate.id), candidate].slice(-3) } : current);
          if (!candidateIdRef.current) setSelectedCandidate(candidate.id);
          setError("");
        } else if (message.type === "candidate.skipped") {
          const candidateId = String(message.candidateId || "");
          setSnapshot((current) => current ? { ...current, candidates: current.candidates.filter((item) => item.id !== candidateId) } : current);
          if (candidateIdRef.current === candidateId) setSelectedCandidate("");
        } else if (message.type === "display.committed") {
          const slide = message.slide as DisplaySlide;
          setSnapshot((current) => current ? { ...current, candidates: current.candidates.filter((candidate) => candidate.slide.id !== slide?.id), visibleSlide: slide, displayVersion: Number(message.displayVersion), mainCursor: typeof message.mainCursor === "number" ? message.mainCursor : current.mainCursor } : current);
          setError("");
          if (message.kind === "generated") setSelectedCandidate("");
        } else if (message.type === "generation.status") {
          setGenerating(message.active === true);
        } else if (message.type === "decision") {
          setError("");
        } else if (message.type === "candidate.invalidated") {
          setSelectedCandidate("");
          const invalidated = Array.isArray(message.candidateIds) ? message.candidateIds : [];
          setSnapshot((current) => current ? { ...current, candidates: message.all ? [] : current.candidates.filter((candidate) => !invalidated.includes(candidate.id)) } : current);
        } else if (message.type === "error.recoverable") {
          setError(String(message.message || "Slide generation failed."));
        }
      };
      ws.onclose = (event) => {
        if (disposed) return;
        if (event.code === 1008) {
          setConnection("expired");
          setError("This session is no longer available. Restarting the local server clears its in-memory sessions.");
          void releaseAudio();
          return;
        }
        setConnection("reconnecting");
        void releaseAudio();
        reconnectRef.current = setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
      };
      ws.onerror = () => setConnection("reconnecting");
    };
    connect();
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable) return;
      if (target && /INPUT|TEXTAREA|SELECT|BUTTON/.test(target.tagName)) return;
      if (["ArrowRight", "PageDown", " "].includes(event.key)) { event.preventDefault(); advance(); }
      else if (["ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); send({ type: "navigation.prev" }); }
      else if (event.key.toLowerCase() === "l") { const candidate = snapshotRef.current?.candidates.find((item) => item.id === candidateIdRef.current); if (candidate && (candidate.status === "locked" || !candidateExpired(candidate))) send({ type: candidate.status === "locked" ? "candidate.unlock" : "candidate.lock", candidateId: candidate.id }); }
      else if (event.key.toLowerCase() === "s") send({ type: "candidate.skip", candidateId: candidateIdRef.current });
      else if (event.key === "ArrowUp") { event.preventDefault(); send({ type: "navigation.return" }); }
      else if (event.key === "ArrowDown" && snapshotRef.current?.candidates[0]) { event.preventDefault(); setSelectedCandidate(snapshotRef.current.candidates[0].id); }
    };
    window.addEventListener("keydown", onKey);
    return () => { disposed = true; window.removeEventListener("keydown", onKey); if (reconnectRef.current) clearTimeout(reconnectRef.current); socketRef.current?.close(); void releaseAudio(); };
    // Functions intentionally read live refs; the socket is created once per session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function send(message: object) { if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify(message)); }

  function advance() {
    const current = snapshotRef.current;
    if (!current) return;
    send({ type: "navigation.next", commandAt: Date.now(), commandId: crypto.randomUUID(), expectedDisplayVersion: current.displayVersion, candidateId: candidateIdRef.current || undefined });
  }

  async function releaseAudio() {
    workletRef.current?.disconnect();
    workletRef.current = null;
    contextRef.current?.close().catch(() => undefined);
    contextRef.current = null;
    mediaRef.current?.getTracks().forEach((track) => track.stop());
    mediaRef.current = null;
    setMicReady(false);
  }

  async function startListening() {
    setError("");
    if (inputSource === "simulator") { send({ type: snapshotRef.current?.status === "paused" ? "session.resume" : "session.start", source: "simulator" }); return; }
    try {
      const chosenDevice = localStorage.getItem(`anyppt:${id}:microphone`) || "";
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, ...(chosenDevice ? { deviceId: { exact: chosenDevice } } : {}) } });
      mediaRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      await context.audioWorklet.addModule("/pcm-worklet.js");
      const source = context.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(context, "pcm-resampler", { numberOfInputs: 1, numberOfOutputs: 0 });
      workletRef.current = worklet;
      worklet.port.onmessage = (event) => {
        const socket = socketRef.current;
        if (socket?.readyState === WebSocket.OPEN && snapshotRef.current?.status === "listening") socket.send(event.data);
      };
      if (socketRef.current?.readyState !== WebSocket.OPEN) throw new Error("The local session connection is not ready.");
      source.connect(worklet);
      await context.resume();
      setMicReady(true);
      send({ type: snapshotRef.current?.status === "paused" ? "session.resume" : "session.start" });
    } catch (cause) {
      await releaseAudio();
      setError(cause instanceof Error ? cause.message : "Microphone access failed.");
    }
  }

  function pause() { send({ type: "session.pause" }); void releaseAudio(); }
  function stop() { send({ type: "session.stop" }); void releaseAudio(); setSelectedCandidate(""); }
  function toggleLock(candidate: Candidate) { if (candidate.status !== "locked" && candidateExpired(candidate)) return; send({ type: candidate.status === "locked" ? "candidate.unlock" : "candidate.lock", candidateId: candidate.id }); setSnapshot((current) => current ? { ...current, candidates: current.candidates.map((item) => item.id === candidate.id ? { ...item, status: candidate.status === "locked" ? "ready" : "locked" } : item) } : current); }
  function skip(candidate: Candidate) { send({ type: "candidate.skip", candidateId: candidate.id }); }

  const current = snapshot?.visibleSlide ?? null;
  const candidates = snapshot?.candidates ?? [];
  const selected = candidates.find((candidate) => candidate.id === selectedCandidate) ?? candidates[0];
  useEffect(() => { candidateIdRef.current = selected?.id ?? ""; }, [selected?.id]);
  const latestTranscript = snapshot?.transcripts.slice(-1)[0];

  if (connection === "expired") return <main className="session-recovery">
    <a className="wordmark light" href="/">anyppt<span>.</span></a>
    <section><h1>Start a new presentation</h1><p>{error}</p><a href="/">Return to setup ↗</a></section>
  </main>;

  return <main className="presenter-shell">
    <header className="presenter-topbar"><a className="wordmark light" href="/">anyppt<span>.</span></a><div className="topbar-center"><span className={`status-led ${snapshot?.status === "listening" ? "live" : ""}`} />{snapshot?.status === "listening" ? inputSource === "simulator" ? "SIMULATOR" : "LISTENING" : snapshot?.status === "paused" ? "PAUSED" : snapshot?.status === "degraded" ? "DEGRADED" : snapshot?.status === "ended" ? "STOPPED" : connection.toUpperCase()}</div><div className="topbar-actions"><a className="audience-link" href={`/audience/${id}?token=${encodeURIComponent(audienceToken)}`} target="anyppt-audience">Open audience ↗</a></div></header>
    <ConsoleOverview runtime={runtime} connection={connection} status={snapshot?.status ?? "ready"} inputSource={inputSource} latest={latestTranscript} selected={selected} hasSlide={Boolean(current)} generating={generating} micReady={micReady} modelConfigured={modelConfigured} modelName={modelName}/>
    <section className="presenter-workspace">
      <div className="stage-column"><div className="stage-caption"><span>On screen</span><span>{current ? "kind" in current && current.kind === "original" ? `PAGE ${current.index + 1} / ${snapshot?.mainline.length ?? 0}` : "GENERATED PAGE" : "NO PAGE YET"}</span></div><div className="stage-current"><SlideCanvas slide={current} sessionId={id} token={token} tone={snapshot?.theme ?? "light"} /></div><div className="stage-controls"><button onClick={() => send({ type: "navigation.prev" })} aria-label="Previous slide">←</button><button className="next-control" onClick={advance}>Next <span>→</span></button><span className="key-hint">SPACE / →</span><button className="return-control" onClick={() => send({ type: "navigation.return" })}>Return to mainline <span>↑</span></button></div>
        <div className="live-transcript"><div className="transcript-heading"><span>Live transcript {latestTranscript && <small className="transcript-kind">{latestTranscript.role ?? "unknown"} · {latestTranscript.final ? "Final" : "Partial"} · r{latestTranscript.revision}</small>}</span><button onClick={() => setShowTranscript(!showTranscript)}>{showTranscript ? "Hide" : "Show"}</button></div>{showTranscript && <div className="transcript-feed">{snapshot?.transcripts.length ? snapshot.transcripts.slice(-5).map((line) => <div key={line.id} className={"transcript-line " + (!line.final ? "partial" : "")}><small>{line.role ?? "unknown"} · {line.speakerId ?? "unknown speaker"} · {line.final ? "Final" : "Partial"}</small><p>{line.text}</p></div>) : <p>Conversation appears here after you start the selected input.</p>}</div>}</div>
        {inputSource === "simulator" && <Simulator active={snapshot?.status === "listening"} paused={snapshot?.status === "paused"} send={send} />}
      </div>
      <aside className="candidate-column"><div className="operator-panel"><span className="eyebrow-small">Session</span>{error && <p className="presenter-error" role="status">{error}</p>}{snapshot?.status === "listening" ? <div className="listener-actions"><span className="mic-indicator"><i /> {inputSource === "simulator" ? "Simulator active" : "Microphone active"}</span><button onClick={pause}>Pause listening</button><button className="stop-button" onClick={stop}>Stop session</button></div> : <div className="listener-actions"><button className="listen-button" disabled={connection !== "connected" || (inputSource === "microphone" && !speechReady)} onClick={startListening}>{inputSource === "simulator" ? snapshot?.status === "paused" ? "Resume simulator" : "Start simulator" : !speechReady ? "Speech setup required" : snapshot?.status === "paused" ? "Resume listening" : snapshot?.status === "degraded" ? "Retry microphone" : "Start live listening"}<span>↗</span></button><button className="stop-button" onClick={stop}>Stop session</button></div>}{inputSource === "microphone" && !micReady && snapshot?.status !== "listening" && <small>{speechReady ? "Live speech is off. Mainline slides remain available." : "Configure SONIOX_API_KEY on the Node server to enable live speech."}</small>}</div><div className="candidate-heading"><div><h2>Up next</h2></div><span className="candidate-count">{candidates.length}/3</span></div>
        {selected ? <button className={`candidate-preview ${selectedCandidate === selected.id ? "selected" : ""}`} onClick={() => setSelectedCandidate(selected.id)} aria-label="Select next candidate"><div className="candidate-topline"><CandidateReadiness candidate={selected}/><span>{selected.kind === "original" ? "Reused page" : "Private preview"}</span></div><div className="candidate-canvas"><SlideCanvas slide={selected.slide} sessionId={id} token={token} tone={snapshot?.theme ?? "light"} renderVersion={0} onRendered={() => send({ type: "candidate.previewed", candidateId: selected.id, slideId: selected.slide.id })} onRenderError={() => send({ type: "candidate.reject", candidateId: selected.id })} /></div><div className="candidate-info"><h3>{selected.slide.title}</h3><div className="candidate-meta"><span>{selected.kind === "original" ? "prepared presentation" : selected.slide.disclosure.replaceAll("_", " ")}</span><span>{selected.kind === "original" ? "original page" : `${selected.slide.evidence.length} source${selected.slide.evidence.length === 1 ? "" : "s"}`}</span></div></div></button> : <div className="candidate-empty"><div className="empty-preview" aria-hidden="true"><span/><span/></div><strong>{generating ? "Preparing slide…" : "No slide prepared"}</strong><p>New slides appear here before you present them.</p></div>}
        {candidates.filter((candidate) => candidate.id !== selected?.id).map((candidate) => <button key={candidate.id} className="alternative-row" onClick={() => setSelectedCandidate(candidate.id)}><span className="alternative-mark">↗</span><span><strong>{candidate.slide.title}</strong><small>{candidate.reason}</small></span><span className="alternative-status">{candidate.status}</span></button>)}
        {selected && <CandidateActions candidate={selected} onLock={toggleLock} onSkip={skip}/>}
        {selected && <details className="evidence-panel"><summary>Context & sources</summary><p>{selected.reason}</p>{selected.kind === "generated" && selected.slide.evidence.map((item) => <div className="evidence-item" key={item.id}><strong>{item.label}</strong><p>{item.excerpt}</p></div>)}{selected.kind === "original" && <div className="evidence-item"><strong>{selected.slide.title}</strong><p>Reused from the imported presentation, page {selected.slide.index + 1}.</p></div>}</details>}
        <ConsoleActivity runtime={runtime} connected={connection === "connected" || connection === "degraded"}/>
        
      </aside>
    </section>
    <footer className="presenter-footer"><span>Local presentation · Presenter controlled</span><span>{snapshot?.status === "listening" && inputSource === "microphone" ? "Audio is processed by Soniox; no audio or full transcript is stored by AnyPPT." : "Presenter and audience views stay in sync over your local session."}</span></footer>
  </main>;
}
