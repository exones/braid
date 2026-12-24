// One measured run of the Metrics page against a board built from <dist>, in a real (headless Chromium) browser, with the board in an
// isolated temp home (HOME etc. point at it; the trace database in it is a copy). Prints one JSON line per run.
// Usage: node measure.mjs --dist <dir> --home <temp-home> --port <n> --label <A|A2|B> --run <k> --repo <cwd of the board> [--wait-warm 21]
// Cases of one run (the board is started fresh, so the first is cold):
//   cold-open      navigate to /#/metrics -> the 7-day Overview of the default programme drawn (answer cache empty, item facts not loaded)
//   switch-days    7 -> 14 days (a key the answer cache doesn't have; item facts cached)
//   switch-prog    programme -> all, 14 days
//   warm-open      reload /#/metrics after the 20 s answer cache expired (item facts still cached, 5 min)
//   server-*       GET of each endpoint from node with fresh=1 (the answer cache bypassed): the request's whole time
import { spawn, spawnSync } from "node:child_process";
import { openSync, mkdtempSync, readFileSync, existsSync, statSync, statfsSync, rmSync } from "node:fs";
import { cpus, homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const dist = arg("dist"); const home = arg("home"); const port = Number(arg("port", "7911")); const label = arg("label", "A"); const run = arg("run", "1"); const repo = arg("repo"); const waitWarm = Number(arg("wait-warm", "21"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = join(process.env.CHROME_DIR ?? join(homedir(), "AppData/Local/ms-playwright/chromium-1255/chrome-win64"), "chrome.exe");
const NODE = process.execPath;
const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData/Roaming"), LOCALAPPDATA: join(home, "AppData/Local"), CLAUDE_CONFIG_DIR: join(home, ".claude"), CODEX_HOME: join(home, ".codex"), T3CODE_HOME: join(home, ".t3"), BRAID_T3_DB: join(home, ".t3/userdata/statev2.sqlite"), BRAID_WORKTREES_DIR: join(home, "worktrees") };

async function cpuLoad(ms = 1000) {
  const snap = () => cpus().map((c) => c.times);
  const a = snap(); await sleep(ms); const b = snap();
  let idle = 0; let total = 0;
  b.forEach((t, i) => { const p = a[i]; const d = Object.keys(t).reduce((s, k) => s + t[k] - p[k], 0); total += d; idle += t.idle - p.idle; });
  return Math.round((1 - idle / total) * 1000) / 10;
}
const kill = (pid) => { if (pid) { spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" }); } };

const readiness = { label, run, dist, node: process.version, cpuLoadBefore: await cpuLoad(), freeDiskGB: Math.round((statfsSync(home).bavail * statfsSync(home).bsize) / 1e9), dbBytes: statSync(join(home, ".braid/trace.sqlite")).size, at: new Date().toISOString() };
let board; let chrome; let profile;
const out = { readiness, cases: {}, requests: [], server: {} };
try {
  // the board, fresh
  const gh = spawnSync("gh", ["auth", "token"], { encoding: "utf8" }).stdout.trim();
  board = spawn(NODE, ["dist/cli.js", "board", "--no-open", "--no-pause", "--port", String(port)].map((x) => x === "dist/cli.js" ? join(dist, "cli.js") : x), { cwd: repo, env: { ...env, GH_TOKEN: gh, ...(process.env.LAGPROBE_OUT ? { NODE_OPTIONS: `--import ${pathToFileURL(join(import.meta.dirname, "lagprobe.mjs")).href}` } : {}) }, stdio: ["ignore", openSync(join(home, `board-${label}-${run}.out`), "w"), "inherit"] });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { const r = await fetch(`${base}/`); if (r.ok) { break; } } catch {} await sleep(100); }
  await sleep(1500);
  // the browser, fresh profile
  profile = mkdtempSync(join(tmpdir(), "chrome0141-"));
  chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  let cdpPort = 0;
  for (let i = 0; i < 100 && cdpPort === 0; i++) { await sleep(100); const f = join(profile, "DevToolsActivePort"); if (existsSync(f)) { cdpPort = Number(readFileSync(f, "utf8").split("\n")[0]); } }
  const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const reqs = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id !== undefined) { pending.get(d.id)?.(d); pending.delete(d.id); return; }
    if (d.method === "Network.requestWillBeSent" && d.params.request.url.includes("/api/")) { reqs.set(d.params.requestId, { url: d.params.request.url.replace(base, ""), t0: d.params.timestamp }); }
    if (d.method === "Network.loadingFinished" && reqs.has(d.params.requestId)) { const r = reqs.get(d.params.requestId); r.ms = Math.round((d.params.timestamp - r.t0) * 1000); out.requests.push({ url: r.url, ms: r.ms }); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, (d) => (d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
  await send("Network.enable"); await send("Page.enable"); await send("Network.setCacheDisabled", { cacheDisabled: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.__drawn = null;
    window.__watch = (cond, t0) => { window.__drawn = null; const f = () => { try { if (cond()) { window.__drawn = performance.now() - t0; return; } } catch {} requestAnimationFrame(f); }; f(); };
    window.__watch(() => document.querySelector('svg[aria-label="Effective usage per day by role"] g[data-day]') !== null || document.querySelector('p[role="note"]') !== null, 0);` });
  const waitDrawn = async (limit = 120000) => { const s = Date.now(); for (;;) { const v = await evalJs("window.__drawn"); if (typeof v === "number") { return Math.round(v * 10) / 10; } if (Date.now() - s > limit) { return null; } await sleep(15); } };
  const days = () => "document.querySelectorAll('svg[aria-label=\"Effective usage per day by role\"] g[data-day]').length";
  const open = async (key, url = `${base}/#/metrics`) => { await send("Page.navigate", { url: "about:blank" }); await sleep(300); reqs.clear(); out.requests = []; await send("Page.navigate", { url }); out.cases[key] = await waitDrawn(); return [...out.requests]; };
  const g = (p) => encodeURIComponent(p);
  const switchTo = async (key, hash, cond) => { await evalJs(`(() => { const t0 = performance.now(); window.__drawn = null; location.hash = ${JSON.stringify(hash)}; setTimeout(() => window.__watch(() => ${cond}, t0), 0); })()`); out.cases[key] = await waitDrawn(); };
  // cold open: the board just started
  out.coldRequests = await open("cold-open");
  const programme = await evalJs(`document.querySelector('select[aria-label="Programme"]')?.value ?? null`);
  out.programme = programme; out.daysShown = await evalJs(days());
  // warm open: past the 20 s answer cache (item facts still kept, 5 min)
  await send("Page.navigate", { url: "about:blank" }); await sleep(waitWarm * 1000);
  out.warmRequests = await open("warm-open");
  // days switch 7 -> 14 (a key the answer cache hasn't seen)
  await switchTo("switch-days", `#/metrics?programme=${g(programme)}&days=14`, `${days()} === 14`);
  // programme switch default -> all at 7 days: reload first (not measured), then switch
  await open("reload-7");
  await switchTo("switch-prog", `#/metrics?programme=all&days=7`, `${days()} === 7 && document.querySelector('select[aria-label="Programme"]')?.value === 'all'`);
  // server time of each endpoint at keys the answer cache doesn't hold (a provider filter nothing above asked for), no `fresh` (it would also re-sync the board's feeds)
  const providers = (await (await fetch(`${base}/api/metrics?days=7`)).json()).providers ?? [];
  const pv = providers.length > 0 ? `&provider=${encodeURIComponent(providers[0])}` : "&provider=none";
  for (const [k, p] of [["metrics7", `/api/metrics?days=7${pv}`], ["metrics7compare", `/api/metrics?days=7&compare=1${pv}`], ["drill7", `/api/metrics/drill?days=7${pv}`], ["control", "/api/metrics/control?baseline=none"]]) {
    const a = performance.now(); const r = await fetch(`${base}${p}`); const bytes = (await r.arrayBuffer()).byteLength; out.server[k] = { ms: Math.round(performance.now() - a), status: r.status, bytes };
  }
  readiness.cpuLoadAfter = await cpuLoad(500);
  ws.close();
} finally {
  kill(chrome?.pid); kill(board?.pid);
  if (profile) { try { rmSync(profile, { recursive: true, force: true }); } catch {} }
}
console.log(JSON.stringify(out));
