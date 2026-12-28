// What one process start costs the thread that makes it: `node startcost.mjs <label> <n>`. The call's own time (`spawn` returning), as
// board.mjs counts it, for `git --version` and `cmd /c exit`, one at a time, after 10 starts that are thrown away.
import { spawn } from "node:child_process";
const [label, n = "200"] = process.argv.slice(2);
const pct = (v, p) => [...v].sort((a, b) => a - b)[Math.max(0, Math.ceil((p / 100) * v.length) - 1)];
const out = {};
for (const [name, file, args] of [["git", "git", ["--version"]], ["cmd", "cmd.exe", ["/d", "/c", "exit"]]]) {
  const times = [];
  for (let i = 0; i < Number(n) + 10; i++) {
    const began = performance.now();
    const child = spawn(file, args, { windowsHide: true, stdio: "ignore" });
    const ms = performance.now() - began;
    await new Promise((done) => child.on("exit", done));
    if (i >= 10) {
      times.push(ms);
    }
  }
  out[name] = { n: times.length, median: Number(pct(times, 50).toFixed(2)), p99: Number(pct(times, 99).toFixed(2)), mean: Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)) };
}
console.log(`start cost ${label} (ms): ${JSON.stringify(out)}`);
