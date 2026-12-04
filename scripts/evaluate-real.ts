import { readFile, writeFile } from "node:fs/promises";
import { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function main() {
 const origin = process.env.ANYPPT_URL || "http://localhost:3102";
 const fixtures = JSON.parse(await readFile("fixtures/visual-needs.json", "utf8")) as { need: boolean; text: string }[];
 const mode = process.env.EVALUATION_MODE === "reactive" ? "reactive" : "speculative";
 const results: unknown[] = [];
 for (const [index, input] of fixtures.slice(0, Number(process.env.EVALUATION_LIMIT || fixtures.length)).entries()) {
  const session = await (await fetch(`${origin}/api/sessions`, { method: "POST" })).json();
  const headers = { Authorization: `Bearer ${session.presenterToken}` };
  const ws = new WebSocket(`${origin.replace(/^http/,"ws")}/ws/session?sessionId=${session.id}`, `anyppt.presenter.${session.presenterToken}`);
  await new Promise<void>((resolve, reject) => { ws.once("open",resolve); ws.once("error",reject); });
  const send = (data: object) => ws.send(JSON.stringify(data));
  const observed: Record<string, unknown>[] = [];
  ws.on("message", (raw) => observed.push(JSON.parse(raw.toString())));
  try {
   send({ type: "session.start", source: "simulator" }); await wait(60);
   const id = randomUUID(); const start = Date.now();
   // Release one meaningful prefix, then the observed end; no future input in the request.
   const partial = input.text.slice(0, Math.max(35, Math.floor(input.text.length * .75)));
   if (mode === "speculative") send({ type: "transcript.simulator", segment: { id, revision:1, startMs:0,endMs:0,text:partial,final:false,speakerId:"evaluation",role:"presenter",source:"simulator" } });
   await wait(3000);
   send({ type: "transcript.simulator", segment: { id, revision:2,startMs:0,endMs:Date.now()-start,text:input.text,final:true,speakerId:"evaluation",role:"presenter",source:"simulator" } });
   await wait(4500);
   const snap = await (await fetch(`${origin}/api/sessions/${session.id}/snapshot`, {headers})).json();
   const result = { index, input, decisions: observed.filter(e=>e.type==="decision"||e.type==="candidate.updated").map(e=>e.decision), slides:snap.candidates.map((c: {slide: unknown})=>c.slide), metrics:snap.metrics, errors: observed.filter(e=>e.type==="error.recoverable").map(e=>e.message) };
   results.push(result);
   console.log(JSON.stringify({index, candidates:snap.candidates.length,errors:result.errors}));
   await writeFile(`docs/evaluation-v02-${mode}.json`, JSON.stringify({ mode, inputMode:"simulator", provider:"real DeepSeek", results },null,2)+"\n");
   if (result.errors.some(e=>/HTTP (402|401|403)/.test(String(e)))) break;
  } finally { ws.close(); await fetch(`${origin}/api/sessions/${session.id}`,{method:"DELETE",headers}); }
 }
}
void main().catch(e=>{console.error(e.message);process.exitCode=1;});
