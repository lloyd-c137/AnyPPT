import { createSession } from "../src/server/session-store";
import { predictAndGenerate } from "../src/server/intelligence";

async function main() {
  const session = createSession();
  session.status = "listening";
  session.materials.push({
    id: "synthetic-rollout-brief",
    name: "Synthetic authorized project brief",
    text: "The rollout process has 3 sequential stages: intake, validation, and release approval. No duration data has been measured for these stages.",
  });
  session.currentPartial = {
    id: "0:synthetic-audience-question", revision: 1, startMs: 0, endMs: 1600,
    text: "An audience member asks: can you map our rollout process and show what is known about its duration? This helps explain the release path.",
    final: false, speakerId: null,
  };
  const result = await predictAndGenerate(session, session.currentPartial.text, session.currentPartial.id, 1, new AbortController());
  const candidate = result?.candidate;
  if (!candidate || candidate.kind !== "generated") throw new Error("The real model did not prepare a grounded answer page.");
  const sourcedClaims = candidate.slide.claims.filter((claim) => claim.kind === "sourced");
  if (!sourcedClaims.length) throw new Error("The answer page did not include a claim grounded in imported project material.");
  console.log(JSON.stringify({
    input: "synthetic audience question and synthetic project brief; not live-session evidence",
    action: result.decision.action,
    candidate: true,
    layout: candidate.slide.layout.type,
    disclosure: candidate.slide.disclosure,
    sourceReferences: candidate.slide.evidence.length,
    sourcedClaims: sourcedClaims.length,
    tokenUsage: session.metrics.find((item) => item.type === "generation.response")?.detail?.tokenUsage ?? null,
    modelCalls: session.metrics.find((item) => item.type === "generation.response")?.detail?.modelCallCount ?? null,
    repairIssuePaths: session.metrics.find((item) => item.type === "generation.response")?.detail?.repairIssuePaths ?? [],
    candidateReadyMs: session.metrics.find((item) => item.type === "candidate.ready")?.detail?.durationMs ?? null,
  }));
}

void main();
