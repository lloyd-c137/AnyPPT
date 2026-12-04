import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { slideSchema, validateSlideFacts, type Candidate, type Slide } from "../src/lib/contracts";
import { advanceSession, createSession, returnToMainline, snapshot } from "../src/server/session-store";
import { retainCurrentIntent } from "../src/server/intelligence";

function buildFixtureCandidate(): Candidate {
  const evidenceId = "fixture-rollout-brief";
  const slide: Slide = {
    id: randomUUID(),
    title: "A three-stage rollout",
    layout: { type: "flow", steps: [{ label: "Intake" }, { label: "Validation" }, { label: "Release approval" }] },
    claims: [{ text: "The rollout has 3 sequential stages.", kind: "sourced", evidenceIds: [evidenceId] }],
    evidence: [{ id: evidenceId, label: "Synthetic project brief", excerpt: "The rollout process has 3 sequential stages: intake, validation, and release approval." }],
    intentKey: "rollout-process",
    disclosure: "source_based",
  };
  assert.equal(slideSchema.safeParse(slide).success, true);
  assert.equal(validateSlideFacts(slide), true);
  return { id: randomUUID(), slide, kind: "generated", status: "ready", reason: "Mock fixture for predictable replay.", createdAt: Date.now(), sourceSegmentId: "0:fixture-question", intentKey: "rollout-process", relevance: 0.9, utility: 0.9 };
}

function main() {
  const session = createSession();
  session.status = "listening";
  session.mainline = ["A", "B", "C"].map((title, index) => ({ id: title, title: `Prepared slide ${title}`, text: `Mainline page ${title}`, index, documentId: "synthetic-deck", pageNumber: index + 1 }));
  session.materials.push({ id: "fixture-rollout", name: "Synthetic project brief", text: "The rollout process has 3 sequential stages: intake, validation, and release approval." });
  session.currentPartial = { id: "0:fixture-question", revision: 1, startMs: 0, endMs: 1600, text: "An audience member asks how our rollout process works.", final: false, speakerId: null };
  assert.equal(advanceSession(session), true);
  assert.equal(advanceSession(session), true);
  const candidate = buildFixtureCandidate();
  session.candidates.push(candidate);
  session.currentPartial = { ...session.currentPartial, final: true, revision: 2, endMs: 4000 };
  assert.equal(advanceSession(session, candidate.id), true);
  const publicAfterPublish = snapshot(session, "audience");
  assert.equal(publicAfterPublish.visibleSlide?.id, candidate.slide.id);
  assert.equal("transcripts" in publicAfterPublish, false);
  assert.equal(returnToMainline(session), true);
  assert.equal(snapshot(session, "audience").visibleSlide?.title, "Prepared slide C");

  const stale = { ...candidate, id: randomUUID(), intentKey: "old-intent" };
  session.candidates.push(stale);
  retainCurrentIntent(session, "corrected-intent");
  assert.equal(session.candidates.some((item) => item.id === stale.id), false);

  console.log(JSON.stringify({
    input: "mock transcript + synthetic deck/material + fixed slide fixture; development replay only",
    modelCall: false,
    slideSchemaAndEvidenceValid: true,
    preparedPagePublishedByNext: publicAfterPublish.visibleSlide?.id === candidate.slide.id,
    audienceReceivedPageWithoutPrivateState: !("transcripts" in publicAfterPublish),
    mainlineRestoredToC: snapshot(session, "audience").visibleSlide?.title === "Prepared slide C",
    staleCandidateRemovedAfterIntentChange: !session.candidates.some((item) => item.id === stale.id),
    speculativeLatency: "not measured by this deterministic fixture",
  }));
}

main();
