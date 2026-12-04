import { syntheticDeck } from "./synthetic-deck";
import { WebSocket } from "ws";
import { writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const wait = (ms:number)=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const origin=process.env.ANYPPT_URL||"http://localhost:3104";
 const session=await(await fetch(`${origin}/api/sessions`,{method:"POST"})).json();
 const headers={Authorization:`Bearer ${session.presenterToken}`,"Content-Type":"application/json"};
 await fetch(`${origin}/api/sessions/${session.id}/materials`,{method:"POST",headers,body:JSON.stringify({files:[{name:"synthetic.pdf",data:syntheticDeck().toString("base64")}]})});
 const ws=new WebSocket(`${origin.replace(/^http/,"ws")}/ws/session?sessionId=${session.id}`,`anyppt.presenter.${session.presenterToken}`);
 await new Promise<void>((r,j)=>{ws.once("open",r);ws.once("error",j);});
 const send=(data:object)=>ws.send(JSON.stringify(data));
 const snapshot=async()=>await(await fetch(`${origin}/api/sessions/${session.id}/snapshot`,{headers})).json();
 try{
  send({type:"navigation.next",commandId:randomUUID(),commandAt:Date.now(),expectedDisplayVersion:0});
  console.log(JSON.stringify({audienceUrl:`${origin}/audience/${session.id}?token=${session.audienceToken}`}));
  let connected=false;
  for(let i=0;i<120;i++){await wait(500);if((await snapshot()).metrics.some((m:{type:string})=>m.type==="audience.rendered")){connected=true;break;}}
  if(!connected)throw Error("No real audience paint acknowledgment; open the displayed URL.");
  const samples:number[]=[];
  for(let i=0;i<30;i++){
   const s=await snapshot();const commandAt=Date.now();
   send(i%2===0?{type:"navigation.next",commandId:randomUUID(),commandAt,expectedDisplayVersion:s.displayVersion}:{type:"navigation.prev"});
   let ack;for(let j=0;j<80;j++){await wait(25);ack=(await snapshot()).metrics.find((m:{type:string;detail?:{displayVersion:number}})=>m.type==="audience.rendered"&&m.detail?.displayVersion===s.displayVersion+1);if(ack)break;}
   if(!ack)throw Error("Audience paint timed out");
   samples.push(ack.at-commandAt);
  }
  const sorted=[...samples].sort((a,b)=>a-b);
  const report={measurement:"local protocol navigation command to actual browser audience paint acknowledgment; not physical keyboard timing",mode:"imported synthetic PDF, cached alternating history pages",samplesMs:samples,p50:sorted[14],p95:sorted[28],max:sorted[29],metrics:(await snapshot()).metrics};
  await writeFile("docs/paint-v02.json",JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify({n:30,p50:report.p50,p95:report.p95,max:report.max}));
 }finally{ws.close();await fetch(`${origin}/api/sessions/${session.id}`,{method:"DELETE",headers});}
}
void main().catch(e=>{console.error(e.message);process.exitCode=1;});
