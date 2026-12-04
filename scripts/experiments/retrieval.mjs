import MiniSearch from 'minisearch';
const segmenter=new Intl.Segmenter('zh',{granularity:'word'});
const tokenize=text=>[...segmenter.segment(text)].filter(x=>x.isWordLike).map(x=>x.segment.toLowerCase());
const docs=[{id:'sync',text:'离线同步允许本地写入。服务器恢复连接后合并同步队列。'},{id:'risk',text:'风险控制包括审批流程、审计记录和权限检查。'},{id:'en',text:'Offline synchronization uses a queue and conflict resolution.'}];
const search=new MiniSearch({fields:['text'],storeFields:['text'],tokenize});search.addAll(docs);
for(const [q,id] of [['离线状态如何同步队列','sync'],['审批和权限','risk'],['offline queue','en'],['conflict resolution','en']]){
 const terms=[...new Set(q.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)??[])];
 const old=docs.map(d=>({id:d.id,score:terms.reduce((s,t)=>s+Number(d.text.toLowerCase().includes(t)),0)})).filter(d=>d.score).sort((a,b)=>b.score-a.score)[0]?.id;
 console.log(JSON.stringify({q,expected:id,baseline:old??null,segmented:search.search(q,{prefix:true})[0]?.id??null}));
}
