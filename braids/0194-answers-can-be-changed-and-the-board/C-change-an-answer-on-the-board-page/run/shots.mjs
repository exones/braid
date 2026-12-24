// The change card on the demo board at desktop width and 390 px: screenshots into <out>, taps counted. Run from the repository
// root after `npm run build`, with Chrome at $CHROME: node <this> <out>. No dependency: Chrome over its DevTools protocol.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (read) => {
  for (let i = 0; i < 200; i++, await sleep(100)) {
    const value = await Promise.resolve().then(read).catch(() => null);
    if (value) return value;
  }
  throw new Error(`timed out: ${read}`);
};
const board = spawn(process.execPath, ["dist/cli.js", "board", "--demo", "--no-open", "--port", "4599"]);
let said = "";
board.stdout.on("data", (d) => (said += d));
const profile = join(tmpdir(), `shots-${process.pid}`);
const chrome = spawn(process.env.CHROME ?? "google-chrome", ["--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${profile}`, "about:blank"]);
try {
  const url = await until(() => /http:\/\/127\.0\.0\.1:4599\/\S*/.exec(said)?.[0]);
  const page = await until(async () => (await (await fetch("http://127.0.0.1:9333/json")).json()).find((t) => t.type === "page"));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => (ws.onopen = done));
  const waiting = new Map();
  ws.onmessage = (m) => { const r = JSON.parse(m.data); waiting.get(r.id)?.(r.result); };
  const cdp = (method, params = {}) => new Promise((done) => { const id = waiting.size + 1; waiting.set(id, done); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (code) => (await cdp("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true })).result.value;
  // The first visible, enabled button whose label or text matches.
  const tap = (match) => until(() => run(`(() => { const b = [...document.querySelectorAll("button,[role=button],[role=tab]")].find((x) => x.offsetParent !== null && !x.disabled && ${match}.test(x.getAttribute("aria-label") ?? x.textContent)); b?.click(); return b !== undefined; })()`));
  for (const [name, width, height, mobile] of [["desktop", 1400, 900, false], ["phone", 390, 844, true]]) {
    // The window as the user sees it, with `show` (an element, as an expression) scrolled to the top of the panel.
    const shot = async (frame, show = "null") => { await sleep(500); await run(`(${show})?.scrollIntoView({ block: "start" })`); await sleep(300); writeFileSync(join(out, `${frame}-${name}.png`), Buffer.from((await cdp("Page.captureScreenshot")).data, "base64")); };
    const card = `document.querySelector("[data-change-card]")`;
    const row = (handle) => `document.querySelector('[aria-label="Change the answer of ${handle}"]')?.closest("div.rounded-lg")`;
    // Reloaded too: the address differs from the page's only in its fragment, which alone loads nothing.
    const open = async () => { await cdp("Page.navigate", { url }); await cdp("Page.reload"); await sleep(2000); if (mobile) await tap("/^Requests/"); };
    await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await open();
    await run(`localStorage.clear()`);
    await open();
    await tap("/failed sign-ins/");
    await tap("/^A\\s*Keep them a year/");
    await until(() => run(`document.body.textContent.includes("— sent")`));
    await shot("f1-sent-card", `document.querySelector('[aria-label^="Change the answer of"]')?.closest("[data-question]")`);
    await run(`localStorage.clear()`);
    await open();
    await tap("/Decided ·/");
    await shot("f3-decided", `[...document.querySelectorAll("button")].find((b) => b.textContent.includes("Decided ·"))`);
    await shot("f4-changed-row", row("amber-kite-f012"));
    await tap("/Change the answer of q-d015/"); // a programme's Close
    await until(() => run(`document.querySelector("[data-facts]") !== null`));
    await shot("f3-close-change", card);
    await tap("/^Close$/");
    await tap("/Change the answer of bold-moss-f014/"); // tap 1
    await until(() => run(`document.querySelector("[data-facts]") !== null`));
    await shot("f2-change", card);
    await tap("/^B\\s*Banker/"); // tap 2
    await until(() => run(`document.querySelector("[data-change-card]") === null`));
    console.log(`${name}: changed in 2 taps`);
    await shot("f1-changed-line");
    await run(`localStorage.clear(); localStorage.setItem("braid-unsent", JSON.stringify([{ project: "demo", handle: "calm-reef-f015", send: "Half-up, and log it", label: "Half-up, and log it", option: false, text: "Which rounding rule should credit notes use?", options: ["Half-up, as the invoices do", "Banker's rounding"], question: null }]))`);
    await open();
    // A question withdrawn before anything was done with it has no facts to show, only why it closed.
    await until(() => run(`document.querySelector("[data-change-card]")?.textContent.includes("Closed while you typed")`));
    await shot("f6-late", card);
  }
  ws.close();
} finally {
  chrome.kill();
  board.kill();
}
