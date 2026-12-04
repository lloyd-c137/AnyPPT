"use client";

import { useEffect, useState } from "react";
import { UNLOCKED_CANDIDATE_TTL_MS, type Candidate, type TranscriptSegment } from "@/lib/contracts";

export type ConsoleMetric = { type: string; at: number; segmentId?: string; detail?: Record<string, unknown> };
export type ConsoleStatus = {
  status: string; inputSource: string; modelUnavailable: boolean;
  jobs: { segmentId: string; phase: string; startedAt: number }[];
  candidates: Candidate[];
  lastDecision: { action: string; reason: string; intentKey: string; at: number } | null;
  mainCursor: number; mainlineCount: number; branchAnchor: number | null;
  historyCursor: number; historyCount: number; generatedCount: number;
  displayVersion: number; audienceCount: number; audienceAckAt: number | null;
  lastInputAt: number | null; recent: ConsoleMetric[];
};
export const candidateExpired = (candidate: Candidate, now = Date.now()) => candidate.status !== "locked" && now - candidate.createdAt > UNLOCKED_CANDIDATE_TTL_MS;
const phaseNames: Record<string, string> = { planned: "Preparing context", requesting: "Model processing", validating: "Validating output", repairing: "Repairing output" };
const decisionNames: Record<string, string> = { NOOP: "No new slide needed", RETRIEVE: "Reuse existing slide", GENERATE: "Generate slide", PREFETCH: "Prepare ahead" };
const eventNames: Record<string, string> = {
  "utterance.ended": "Utterance complete", "generation.started": "Model request started",
  "generation.response": "Model output received", "decision.completed": "Decision made",
  "candidate.ready": "Candidate validated", "candidate.reused": "Existing slide retrieved",
  "candidate.prerendered": "Preview rendered", "candidate.committed": "Candidate published",
  "candidate.expired": "Candidate expired", "candidate.rejected": "Candidate rejected",
  "candidate.invalidated": "Candidate invalidated", "input.corrected": "Speech corrected",
  "generation.canceled": "Request canceled", "generation.discarded": "Stale result discarded",
  "generation.failed": "Generation failed", "display.committed": "Slide published",
  "audience.rendered": "Audience rendered slide", "session.paused": "Input paused",
  "presenter.connected": "Presenter connected", "presenter.disconnected": "Presenter disconnected",
  "audience.connected": "Audience connected", "audience.disconnected": "Audience disconnected",
  "session.stopped": "Session stopped", "session.listening": "Input started", "candidate.skipped": "Candidate skipped", "candidate.locked": "Candidate locked", "candidate.unlocked": "Candidate unlocked", "navigation.ignored": "Navigation held"
};
const seconds = (ms: number) => (Math.max(0, ms) / 1000).toFixed(1) + "s";
function elapsed(ms: number) { return ms < 1000 ? Math.round(ms) + " ms" : seconds(ms); }
function eventDetail(metric: ConsoleMetric) {
  const d = metric.detail;
  if (typeof d?.durationMs === "number") return elapsed(d.durationMs);
  if (typeof d?.keyToAckMs === "number") return elapsed(d.keyToAckMs);
  if (typeof d?.action === "string") return d.action;
  if (typeof d?.displayVersion === "number") return "Frame " + d.displayVersion;
  if (typeof d?.peerCount === "number") return d.peerCount + " connected";
  if (typeof d?.reason === "string") return d.reason.replaceAll("_", " ");
  if (typeof d?.message === "string") return d.message.slice(0, 180);
  return "";
}
function State({ label, value, detail, tone = "neutral" }: { label: string; value: string; detail: string; tone?: "neutral" | "active" | "good" | "warning" }) {
  return <div className="console-state"><div className="console-state-label">{label}</div><div className="console-state-value"><i className={"console-dot " + tone}/>{value}</div><div className="console-state-detail">{detail}</div></div>;
}
export function ConsoleOverview({ runtime, connection, status, inputSource, latest, selected, hasSlide, generating, micReady, modelConfigured, modelName }: { runtime: ConsoleStatus | null; connection: string; status: string; inputSource: string; latest?: TranscriptSegment; selected?: Candidate; hasSlide: boolean; generating: boolean; micReady: boolean; modelConfigured: boolean | null; modelName: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(timer); }, []);
  const connected = connection === "connected" || connection === "degraded";
  const online = connected && runtime !== null;
  const jobs = online && runtime ? runtime.jobs : [];
  const ready = online && runtime ? runtime.candidates.filter((c) => c.previewed && !candidateExpired(c, now)).length : 0;
  const valid = selected && !candidateExpired(selected, now);
  const lastOutcome = runtime?.recent.slice().reverse().find((m) => ["generation.failed", "decision.completed", "generation.discarded", "generation.canceled"].includes(m.type));
  const lastDuration = runtime?.recent.slice().reverse().find((m) => m.type === "generation.response")?.detail?.durationMs;
  const inputValue = !online ? "Unavailable" : status === "paused" ? "Paused" : status === "ended" ? "Stopped" : status === "degraded" ? "Input error" : status !== "listening" ? "Not started" : latest && !latest.final ? "Receiving partial" : "Awaiting speech";
  const inputDetail = latest ? (latest.role ?? "unknown") + " · " + (latest.speakerId ?? "unknown speaker") + " · r" + latest.revision : inputSource === "simulator" ? "Simulator · no microphone" : micReady ? "Microphone connected" : "Microphone not active";
  const engineValue = !online || !runtime ? "Unknown" : runtime.modelUnavailable ? "Provider blocked" : jobs.length ? (phaseNames[jobs[0].phase] ?? "Working") : generating ? "Working" : status === "paused" ? "Paused" : status === "ended" ? "Stopped" : modelConfigured === false ? "Key missing" : lastOutcome?.type === "generation.failed" ? "Last request failed" : "Idle";
  const nextValue = !online ? "Unavailable" : selected && !valid ? "Expired" : selected?.previewed ? selected.status === "locked" ? "Locked & ready" : "Ready to present" : selected ? "Rendering preview" : jobs.length ? "Preparing" : "No candidate";
  const audienceValue = !online || !runtime ? "Unknown" : !runtime.audienceCount ? "No audience connected" : !runtime.displayVersion ? "Waiting for slide" : runtime.audienceAckAt ? "Paint acknowledged" : "Awaiting paint";
  return <section className="console-overview" aria-label="Live presentation status">
    <div className="console-overview-header"><h2>Live status</h2><span><i className={"console-dot " + (online ? "good" : "warning")}/>{online ? "Connected to session" : connection === "reconnecting" ? "Reconnecting · last state may be stale" : "Connecting"}</span></div>
    <div className="console-state-grid">
      <State label="01 / Input" value={inputValue} detail={inputDetail} tone={inputValue === "Receiving partial" ? "active" : inputValue === "Input error" || !online ? "warning" : "neutral"}/>
      <State label="02 / Intelligence" value={engineValue} detail={jobs.length ? jobs.length + "/2 active requests · " + seconds(now - jobs[0].startedAt) : (modelName || "Model status unknown") + (typeof lastDuration === "number" ? " · last " + elapsed(lastDuration) : "")} tone={jobs.length ? "active" : ["Provider blocked","Key missing","Last request failed"].includes(engineValue) ? "warning" : "neutral"}/>
      <State label="03 / Next slide" value={nextValue} detail={online && runtime ? ready + " previewed / " + runtime.candidates.length + " buffered" : "Waiting for server"} tone={valid && selected?.previewed && online ? "good" : selected && !valid ? "warning" : jobs.length ? "active" : "neutral"}/>
      <State label="04 / On screen" value={!online || !runtime ? "Unknown" : hasSlide ? "Frame " + runtime.displayVersion + " published" : "No slide"} detail={online && runtime ? (runtime.mainlineCount === 0 ? "Zero Deck" : runtime.branchAnchor !== null ? "Temporary branch" : "Mainline") + " · " + (runtime.mainlineCount ? Math.max(0,runtime.mainCursor + 1) + "/" + runtime.mainlineCount + " original · " : "") + runtime.generatedCount + " generated" : "Waiting for server"} tone={online && hasSlide ? "good" : "neutral"}/>
      <State label="05 / Audience" value={audienceValue} detail={online && runtime ? runtime.audienceCount + " connected · " + (runtime.audienceAckAt ? "frame " + runtime.displayVersion : "no paint ACK for current frame") : "Waiting for server"} tone={online && runtime && runtime.audienceCount > 0 && runtime.audienceAckAt ? "good" : "neutral"}/>
    </div>
    {online && runtime && (jobs.length > 0 || runtime.lastDecision) && <div className="console-decision">
      {jobs.length > 0 && <div className="console-jobs">{jobs.map((job) => <div key={job.segmentId}><i className="console-dot active"/><span>{phaseNames[job.phase] ?? job.phase}</span><time>{seconds(now - job.startedAt)}</time></div>)}</div>}
      {runtime.lastDecision && <div className="console-last-decision"><span className="console-state-label">Last decision · {runtime.lastDecision.action}</span><strong>{decisionNames[runtime.lastDecision.action] ?? runtime.lastDecision.action}</strong><p>{runtime.lastDecision.reason}</p></div>}
    </div>}
  </section>;
}
export function ConsoleActivity({ runtime, connected }: { runtime: ConsoleStatus | null; connected: boolean }) {
  const events = (runtime?.recent ?? []).filter((m) => eventNames[m.type]).slice(-10).reverse();
  return <details className="console-activity" open><summary>Recent activity <span>{connected ? "Live" : "Last known"}</span></summary>
    {events.length ? <ol>{events.map((metric, i) => <li key={metric.at + ":" + metric.type + ":" + i}><time>{new Date(metric.at).toLocaleTimeString([], { hour12: false })}</time><div>{eventNames[metric.type]}{eventDetail(metric) && <small>{eventDetail(metric)}</small>}</div></li>)}</ol> : <p>No activity recorded yet.</p>}
  </details>;
}

export function CandidateReadiness({ candidate }: { candidate: Candidate }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(timer); }, []);
  const expired = candidateExpired(candidate, now);
  return <span style={expired ? { color: "#d5ab6a" } : undefined}>{expired ? "Expired" : !candidate.previewed ? "Rendering preview" : candidate.status === "locked" ? "Locked" : "Ready"}</span>;
}
