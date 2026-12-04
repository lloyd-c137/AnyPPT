import { transcriptSchema, type TranscriptSegment } from "@/lib/contracts";
import { addMetric, broadcast, queueConsoleUpdate, type Session } from "@/server/session-store";
import { predictAndGenerate } from "@/server/intelligence";

export function presenterGenerationError(error: unknown) {
  const diagnostic = error instanceof Error ? error.message : String(error);
  if (/HTTP (401|402|403)/i.test(diagnostic)) return "The model provider rejected the request. Check its credentials or account; the current slide is unchanged.";
  if (/fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|network/i.test(diagnostic)) return "The model service is unreachable. The current slide is unchanged; try again when the connection is restored.";
  if (/timed out|timeout/i.test(diagnostic)) return "The model request timed out. The current slide is unchanged; try again when ready.";
  return "The model could not prepare a slide. The current slide is unchanged.";
}

// Both input adapters release only observed text through this reducer.
export function ingestTranscript(session: Session, input: unknown) {
  const segment = transcriptSchema.parse(input);
  if (session.status !== "listening") return false;
  const prior = session.segments.get(segment.id);
  if (prior && (prior.final || prior.revision >= segment.revision)) return false;
  const correctionMarker = /\b(actually|correction|new topic|i mean)\b|更正|不对|换个话题|我是说/i;
  const markerCorrection = correctionMarker.test(segment.text) && !correctionMarker.test(prior?.text ?? "") && !session.correctedSegments.has(segment.id);
  const correction = Boolean(prior && !segment.text.startsWith(prior.text)) || markerCorrection;
  if (correction) {
    session.correctedSegments.add(segment.id);
    if (session.correctedSegments.size > 100) session.correctedSegments.delete(session.correctedSegments.values().next().value!);
    session.topicEpoch++;
    const canceledJobs = session.jobs.size;
    const invalidatedCandidates = session.candidates.length;
    session.jobs.forEach((job) => job.abort());
    if (canceledJobs) addMetric(session, "generation.canceled", segment.id, { count: canceledJobs, reason: "correction" });
    if (invalidatedCandidates) addMetric(session, "candidate.invalidated", segment.id, { count: invalidatedCandidates, reason: "correction" });
    addMetric(session, "input.corrected", segment.id, { reason: "correction" });
    session.jobs.clear();
    session.candidates = [];
    broadcast(session, "candidate.invalidated", { reason: "The speaker corrected the context.", all: true }, ["presenter"]);
  }
  session.segments.set(segment.id, segment);
  if (session.segments.size > 100) session.segments.delete(session.segments.keys().next().value!);
  session.currentPartial = segment;
  session.revision++;
  addMetric(session, "input.released", segment.id, { revision: segment.revision, final: segment.final });
  if (segment.final) {
    session.transcripts = session.transcripts.filter((item) => item.id !== segment.id).concat(segment).slice(-30);
    addMetric(session, "utterance.ended", segment.id, { utteranceEndAt: Date.now() });
  }
  broadcast(session, segment.final ? "transcript.final" : "transcript.partial", { segment }, ["presenter"]);
  // Coalesce without postponing indefinitely during continuous prefix updates.
  if (!session.jobs.has(segment.id) && !session.lastInference.has(`timer:${segment.id}`)) {
    session.lastInference.set(`timer:${segment.id}`, { at: Date.now(), text: "" });
    const timer = setTimeout(() => {
      session.timers.delete(timer);
      session.lastInference.delete(`timer:${segment.id}`);
      const latest = session.segments.get(segment.id);
      if (latest) startPrediction(session, latest);
    }, segment.final ? 0 : 400);
    session.timers.add(timer);
  }
  return true;
}

function startPrediction(session: Session, segment: TranscriptSegment) {
  if (session.modelUnavailable || session.status !== "listening" || segment.text.length < 16 || session.jobs.size >= 2 || session.candidates.some((c) => c.sourceSegmentId === segment.id)) return;
  const last = session.lastInference.get(segment.id);
  if (last && (Date.now() - last.at < 800 || segment.text.length - last.text.length < 30)) return;
  session.lastInference.set(segment.id, { at: Date.now(), text: segment.text });
  addMetric(session, "generation.lifecycle", segment.id, { state: "planned", snapshotRevision: session.revision, topicEpoch: session.topicEpoch, evidenceVersion: session.evidenceVersion });
  const controller = new AbortController();
  session.jobs.set(segment.id, controller);
  addMetric(session, "transcript.usable", segment.id, { final: segment.final });
  broadcast(session, "generation.status", { active: true }, ["presenter"]);
  void predictAndGenerate(session, segment.text, segment.id, segment.revision, controller).then((result) => {
    if (!result || session.status !== "listening") {
      if (!controller.signal.aborted && session.status === "listening") addMetric(session, "generation.discarded", segment.id, { reason: "stale_or_duplicate_result" });
      return;
    }
    session.lastDecision = { action: result.decision.action, reason: result.decision.reason, intentKey: result.decision.intentKey, at: Date.now() };
    addMetric(session, "decision.completed", segment.id, { action: result.decision.action });
    broadcast(session, result.candidate ? "candidate.updated" : "decision", result.candidate ? { candidate: result.candidate, decision: result.decision } : { decision: result.decision }, ["presenter"]);
  }).catch((error) => {
    if (controller.signal.aborted && !(controller.signal.reason instanceof Error && controller.signal.reason.message === "Model request timed out")) return;
    if (/HTTP (402|401|403)/.test(String(error))) session.modelUnavailable = true;
    const diagnostic = error instanceof Error ? error.message : String(error);
    addMetric(session, "generation.failed", segment.id, { message: presenterGenerationError(error), diagnostic });
    broadcast(session, "error.recoverable", { message: presenterGenerationError(error) }, ["presenter"]);
  }).finally(() => {
    if (session.jobs.get(segment.id) === controller) session.jobs.delete(segment.id);
    broadcast(session, "generation.status", { active: session.jobs.size > 0 }, ["presenter"]);
    queueConsoleUpdate(session);
  });
}
