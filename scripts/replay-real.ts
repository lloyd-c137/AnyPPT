import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
async function main() {
const origin = process.env.ANYPPT_URL || "http://localhost:3102";
const session = await (await fetch(`${origin}/api/sessions`, { method: "POST" })).json();
const headers = { Authorization: `Bearer ${session.presenterToken}` };
const ws = new WebSocket(`${origin.replace(/^http/, "ws")}/ws/session?sessionId=${session.id}`, `anyppt.presenter.${session.presenterToken}`);
await new Promise<void>((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
const events: Record<string, unknown>[] = [];
ws.on("message", (raw) => events.push(JSON.parse(raw.toString())));
const send = (event: object) => ws.send(JSON.stringify(event));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  send({ type: "session.start", source: "simulator" }); await wait(100);
  const id = randomUUID(); const start = Date.now();
  const text = process.env.REPLAY_TEXT || "How could an urban seed library track borrowed seeds and returned harvests? Compare a shared spreadsheet with a local-first application without inventing metrics.";
  for (let length = 20; length < text.length; length += 15) {
    send({ type: "transcript.simulator", segment: { id, revision: length, startMs: 0, endMs: Date.now() - start, text: text.slice(0, length), final: false, speakerId: "unseen-question", role: "audience", source: "simulator" } });
    await wait(700);
  }
  send({ type: "transcript.simulator", segment: { id, revision: text.length + 1, startMs: 0, endMs: Date.now() - start, text, final: true, speakerId: "unseen-question", role: "audience", source: "simulator" } });
  await wait(1800);
  const snapshot = await (await fetch(`${origin}/api/sessions/${session.id}/snapshot`, { headers })).json();
  const metrics = snapshot.metrics as { type: string; at: number; detail?: unknown }[];
  assert.equal(snapshot.status, "listening");
  assert.equal(snapshot.transcripts.length, 1);
  const generation = metrics.find((metric) => metric.type === "generation.started");
  const end = metrics.find((metric) => metric.type === "utterance.ended");
  const error = events.find((event) => event.type === "error.recoverable");
  console.log(JSON.stringify({ input: "timed simulator via formal authenticated WS reducer", providerCalled: !!generation, requestStartedBeforeUtteranceEnd: !!generation && !!end && generation.at < end.at, candidateCount: snapshot.candidates.length, error: error?.message ?? null, metrics }, null, 2));
  send({ type: "session.stop" }); await wait(100);
  const stopped = await (await fetch(`${origin}/api/sessions/${session.id}/snapshot`, { headers })).json();
  assert.equal(stopped.status, "ended"); assert.equal(stopped.transcripts.length, 0);
  if (error) process.exitCode = 2; // Explicitly not an intelligence acceptance pass.
} finally { ws.close(); await fetch(`${origin}/api/sessions/${session.id}`, { method: "DELETE", headers }); }

}
void main().catch((error) => { console.error(error.message); process.exitCode = 1; });
