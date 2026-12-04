import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { candidateExpired } from "../src/components/console-status";
import { slideSchema, UNLOCKED_CANDIDATE_TTL_MS, validateSlideFacts, type Slide } from "../src/lib/contracts";
import { advanceSession, createSession, returnToMainline, restoreHistory, snapshot } from "../src/server/session-store";
import { generationSnapshotStillRelevant, offerCandidate, retainCurrentIntent } from "../src/server/intelligence";

const slide = (title: string): Slide => ({
  id: randomUUID(), title,
  layout: { type: "statement", headline: title },
  claims: [{ text: title, kind: "live_statement", evidenceIds: ["live-segment"] }],
  evidence: [{ id: "live-segment", label: "Live speech", excerpt: title }],
  intentKey: title.toLowerCase(), disclosure: "live_analysis",
});

test("slide contracts reject unknown layout fields and unsupported evidence", () => {
  const valid = slide("A safe statement");
  assert.equal(slideSchema.safeParse(valid).success, true);
  assert.equal(validateSlideFacts(valid), true);
  assert.equal(slideSchema.safeParse({ ...valid, script: "alert(1)" }).success, false);
  assert.equal(validateSlideFacts({ ...valid, claims: [{ ...valid.claims[0], evidenceIds: [] }] }), false);
  assert.equal(validateSlideFacts({ ...valid, layout: { type: "metric", value: 10, unit: "%", label: "growth", evidenceId: "missing" } } as Slide), false);
});

test("Next publishes only a selected candidate, then preserves the mainline and review history", () => {
  const session = createSession();
  session.mainline = ["A", "B", "C"].map((title, index) => ({ id: title, title, text: title, index, documentId: "doc", pageNumber: index + 1 }));
  assert.equal(advanceSession(session), true);
  assert.equal(advanceSession(session), true);
  assert.equal(session.visibleSlide?.id, "B");
  const questionPage = slide("Q1");
  session.candidates.push({ id: "q1", slide: questionPage, kind: "generated", status: "ready", reason: "Audience question", createdAt: Date.now(), sourceSegmentId: "1:question" });
  assert.equal(advanceSession(session, "q1"), true);
  assert.equal(session.visibleSlide?.id, questionPage.id);
  const questionPageTwo = slide("Q2");
  session.candidates.push({ id: "q2", slide: questionPageTwo, kind: "generated", status: "ready", reason: "Follow-up", createdAt: Date.now(), sourceSegmentId: "1:follow-up" });
  assert.equal(advanceSession(session, "q2"), true);
  assert.equal(returnToMainline(session), true);
  assert.equal(session.visibleSlide?.id, "C");
  assert.equal(restoreHistory(session, session.displayHistoryCursor - 1), true);
  assert.equal(session.visibleSlide?.id, questionPageTwo.id);
  assert.equal(snapshot(session, "audience").visibleSlide?.id, questionPageTwo.id);
  assert.equal("transcripts" in snapshot(session, "audience"), false);
});

test("late model output is valid only while its session, topic, and transcript prefix remain current", () => {
  const session = createSession();
  session.status = "listening";
  session.currentPartial = { id: "0:segment-a", revision: 4, startMs: 0, endMs: 900, text: "We need to explain the retrieval flow", final: false, speakerId: null };
  assert.equal(generationSnapshotStillRelevant(session, "0:segment-a", "We need to explain"), true);
  session.currentPartial = { ...session.currentPartial, text: "Actually, let's compare the two flows." };
  assert.equal(generationSnapshotStillRelevant(session, "0:segment-a", "We need to explain"), false);
  session.currentPartial = { ...session.currentPartial, text: "We need to explain the full retrieval flow" };
  session.topicEpoch++;
  assert.equal(generationSnapshotStillRelevant(session, "0:segment-a", "We need to explain"), false);
  session.status = "paused";
  session.topicEpoch = 0;
  assert.equal(generationSnapshotStillRelevant(session, "0:segment-a", "We need to explain"), false);
});

test("candidate buffer ranks ready slides, caps at three, and preserves locked previews across intent changes", () => {
  const session = createSession();
  const candidate = (id: string, utility: number, status: "ready" | "locked" = "ready") => ({
    id, kind: "generated" as const, slide: slide(id), status, reason: id, createdAt: Date.now(), sourceSegmentId: `0:${id}`, intentKey: id, relevance: utility, utility,
  });
  const low = candidate("low", 0.2);
  const medium = candidate("medium", 0.5);
  const high = candidate("high", 0.8);
  const top = candidate("top", 1);
  assert.equal(offerCandidate(session, low), true);
  assert.equal(offerCandidate(session, medium), true);
  assert.equal(offerCandidate(session, high), true);
  session.candidates.find((item) => item.id === "low")!.status = "locked";
  assert.equal(offerCandidate(session, top), true);
  assert.deepEqual(session.candidates.map((item) => item.id), ["low", "top", "high"]);
  retainCurrentIntent(session, "top");
  assert.deepEqual(session.candidates.map((item) => item.id), ["low", "top"]);
});

test("shared candidate TTL expires unlocked previews while a locked candidate remains publishable", () => {
  const now = Date.now();
  const createdAt = now - UNLOCKED_CANDIDATE_TTL_MS - 1;
  const base = { id: "candidate", kind: "generated" as const, slide: slide("Candidate"), reason: "Relevant", createdAt, sourceSegmentId: "0:segment" };
  assert.equal(candidateExpired({ ...base, status: "ready", previewed: true }, now), true);
  assert.equal(candidateExpired({ ...base, status: "locked", previewed: true }, now), false);
  assert.equal(candidateExpired({ ...base, status: "ready", previewed: true, createdAt: now - UNLOCKED_CANDIDATE_TTL_MS + 1 }, now), false);
});

test("shared transcript reducer deduplicates revisions, preserves relevant completed segments, and revokes locked corrected candidates", async () => {
  const { ingestTranscript } = await import("../src/server/transcripts");
  const session = createSession(); session.status = "listening";
  const segment = { id: "utterance", revision: 1, startMs: 0, endMs: 1000, text: "Explain offline synchronization", final: false, speakerId: "a", role: "audience" as const, source: "simulator" as const };
  assert.equal(ingestTranscript(session, segment), true);
  assert.equal(ingestTranscript(session, segment), false);
  ingestTranscript(session, { ...segment, revision: 2, final: true });
  ingestTranscript(session, { ...segment, id: "following", text: "Continue", final: true });
  assert.equal(generationSnapshotStillRelevant(session, segment.id, segment.text), true);
  session.candidates.push({ id: "locked", slide: slide("old"), status: "locked", kind: "generated", createdAt: Date.now(), reason: "old", sourceSegmentId: "utterance" });
  ingestTranscript(session, { ...segment, id: "correction", text: "Actually discuss conflict resolution", final: true });
  assert.equal(session.candidates.length, 0);
  session.status = "paused";
  assert.equal(ingestTranscript(session, { ...segment, id: "paused" }), false);
  session.timers.forEach(clearTimeout); session.timers.clear();
});

test("retrieving an original page for Q&A preserves the mainline recovery anchor", () => {
  const session = createSession();
  session.mainline = ["A", "B", "C"].map((title, index) => ({ id: title, title, text: title, index, documentId: "doc", pageNumber: index + 1 }));
  advanceSession(session); advanceSession(session);
  session.candidates.push({ id: "reused-a", slide: { ...session.mainline[0], kind: "original" }, kind: "original", status: "ready", reason: "Q&A reference", createdAt: Date.now(), sourceSegmentId: "question" });
  advanceSession(session, "reused-a");
  assert.equal(session.visibleSlide?.id, "A");
  assert.equal(session.mainCursor, 1);
  returnToMainline(session);
  assert.equal(session.visibleSlide?.id, "C");
});

test("returning from a generated Q&A page after reviewing an earlier slide resumes the next mainline page", () => {
  const session = createSession();
  session.mainline = ["A", "B", "C"].map((title, index) => ({ id: title, title, text: title, index, documentId: "doc", pageNumber: index + 1 }));
  advanceSession(session); advanceSession(session); advanceSession(session);
  assert.equal(restoreHistory(session, session.displayHistoryCursor - 1), true);
  assert.equal(session.visibleSlide?.id, "B");
  assert.equal(advanceSession(session), true);
  assert.equal(session.visibleSlide?.id, "C");
  const q1 = slide("Q1");
  session.candidates.push({ id: "q1", slide: q1, kind: "generated", status: "locked", reason: "Audience question", createdAt: Date.now(), sourceSegmentId: "question", mainlineAnchor: 1 });
  assert.equal(advanceSession(session, "q1"), true);
  assert.equal(session.visibleSlide?.id, q1.id);
  assert.equal(returnToMainline(session), true);
  assert.equal(session.visibleSlide?.id, "C");
});

test("correction markers invalidate locked candidates even when released incrementally", async () => {
  const { ingestTranscript } = await import("../src/server/transcripts");
  const session = createSession(); session.status = "listening";
  session.candidates.push({ id: "locked", slide: slide("old"), status: "locked", kind: "generated", createdAt: Date.now(), reason: "old", sourceSegmentId: "old" });
  const event = { id: "new", revision: 1, startMs: 0, endMs: 50, text: "更", final: false, speakerId: "presenter" };
  ingestTranscript(session, event);
  ingestTranscript(session, { ...event, revision: 2, text: "更正，我们换个话题" });
  assert.equal(session.candidates.length, 0);
  assert.equal(session.metrics.some((metric) => metric.type === "candidate.invalidated"), true);
  assert.equal(session.metrics.some((metric) => metric.type === "input.corrected"), true);
  assert.equal(session.metrics.some((metric) => metric.type === "generation.canceled"), false);
  session.timers.forEach(clearTimeout); session.timers.clear();

  const partialCorrection = createSession(); partialCorrection.status = "listening";
  const original = { ...event, id: "partial-correction", revision: 1, text: "We are explaining the original return workflow" };
  ingestTranscript(partialCorrection, original);
  ingestTranscript(partialCorrection, { ...original, revision: 2, text: "A" });
  ingestTranscript(partialCorrection, { ...original, revision: 3, text: "Actually, change direction" });
  assert.equal(partialCorrection.metrics.filter((metric) => metric.type === "input.corrected").length, 1);
  partialCorrection.timers.forEach(clearTimeout); partialCorrection.timers.clear();

  const active = createSession(); active.status = "listening";
  const speech = { ...event, id: "active", text: "We need a clear explanation of the old flow" };
  ingestTranscript(active, speech);
  const controller = new AbortController();
  active.jobs.set(speech.id, controller);
  ingestTranscript(active, { ...speech, revision: 2, text: "Actually, switch to the new topic" });
  assert.equal(controller.signal.aborted, true);
  assert.equal(active.metrics.find((metric) => metric.type === "generation.canceled")?.detail?.count, 1);
  active.timers.forEach(clearTimeout); active.timers.clear();
});

test("generation failures use presenter-safe recovery language and retain actionable causes", async () => {
  const { presenterGenerationError } = await import("../src/server/transcripts");
  assert.match(presenterGenerationError(new TypeError("fetch failed")), /service is unreachable/i);
  assert.match(presenterGenerationError(new Error("DeepSeek request failed with HTTP 401.")), /credentials or account/i);
  assert.match(presenterGenerationError(new Error("Model request timed out")), /timed out/i);
  assert.match(presenterGenerationError(new Error("schema parse failure")), /current slide is unchanged/i);
});
