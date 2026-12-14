// usage: node tool-gaps.cjs <a session's subagents folder>
// Per subagent and Bash call: seconds from the call to its result (total). Where the command printed its own start time first
// (`date -u +%FT%T.%3NZ; ...`), also the seconds from the call to that start (before) and from that start to the result (after).
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const s = (ms) => (ms / 1000).toFixed(1);
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
  const use = {}, calls = [];
  let ver;
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
    let j;
    try { j = JSON.parse(line); } catch { continue; }
    ver = j.version ?? ver;
    for (const b of Array.isArray(j.message?.content) ? j.message.content : []) {
      const t = Date.parse(j.timestamp);
      if (b.type === 'tool_use' && b.name === 'Bash') use[b.id] = t;
      if (b.type === 'tool_result' && use[b.tool_use_id]) {
        const m = /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z/.exec(JSON.stringify(b.content));
        const call = use[b.tool_use_id];
        calls.push({ call: new Date(call).toISOString().slice(11, 19), total: s(t - call), before: m ? s(Date.parse(m[0]) - call) : '-', after: m ? s(t - Date.parse(m[0])) : '-' });
      }
    }
  }
  console.log(f.slice(0, 14), ver);
  for (const c of calls) console.log(`  ${c.call}  total ${c.total}  before ${c.before}  after ${c.after}`);
}
