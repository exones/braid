// The built card, control and details page (0173/B): on `braid board --demo` for the states, then on a throwaway programme (a bare
// origin, a clone, pm/demo) where the control sets `free until 18:00 or tomorrow then steady` and `git show` prints the commit.
// After `npm run build`, from the repository root: node braids/0173-.../B-.../run/built.mjs   (writes run/built-*.png)
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cli = resolve(here, "../../../../dist/cli.js");
const temp = mkdtempSync(join(tmpdir(), "built-"));
const env = { ...process.env, HOME: temp, USERPROFILE: temp, APPDATA: temp, LOCALAPPDATA: temp, XDG_CONFIG_HOME: temp, XDG_DATA_HOME: temp, XDG_STATE_HOME: temp, XDG_CACHE_HOME: temp, GIT_CONFIG_NOSYSTEM: "1" };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd, env, encoding: "utf8" });
const origin = join(temp, "origin.git");
const repo = join(temp, "test-project");
mkdirSync(origin);
git(origin, "init", "--bare", "-q", "-b", "main");
git(temp, "clone", "-q", origin, repo);
git(repo, "config", "user.name", "t");
git(repo, "config", "user.email", "t@example.invalid");
writeFileSync(join(repo, "BRAID.md"), "---\nautonomy: steady\n---\n\n# test\n");
mkdirSync(join(repo, "braids/0001-sample"), { recursive: true });
writeFileSync(join(repo, "braids/0001-sample/brief.md"), "---\nid: '0001'\ntitle: Sample\nstatus: In Progress\n---\n\n## Goal\n\nSample.\n");
git(repo, "add", "-A");
git(repo, "commit", "-qm", "init");
git(repo, "push", "-q", "origin", "main");
git(repo, "switch", "-q", "-c", "pm/demo");
mkdirSync(join(repo, "pm"));
writeFileSync(join(repo, "pm/demo.md"), "---\nprogramme: demo\ntitle: Test programme\ngoal: Try the autonomy control\nstate: running\nrows:\n  - P1 | 0001 | Sample | running\n---\n\n# Plan\n");
git(repo, "add", "-A");
git(repo, "commit", "-qm", "docs(pm): demo plan");
git(repo, "push", "-q", "origin", "pm/demo");
git(repo, "switch", "-q", "main");

const browser = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
if (!browser) throw new Error("no Edge or Chrome: set BROWSER_PATH");
const chrome = spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(temp, "profile")}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const endpoint = await new Promise((ok) => chrome.stderr.on("data", (d) => { const m = /DevTools listening on (ws:\S+)/.exec(String(d)); if (m) ok(m[1]); }));
const ws = new WebSocket(endpoint);
await new Promise((ok) => ws.addEventListener("open", ok));
let id = 0;
const waits = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); waits.get(m.id)?.(m); });
const send = (method, params = {}, sessionId) => new Promise((ok, bad) => { const n = ++id; waits.set(n, (m) => (m.error ? bad(new Error(m.error.message)) : ok(m.result))); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

let port = 47310;
async function board(args, cwd) {
  const child = spawn(process.execPath, [cli, "board", "--no-open", "--port", String(port++), ...args], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  const url = await new Promise((ok, bad) => {
    const read = (d) => { out += d; const m = /(http:\/\/(?:127\.0\.0\.1|localhost):\d+\/\S*)/.exec(out); if (m) ok(m[1]); };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("exit", (code) => bad(new Error(`board ended ${code}: ${out}`)));
  });
  return { url, child };
}

async function page(url, phone) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const [width, height] = phone ? [390, 844] : [1440, 900];
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone }, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('braid.programmes.working','open')" }, sessionId);
  const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId)).result.value;
  // The first load carries the access token in the hash; later moves only change the hash.
  const settle = async () => { for (let i = 0; i < 60 && (await run(`/Loading…/.test(document.body.innerText)`)); i++) await sleep(500); await sleep(1500); };
  const goto = async (hash = "") => {
    if (hash === "") await send("Page.navigate", { url }, sessionId);
    else await run(`location.hash = ${JSON.stringify(hash)}`);
    await sleep(1500);
    await settle();
  };
  const click = async (js) => { const ok = await run(`(() => { const el = ${js}; if (!el) return false; el.click(); return true; })()`); if (!ok) throw new Error(`not found: ${js}`); await sleep(700); };
  const shot = async (name) => { const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId); writeFileSync(join(here, `${name}.png`), Buffer.from(data, "base64")); console.log("shot", name); };
  const open = async () => { if (!phone) await run(`document.querySelector('button[aria-label="Open the programmes panel"]')?.click()`); await sleep(500); };
  await goto();
  await open();
  return { open, goto, click, shot, run, close: () => send("Target.closeTarget", { targetId }) };
}

const visible = (selector) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetParent !== null)`;
const button = (words) => `[...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(${JSON.stringify(words)}))`;

const demo = await board(["--demo"], temp);
for (const phone of [false, true]) {
  const p = await page(demo.url, phone);
  const kind = phone ? "phone" : "desktop";
  const toBoard = async () => {
    await p.click(`[...document.querySelectorAll("button, [role=tab]")].find((b) => b.textContent.trim() === "Board")`);
  };
  if (phone) {
    await toBoard();
    await p.click(`[...document.querySelectorAll("button[aria-expanded]")].find((b) => /needs you/.test(b.textContent))`);
    await p.run(`document.querySelector("[data-autonomy$='/working-product']").scrollIntoView({ block: "center" })`);
  }
  await p.shot(`built-${kind}-1-cards`);
  await p.click(visible("[data-autonomy$='/working-product']"));
  await p.shot(`built-${kind}-2-control`);
  await p.click(button("Cancel"));
  await p.goto("#/programme/demo/working-product");
  await p.shot(`built-${kind}-3-details`);
  await p.close();
}
demo.child.kill();

const live = await board(["--no-pause"], repo);
for (const phone of [false, true]) {
  const p = await page(live.url, phone);
  const kind = phone ? "phone" : "desktop";
  if (phone) {
    await p.click(`[...document.querySelectorAll("button, [role=tab]")].find((b) => b.textContent.trim() === "Board")`);
    await p.click(`[...document.querySelectorAll("button[aria-expanded]")].find((b) => /needs you/.test(b.textContent))`);
    // A working programme's row has no chip: its name opens the details, where the chip is.
    await p.click(`[...document.querySelectorAll("button[data-opens-details]")].find((b) => b.querySelector("b")?.textContent.includes("demo"))`);
    await p.shot("built-live-phone-0-details");
  }
  await p.click(visible("[data-autonomy$='/demo']"));
  if (!phone) {
    await p.click(`[...document.querySelectorAll("label")].find((l) => l.querySelector("b")?.textContent === "free")?.querySelector("input")`);
    await p.click(button("tomorrow 09:00"));
  } else {
    await p.click(`[...document.querySelectorAll("label")].find((l) => l.querySelector("b")?.textContent === "careful")?.querySelector("input")`);
  }
  await p.shot(`built-live-${kind}-1-set`);
  await p.click(button(phone ? "Set careful" : "Set free"));
  const started = Date.now();
  while (Date.now() - started < 90000 && (await p.run(`/Setting…/.test(document.body.innerText)`))) await sleep(500);
  console.log("action took ms", Date.now() - started, await p.run(`document.querySelector("[role=alert]")?.textContent ?? "no error"`));
  const set = phone ? "careful" : "free";
  const after = Date.now();
  while (Date.now() - after < 60000 && !(await p.run(`[...document.querySelectorAll("[data-autonomy]")].some((e) => e.textContent.includes(${JSON.stringify(set)}))`))) await sleep(500);
  console.log("card shows the new preset after ms", Date.now() - after);
  await p.shot(`built-live-${kind}-2-after`);
  git(repo, "fetch", "-q", "origin");
  console.log(git(repo, "show", "--stat", "--format=%h %s", "origin/pm/demo"));
  console.log(git(repo, "show", "--format=", "origin/pm/demo"));
  await p.close();
}
live.child.kill();
await send("Browser.close");
chrome.kill();
