import { readdirSync, readFileSync } from "node:fs";
const dir = process.argv[2];
const procs = [];
for (const f of readdirSync(dir)) {
  const ev = readFileSync(`${dir}/${f}`, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
  const start = ev.find((e) => e.event === "start"); if (!start) continue;
  const exit = ev.find((e) => e.event === "exit") ?? ev.find((e) => e.event === "atexit");
  const repo = ev.find((e) => e.event === "def_repo");
  const argv = start.argv.slice(1).filter((a, i, all) => !(a === "-c" || (all[i - 1] === "-c"))).join(" ");
  procs.push({ sid: start.sid, child: start.sid.includes("/"), t: Date.parse(start.time) / 1000, d: exit?.t_abs ?? 0, argv, wt: repo?.worktree ?? "?" });
}
procs.sort((a, b) => a.t - b.t);
const t0 = procs[0].t;
const short = (w) => w.replace(/.*worktrees\/everix4\//i, "").replace(/.*code\/everix4/i, "MAIN").replace(/t3-([0-9a-f]{8})-[0-9a-f]+/, "$1");
const verb = (a) => a.replace(/ [0-9a-f]{40}/g, " <sha>").replace(/refs\/remotes\/origin\/\S+/g, "origin/X").slice(0, 90);
const group = (key, list) => { const m = new Map(); for (const p of list) { const k = key(p); const g = m.get(k) ?? { n: 0, s: 0 }; g.n++; g.s += p.d; m.set(k, g); } return [...m].sort((a, b) => b[1].s - a[1].s); };
console.log(`processes ${procs.length} (children of another git ${procs.filter((p) => p.child).length}); span ${(procs.at(-1).t - t0).toFixed(1)} s; summed ${procs.reduce((n, p) => n + p.d, 0).toFixed(1)} s`);
console.log("\nby command (n, summed s, child?)"); for (const [k, g] of group((p) => (p.child ? "child: " : "") + verb(p.argv).replace(/^(-C \S+ )?/, ""), procs).slice(0, 40)) console.log(String(g.n).padStart(4), g.s.toFixed(1).padStart(7), k);
console.log("\nby worktree"); for (const [k, g] of group((p) => short(p.wt), procs).slice(0, 40)) console.log(String(g.n).padStart(4), g.s.toFixed(1).padStart(7), k);
if (process.argv[3]) for (const p of procs.filter((p) => short(p.wt).startsWith(process.argv[3]))) console.log((p.t - t0).toFixed(2).padStart(7), p.d.toFixed(2).padStart(5), p.child ? "  child" : "", short(p.wt), verb(p.argv));
