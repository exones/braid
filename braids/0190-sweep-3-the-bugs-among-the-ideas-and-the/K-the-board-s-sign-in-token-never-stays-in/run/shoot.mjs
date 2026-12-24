// Screenshots of the sign-in address line on the demo board, with made-up tokens and a scratch home.
// Run from the repository root after `npm run build`: node <this file> <empty scratch folder> <port>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const [, , dir, port] = process.argv;
const out = dirname(fileURLToPath(import.meta.url));
const home = join(dir, "home");
mkdirSync(home, { recursive: true });
const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, XDG_STATE_HOME: home, XDG_CACHE_HOME: home, T3CODE_HOME: home };
const board = spawn(process.execPath, ["dist/cli.js", "board", "--demo", "--no-open", "--port", port], { env, stdio: "ignore" });
const debug = Number(port) + 1;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${debug}`, `--user-data-dir=${join(home, "edge")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, n = 0;
const waiting = new Map();
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++n; waiting.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
const made = "d4".repeat(24);
async function report(tag, name) {
  console.log(tag, name, JSON.stringify(await run(`({ hash: location.hash, line: [...document.querySelectorAll('[role=note][aria-label="Sign-in address"]')].map((e) => e.textContent), token: document.body.textContent.includes("d4d4"), width: document.documentElement.scrollWidth })`)));
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(out, `${tag}-${name}.png`), Buffer.from(data, "base64"));
}
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(1000); target = await fetch(`http://127.0.0.1:${debug}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => undefined); }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); const w = waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w.reject(new Error(d.error.message)) : w.resolve(d.result); } };
  await send("Page.enable");
  for (const [tag, width, height, mobile] of [["desktop", 1600, 1000, false], ["390", 390, 844, true]]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await send("Page.navigate", { url: "about:blank" });
    await send("Page.navigate", { url: `http://127.0.0.1:${port}/#/token=${made.slice(0, 20)}.` });
    await sleep(5000);
    await report(tag, "1-incomplete-address");
    // A whole made-up token on a tab that has one, with a board that gives no answer about it.
    await run(`(() => { sessionStorage.setItem("braid-token", "${"a1".repeat(24)}"); const real = window.fetch; window.fetch = (url, init) => String(url) === "/api/session" ? Promise.reject(new TypeError("fetch failed")) : real(url, init); location.hash = "#/0004?token=${made}"; })()`);
    await sleep(1500);
    await report(tag, "2-unchecked-address");
  }
} finally {
  await send("Browser.close").catch(() => edge.kill());
  board.kill();
}
