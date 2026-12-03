import { createSession } from "../src/server/session-store";
import { predictAndGenerate } from "../src/server/intelligence";

async function main() {
  const session = createSession();
  session.status = "listening";
  session.currentPartial = {
    id: "0:authorized-smoke", revision: 1, startMs: 0, endMs: 1200,
    text: "Why does a live presentation need a predictive visual loop? Show the flow from speech to a prepared slide.",
    final: false, speakerId: "speaker-test",
  };
  const controller = new AbortController();
  const result = await predictAndGenerate(session, session.currentPartial.text, session.currentPartial.id, 1, controller);
  const candidate = result?.candidate;
  console.log(JSON.stringify({
    input: "synthetic partial transcript; not microphone evidence",
    action: result?.decision.action ?? "NOOP_OR_DISCARDED",
    candidate: Boolean(candidate),
    layout: candidate?.kind === "generated" ? candidate.slide.layout.type : null,
    disclosure: candidate?.kind === "generated" ? candidate.slide.disclosure : null,
    tokenUsage: session.metrics.find((item) => item.type === "generation.response")?.detail?.tokenUsage ?? null,
    modelCalls: session.metrics.find((item) => item.type === "generation.response")?.detail?.modelCallCount ?? null,
    candidateReadyMs: session.metrics.find((item) => item.type === "candidate.ready")?.detail?.durationMs ?? null,
  }));
}

void main();
