import { syntheticDeck } from "./synthetic-deck";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function main() {
 const origin = process.env.ANYPPT_URL || "http://localhost:3102";
 const session = await (await fetch(`${origin}/api/sessions`,{method:"POST"})).json();
 const headers={Authorization:`Bearer ${session.presenterToken}`,"Content-Type":"application/json"};
 const pdf=syntheticDeck();
 const uploaded=await fetch(`${origin}/api/sessions/${session.id}/materials`,{method:"POST",headers,body:JSON.stringify({files:[{name:"synthetic.pdf",data:pdf.toString("base64")},{name:"brief.md",data:Buffer.from("Synthetic seed library proposal: mismatched returns should be quarantined, labelled with their reported variety, reviewed by a librarian, and added as a separate inventory item. This is a proposal, not an implemented system.").toString("base64")}]})});
 assert.equal(uploaded.status,200);
 const ws=new WebSocket(`${origin.replace(/^http/,"ws")}/ws/session?sessionId=${session.id}`,`anyppt.presenter.${session.presenterToken}`);
 await new Promise<void>((r,j)=>{ws.once("open",r);ws.once("error",j);});
 const send=(data:object)=>ws.send(JSON.stringify(data));
 const snapshot=async()=>await(await fetch(`${origin}/api/sessions/${session.id}/snapshot`,{headers})).json();
 const next=async(candidateId?:string)=>{const s=await snapshot();send({type:"navigation.next",commandId:randomUUID(),expectedDisplayVersion:s.displayVersion,candidateId});await wait(100);};
 const results:unknown[]=[];
 const qnaGenerationLatencyMs:number[]=[];
 const qnaCandidateLatencyMs:number[]=[];
 try {
  await next(); await next(); assert.equal((await snapshot()).mainCursor,1);
  send({type:"session.start",source:"simulator"});await wait(100);
  const questions = [
   "According to the project brief, how should mismatched seed returns be handled? Show the proposed exception-handling flow rather than a general loan workflow.",
   "What is the difference between the normal lending workflow and the proposed quarantine path for mismatched returns? Compare them using the brief.",
   "What should staff record when a returned seed variety does not match the catalog? Show the handling steps from the brief.",
   "Who reviews a mismatched seed return, and what happens after review? Use only the project brief.",
   "Which parts of the mismatched-return process are proposals rather than implemented policy? Make the uncertainty clear.",
  ];
  for(const text of questions){
   const id=randomUUID();send({type:"transcript.simulator",segment:{id,revision:1,startMs:0,endMs:1000,text,final:true,speakerId:"audience",role:"audience",source:"simulator"}});
   let s=await snapshot();let candidate=s.candidates.find((item:{sourceSegmentId:string;kind:string})=>item.sourceSegmentId===id&&item.kind==="generated");
   for(let i=0;i<28&&!candidate;i++){await wait(500);s=await snapshot();candidate=s.candidates.find((item:{sourceSegmentId:string;kind:string})=>item.sourceSegmentId===id&&item.kind==="generated");}
   assert.ok(candidate,"real model did not prepare a generated candidate for this Q&A segment");
   // Protocol-level render acknowledgment only; browser rendering is tested separately.
   send({type:"candidate.previewed",candidateId:candidate.id,slideId:candidate.slide.id});await wait(60);await next(candidate.id);
   const requestMetrics=s.metrics.filter((metric:{segmentId?:string})=>metric.segmentId===id);
   const readyMetric=requestMetrics.find((metric:{type:string})=>metric.type==="candidate.ready");
   const reusedMetric=requestMetrics.find((metric:{type:string})=>metric.type==="candidate.reused");
   const responseMetric=requestMetrics.find((metric:{type:string})=>metric.type==="generation.response");
   assert.ok(readyMetric||reusedMetric,"candidate was not paired with a server ready/reuse metric");
   const requestToReadyMs=Number(readyMetric?.detail?.durationMs ?? NaN);
   const requestToCandidateMs=Number(readyMetric?.detail?.durationMs ?? (reusedMetric?responseMetric?.detail?.durationMs:NaN) ?? NaN);
   const candidateOutcome=readyMetric?"new_generation":reusedMetric?"reused_candidate":"unclassified";
   if(Number.isFinite(requestToReadyMs)) qnaGenerationLatencyMs.push(requestToReadyMs);
   if(Number.isFinite(requestToCandidateMs)) qnaCandidateLatencyMs.push(requestToCandidateMs);
   results.push({question:text,slide:candidate.slide,kind:candidate.kind,candidateOutcome,requestToReadyMs:Number.isFinite(requestToReadyMs)?requestToReadyMs:null,requestToCandidateMs:Number.isFinite(requestToCandidateMs)?requestToCandidateMs:null,tokenUsage:responseMetric?.detail?.tokenUsage ?? null,modelCallCount:responseMetric?.detail?.modelCallCount ?? null,mainCursor:(await snapshot()).mainCursor});
  }
  send({type:"navigation.return"});await wait(100);const recovered=await snapshot();assert.equal(recovered.mainCursor,2);assert.match(recovered.visibleSlide.title,/C - Operations/);
  send({type:"transcript.simulator",segment:{id:randomUUID(),revision:1,startMs:0,endMs:1000,text:"Please retrieve the original PDF page titled B - Seed lending workflow. Reuse that existing page rather than generating a new illustration.",final:true,speakerId:"audience",role:"audience",source:"simulator"}});
  let reused=await snapshot();for(let i=0;i<28&&!reused.candidates.length;i++){await wait(500);reused=await snapshot();}
  assert.equal(reused.candidates[0]?.kind,"original","expected actual model retrieval of the imported PDF page");
  const staleId = reused.candidates[0].id;
  send({type:"candidate.lock",candidateId:staleId});
  const correctionId=randomUUID();
  send({type:"transcript.simulator",segment:{id:correctionId,revision:1,startMs:0,endMs:10,text:"更",final:false,speakerId:"presenter",role:"presenter",source:"simulator"}});
  send({type:"transcript.simulator",segment:{id:correctionId,revision:2,startMs:0,endMs:50,text:"更正，我们不讨论原来的借出流程，改为隐私保护。",final:false,speakerId:"presenter",role:"presenter",source:"simulator"}});
  await wait(60); assert.equal((await snapshot()).candidates.some((c:{id:string})=>c.id===staleId),false);
  await next(staleId); assert.equal((await snapshot()).visibleSlide.id,recovered.visibleSlide.id);
  const publicSnap=await(await fetch(`${origin}/api/sessions/${session.id}/snapshot`,{headers:{Authorization:`Bearer ${session.audienceToken}`}})).json();assert.equal("transcripts" in publicSnap,false);
  send({type:"session.stop"});await wait(100);const stopped=await snapshot();assert.equal(stopped.status,"ended");assert.equal(stopped.transcripts.length,0);
  const statistics=(values:number[],definition:string)=>{const sorted=[...values].sort((a,b)=>a-b);const percentile=(p:number)=>sorted.length?sorted[Math.ceil(p*sorted.length)-1]:null;return{sampleCount:sorted.length,p50:percentile(0.5),nearestRankP95:percentile(0.95),definition};};
  const report={inputMode:"simulator",test:"real provider + prepared PDF + notes, protocol navigation (not browser paint)",qna:results,qnaRequestToNewGenerationReady:statistics(qnaGenerationLatencyMs,"server request start to schema/evidence-validated new candidate ready; excludes speech release, browser pre-render and audience paint"),qnaRequestToCandidateAvailable:statistics(qnaCandidateLatencyMs,"server request start to a new or reused candidate being available; reused candidates are reported separately from new generation"),existingPageRetrieved:true,lockedCorrectionRejected:true,mainlineRecoveredToC:true,audienceRedacted:true,stopClearedTranscript:true,metrics:stopped.metrics};
  await writeFile("docs/prepared-v02.json",JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify({qna:results.length,qnaRequestToNewGenerationReady:report.qnaRequestToNewGenerationReady,qnaRequestToCandidateAvailable:report.qnaRequestToCandidateAvailable,existingPageRetrieved:true,lockedCorrectionRejected:true,mainlineRecoveredToC:true,audienceRedacted:true,stopClearedTranscript:true}));
 }finally{ws.close();await fetch(`${origin}/api/sessions/${session.id}`,{method:"DELETE",headers});}
}
void main().catch(e=>{console.error(e.message);process.exitCode=1;});
