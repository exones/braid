import { spawnSync } from "node:child_process";
import os from "node:os"; import path from "node:path";
const t3 = path.join(os.homedir(), ".t3", "bin", "t3.cmd");
const run = (args) => { const s = performance.now(); const r = spawnSync("cmd.exe", ["/d","/s","/c",`"${t3} ${args.join(" ")}"`], { encoding: "utf8", windowsVerbatimArguments: true, cwd: process.argv[2] }); return { ms: Math.round(performance.now()-s), code: r.status, out: r.stdout.length, err: r.stderr.slice(0,200), text: r.stdout }; };
const proj = process.argv[2];
for (const a of [["--version"], ["thread","list","--project",`"${proj}"`,"--json"], ["thread","list","--project",`"${proj}"`,"--json"]]) { const r = run(a); console.log(a.join(" "), r.ms, "ms code", r.code, "bytes", r.out, r.err); }
const l = run(["thread","list","--project",`"${proj}"`,"--json"]);
let arr; try { const j = JSON.parse(l.text); arr = Array.isArray(j) ? j : j.threads; } catch (e) { console.log("parse", e.message); process.exit(); }
console.log("threads", arr.length, "keys", Object.keys(arr[0]??{}).join(","));
const id = arr[0]?.threadId ?? arr[0]?.id;
for (let i=0;i<3;i++){ const r = run(["thread","show",id,"--json"]); console.log("show", r.ms, "ms bytes", r.out); }
const s = JSON.parse(run(["thread","show",id,"--json"]).text); console.log("show keys", Object.keys(s.thread??s).join(","));
