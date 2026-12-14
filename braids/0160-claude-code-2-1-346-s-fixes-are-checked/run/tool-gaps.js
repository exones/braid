// usage: node tool-gaps.js <a session's subagents folder>: per subagent, seconds from each Bash call to its result, and from a result to the next call
const fs=require('fs'),path=require('path');
const dir=process.argv[2];
for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.jsonl'))){
 const use={},gaps=[],llm=[];let first,ver,prevRes;
 for(const l of fs.readFileSync(path.join(dir,f),'utf8').split('\n')){let j;try{j=JSON.parse(l)}catch{continue}
  ver=j.version??ver;
  for(const b of (Array.isArray(j.message?.content)?j.message.content:[])){
   const t=Date.parse(j.timestamp);
   if(b.type==='tool_use'&&b.name==='Bash'){use[b.id]=t; if(prevRes)llm.push(((t-prevRes)/1000).toFixed(1));}
   if(b.type==='tool_result'&&use[b.tool_use_id]){gaps.push(((t-use[b.tool_use_id])/1000).toFixed(1));prevRes=t;}
  }
 }
 console.log(f.slice(0,14),ver,'tool call->result s:',gaps.join(' '),'| result->next call s:',llm.join(' '));
}
