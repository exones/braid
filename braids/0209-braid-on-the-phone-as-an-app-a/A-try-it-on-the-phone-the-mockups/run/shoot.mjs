// The pictures of the mockups at 360x804, and the icons, from a local Chrome. No server, no network.
// node <this file> <empty scratch folder> [pages: leave the icons as they are]
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A Chrome of its own, with its own profile, driven over its debugging port. */
export async function chrome(dir, port) {
  const child = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${resolve(dir, "chrome")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  let to;
  for (let i = 0; i < 60 && to === undefined; i++) {
    await sleep(250);
    to = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).then((v) => v.webSocketDebuggerUrl).catch(() => undefined);
  }
  const ws = new WebSocket(to);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const waiting = new Map();
  /** Every event the browser told of. */
  const heard = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id === undefined) return void heard.push(d);
    const w = waiting.get(d.id);
    waiting.delete(d.id);
    if (w !== undefined) d.error ? w[1](new Error(d.error.message)) : w[0](d.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
  const attach = async (targetId) => {
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const on = (method, params) => send(method, params, sessionId);
    const run = async (expression) => {
      const r = await on("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "failed");
      return r.result.value;
    };
    return { on, run };
  };
  const page = async () => attach((await send("Target.createTarget", { url: "about:blank" })).targetId);
  return { send, attach, page, heard, close: () => send("Browser.close").catch(() => child.kill()) };
}

const SHOTS = {
  "01-start-a-one-at-a-time": "#/", "01-start-b-list": "?v=start:b#/", "02-take-back": "?wait#/", "03-long-a-answers-at-the-bottom": "#/q/q-long", "03-long-b-answers-under-the-question": "?v=answers:b#/q/q-long",
  "04-four-answers": "#/q/q-four", "05-typed-answer": "#/q/q-typed", "06-merge": "#/q/q-merge", "07-merge-confirm": "?sheet#/q/q-merge", "08-answered-elsewhere": "#/q/q-closed", "09-none-waiting": "?none#/", "10-alarm": "#/q/q-alarm",
  "11-way-b-switch-at-the-top": "?v=way:b#/now", "12-happening-a-by-state": "#/now", "12-happening-b-by-programme": "?v=now:b#/now", "13-board-a-lane-tabs": "#/board", "13-board-b-folded-lanes": "?v=board:b#/board",
  "14-details": "#/braid/0304", "15-programmes": "#/programmes", "16-inbox": "#/inbox", "17-talk-to-the-pm": "#/thread", "18-first-use": "#/first", "19-no-connection": "#/offline",
  "20-push-locked-a-words": "#/pic/question", "20-push-locked-b-letters": "#/pic/letters", "21-push-unlocked": "#/pic/question/home", "22-push-sending": "#/pic/sending", "23-push-answered": "#/pic/answered", "24-push-not-sent": "#/pic/notsent", "25-push-merge": "#/pic/merge", "26-push-several-a-each": "#/pic/each", "26-push-several-b-one": "#/pic/one", "27-push-answered-elsewhere": "#/pic/elsewhere",
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mock = fileURLToPath(new URL("../mockups/", import.meta.url));
  mkdirSync(join(mock, "pictures"), { recursive: true });
  const b = await chrome(process.argv[2], 9377);
  try {
    const p = await b.page();
    const shoot = async (w, h, scale, file, clear) => {
      await p.on("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: true });
      await p.on("Emulation.setDefaultBackgroundColorOverride", clear ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
      await sleep(250);
      writeFileSync(file, Buffer.from((await p.on("Page.captureScreenshot", { format: "png" })).data, "base64"));
    };
    // The icons, from the board's own drawing: rounded, full (Android cuts its own shape), and the light one for the choice.
    if (process.argv[3] !== "pages") {
      const svg = readFileSync(join(mock, "../../../../web/public/favicon.svg"), "utf8");
      const light = svg.replaceAll("#FFFFFF", "#TMP").replaceAll("#082A48", "#FFFFFF").replaceAll("#TMP", "#082A48");
      const icon = async (s, name, size, bg, scale) => {
        const html = `<body style="margin:0;background:${bg};display:grid;place-items:center;height:100vh;overflow:hidden">${s.replace(/width="64" height="64"/, `style="width:${scale}vw;height:${scale}vw"`)}</body>`;
        await p.run(`document.documentElement.innerHTML = ${JSON.stringify(html)}`);
        await shoot(size, size, 1, join(mock, name), bg === "transparent");
      };
      await icon(svg, "icon-192.png", 192, "transparent", 100);
      await icon(svg, "icon-512.png", 512, "transparent", 100);
      await icon(svg, "icon-mask.png", 512, "#082A48", 95);
      const round = (s, bg, name) => `<div><div style="width:112px;height:112px;border-radius:50%;overflow:hidden;background:${bg};display:grid;place-items:center">${s.replace(/width="64" height="64"/, 'style="width:106px"')}</div><p>${name}</p></div>`;
      await p.run(`document.documentElement.innerHTML = ${JSON.stringify(`<body style="margin:0;height:100vh;display:flex;justify-content:space-evenly;align-items:center;text-align:center;font:600 16px system-ui;background:linear-gradient(170deg,#7aa7c7,#cdb7d8)">${round(svg, "#082A48", "A · braid")}${round(light, "#FFFFFF", "B · braid")}</body>`)}`);
      await shoot(360, 220, 2, join(mock, "pictures/28-icon-a-dark-b-light.png"));
    }
    for (const [name, at] of Object.entries(SHOTS)) {
      const i = at.indexOf("#");
      await p.on("Page.navigate", { url: "about:blank" });
      await p.on("Page.navigate", { url: `${pathToFileURL(join(mock, "index.html"))}?shot&${at.slice(1, Math.max(i, 1))}${at.slice(i)}` });
      await shoot(360, 804, 2, join(mock, "pictures", `${name}.png`));
      const wide = await p.run("document.documentElement.scrollWidth");
      const small = await p.run("[...document.querySelectorAll('button,a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 44; }).map((e) => e.textContent.trim().slice(0, 30))");
      if (wide > 360 || small.length > 0) console.log(name, "width", wide, "under 44 px:", small);
    }
  } finally {
    await b.close();
  }
}
