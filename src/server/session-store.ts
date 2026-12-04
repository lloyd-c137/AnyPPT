import { randomBytes, randomUUID } from "node:crypto";
import type WebSocket from "ws";
import type { Candidate, Slide, TranscriptSegment } from "@/lib/contracts";

export type Material = { id: string; name: string; text: string };
export type DocumentFile = { id: string; name: string; bytes: Uint8Array };
export type Metric = { type: string; at: number; segmentId?: string; detail?: Record<string, unknown> };
export type Session = {
  id: string;
  presenterToken: string;
  audienceToken: string;
  status: "ready" | "listening" | "paused" | "ended" | "degraded";
  modelUnavailable?: boolean;
  lastDecision?: { action: string; reason: string; intentKey: string; at: number };
  evidenceVersion: number;
  theme: "light" | "dark";
  inputSource: "simulator" | "microphone";
  segments: Map<string, TranscriptSegment>;
  correctedSegments: Set<string>;
  revision: number;
  topicEpoch: number;
  displayVersion: number;
  mainline: { id: string; title: string; text: string; index: number; documentId: string; pageNumber: number }[];
  mainCursor: number;
  history: Slide[];
  historyCursor: number;
  displayHistory: { kind: "generated" | "original"; slide: NonNullable<Session["visibleSlide"]> }[];
  displayHistoryCursor: number;
  visibleSlide: Slide | { id: string; kind: "original"; title: string; text: string; index: number; pageNumber: number; documentId: string } | null;
  candidates: Candidate[];
  transcripts: TranscriptSegment[];
  materials: Material[];
  documents: DocumentFile[];
  peers: Set<WebSocket>;
  timers: Set<ReturnType<typeof setTimeout>>;
  jobs: Map<string, AbortController>;
  lastInference: Map<string, { at: number; text: string }>;
  commandIds: Set<string>;
  metrics: Metric[];
  currentPartial: TranscriptSegment | null;
  priorStableText: string;
  generationCount: number;
  branchAnchor: number | null;
  displayAck: Map<number, number>;
};

const sessions = new Map<string, Session>();
const token = () => randomBytes(24).toString("base64url");

export function createSession() {
  const session: Session = {
    evidenceVersion: 0, theme: "light", inputSource: "simulator", segments: new Map(), correctedSegments: new Set(), id: randomUUID(), presenterToken: token(), audienceToken: token(), status: "ready", revision: 0, topicEpoch: 0, displayVersion: 0,
    mainline: [], mainCursor: -1, history: [], historyCursor: -1, displayHistory: [], displayHistoryCursor: -1, visibleSlide: null, candidates: [], transcripts: [], materials: [], documents: [],
    peers: new Set(), timers: new Set(), jobs: new Map(), lastInference: new Map(), commandIds: new Set(), metrics: [], currentPartial: null,
    priorStableText: "", generationCount: 0, branchAnchor: null, displayAck: new Map(),
  };
  sessions.set(session.id, session);
  return session;
}

export const getSession = (id: string) => sessions.get(id);
export function broadcast(session: Session, type: string, data: unknown = {}, roles: Array<"presenter" | "audience"> = ["presenter", "audience"]) {
  const payload = JSON.stringify({ type, sessionId: session.id, revision: session.revision, displayVersion: session.displayVersion, ...data as object });
  for (const peer of session.peers) {
    if ((peer as WebSocket & { anypptRole?: string }).anypptRole && !roles.includes((peer as WebSocket & { anypptRole: "presenter" | "audience" }).anypptRole)) continue;
    if (peer.readyState === 1) peer.send(payload);
  }
}

export function addMetric(session: Session, type: string, segmentId?: string, detail?: Record<string, unknown>) {
  session.metrics.push({ type, at: Date.now(), ...(segmentId ? { segmentId } : {}), ...(detail ? { detail } : {}) });
  if (session.metrics.length > 1000) session.metrics.splice(0, session.metrics.length - 1000);
  if (type !== "input.released") queueConsoleUpdate(session);
}

// Presenter-only projection of existing session state, not a second state machine.
export function consoleStatus(session: Session) {
  const recent = session.metrics.filter((m) => m.type !== "input.released").slice(-24);
  return {
    status: session.status,
    inputSource: session.inputSource,
    modelUnavailable: session.modelUnavailable === true,
    jobs: [...session.jobs.keys()].map((segmentId) => {
      const records = session.metrics.filter((m) => m.segmentId === segmentId);
      const planned = [...records].reverse().find((m) => m.type === "generation.lifecycle" && m.detail?.state === "planned");
      const stage = [...records].reverse().find((m) => m.at >= (planned?.at ?? 0) && (m.type === "generation.lifecycle" || m.type === "generation.started"));
      const phase = stage?.type === "generation.started" ? "requesting" : String(stage?.detail?.state ?? "planned");
      return { segmentId, startedAt: planned?.at ?? Date.now(), phase };
    }),
    candidates: session.candidates,
    lastDecision: session.lastDecision ?? null,
    mainCursor: session.mainCursor,
    mainlineCount: session.mainline.length,
    branchAnchor: session.branchAnchor,
    historyCursor: session.displayHistoryCursor,
    historyCount: session.displayHistory.length,
    generatedCount: session.history.length,
    displayVersion: session.displayVersion,
    audienceCount: [...session.peers].filter((p) => (p as WebSocket & { anypptRole?: string }).anypptRole === "audience" && p.readyState === 1).length,
    audienceAckAt: session.displayAck.get(session.displayVersion) ?? null,
    lastInputAt: [...session.metrics].reverse().find((m) => m.type === "input.released")?.at ?? null,
    recent,
  };
}

const consoleQueued = new WeakSet<Session>();
export function queueConsoleUpdate(session: Session) {
  if (consoleQueued.has(session)) return;
  consoleQueued.add(session);
  queueMicrotask(() => {
    consoleQueued.delete(session);
    broadcast(session, "console.status", { console: consoleStatus(session) }, ["presenter"]);
  });
}

export function commitSlide(session: Session, slide: Slide | Session["visibleSlide"], kind: "generated" | "original" = "generated", branch = false) {
  if (!slide) return false;
  session.visibleSlide = slide;
  session.displayHistory = session.displayHistory.slice(0, session.displayHistoryCursor + 1);
  session.displayHistory.push({ kind, slide: slide as NonNullable<Session["visibleSlide"]> });
  session.displayHistoryCursor = session.displayHistory.length - 1;
  if (kind === "generated") {
    session.history = session.history.slice(0, session.historyCursor + 1);
    session.history.push(slide as Slide);
    session.historyCursor = session.history.length - 1;
    if (session.branchAnchor === null) session.branchAnchor = session.mainCursor;
  } else if (branch) {
    if (session.branchAnchor === null) session.branchAnchor = session.mainCursor;
  } else {
    const index = (slide as { index: number }).index;
    session.mainCursor = index;
    if (session.branchAnchor !== null && index > session.branchAnchor) session.branchAnchor = null;
  }
  session.displayVersion++;
  session.revision++;
  addMetric(session, "display.committed", undefined, { kind, slideId: slide.id });
  broadcast(session, "display.committed", { slide, kind, mainCursor: session.mainCursor });
  return true;
}

export function restoreHistory(session: Session, cursor: number) {
  const entry = session.displayHistory[cursor];
  if (!entry) return false;
  session.displayHistoryCursor = cursor;
  session.visibleSlide = entry.slide;
  if (entry.kind === "original") {
    session.mainCursor = (entry.slide as { index: number }).index;
    if (session.branchAnchor !== null && session.mainCursor > session.branchAnchor) session.branchAnchor = null;
  }
  session.displayVersion++;
  session.revision++;
  broadcast(session, "display.committed", { slide: entry.slide, kind: entry.kind, replay: true });
  addMetric(session, "display.committed", undefined, { kind: entry.kind, slideId: entry.slide.id, replay: true });
  return true;
}

export function advanceSession(session: Session, candidateId?: string) {
  if (session.displayHistoryCursor < session.displayHistory.length - 1) return restoreHistory(session, session.displayHistoryCursor + 1);
  const candidate = session.candidates.find((item) => item.id === candidateId && ["ready", "locked"].includes(item.status));
  if (candidate) {
    if (candidate.mainlineAnchor !== undefined) session.branchAnchor = candidate.mainlineAnchor;
    commitSlide(session, candidate.slide, candidate.kind === "original" ? "original" : "generated", true);
    session.candidates = session.candidates.filter((item) => item.id !== candidate.id);
    addMetric(session, "candidate.committed", candidate.sourceSegmentId, { candidateId: candidate.id });
    return true;
  }
  const original = session.mainline[session.mainCursor + 1];
  return original ? commitSlide(session, { id: original.id, kind: "original", title: original.title, text: original.text, index: original.index, documentId: original.documentId, pageNumber: original.pageNumber }, "original") : false;
}

export function returnToMainline(session: Session) {
  const target = (session.branchAnchor ?? session.mainCursor) + 1;
  const original = session.mainline[target];
  return original ? commitSlide(session, { id: original.id, kind: "original", title: original.title, text: original.text, index: original.index, documentId: original.documentId, pageNumber: original.pageNumber }, "original") : false;
}

export function snapshot(session: Session, role: "presenter" | "audience") {
  const base = { theme: session.theme, id: session.id, status: session.status, revision: session.revision, displayVersion: session.displayVersion, visibleSlide: session.visibleSlide };
  if (role === "audience") return base;
  return { ...base, console: consoleStatus(session), candidates: session.candidates, transcripts: [...session.segments.values()].slice(-30), mainline: session.mainline, mainCursor: session.mainCursor, historyCursor: session.historyCursor, displayHistoryCursor: session.displayHistoryCursor, materials: session.materials.map(({ id, name }) => ({ id, name })), metrics: session.metrics.slice(-80), branchAnchor: session.branchAnchor };
}

export function teardown(session: Session) {
  session.status = "ended";
  session.timers.forEach(clearTimeout);
  session.timers.clear();
  session.jobs.forEach((controller) => controller.abort());
  session.jobs.clear();
  session.lastInference.clear();
  for (const peer of session.peers) peer.close(1000, "session ended");
  session.peers.clear();
  session.materials = [];
  session.documents = [];
  session.mainline = [];
  session.transcripts = [];
  session.candidates = [];
  session.history = [];
  session.displayHistory = [];
  sessions.delete(session.id);
}

export function authorizedSession(id: string, accessToken: string) {
  const session = getSession(id);
  if (!session || (session.presenterToken !== accessToken && session.audienceToken !== accessToken)) return null;
  return session;
}
