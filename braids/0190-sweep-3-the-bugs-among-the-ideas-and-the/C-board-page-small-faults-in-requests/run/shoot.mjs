import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [, , dir, out] = process.argv;
const token = /token=([0-9a-f]+)/.exec(readFileSync(join(dir, "board.out"), "utf8"))[1];
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", "--remote-debugging-port=47932", `--user-data-dir=${join(dir, "home", "edge")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, n = 0;
const waiting = new Map();
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++n; waiting.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
// What the demo lacks, put into the page's replies: an estimate and a second request with the PM, and a long "blocks" list.
const inject = `(() => { const real = window.fetch; const long = ["0080/A","0080/B","0080/C","0080/D","0080/E","0080/F","0080/G","0080/H"]; window.fetch = async (...a) => { const r = await real(...a); const url = String(a[0]); if (!url.startsWith("/api/all") && !url.startsWith("/api/item")) return r; const d = await r.json();
  const eta = new Date(Date.now() + 3600e3).toISOString();
  const patch = (c) => { if (c && c.pm && c.pm.text.startsWith("The PM is handling")) { c.pm.eta = eta; c.pm.more = 1; } };
  if (d.braids) { for (const b of d.braids) { patch(b); for (const s of b.strands) patch(s); } for (const q of d.questions) if (q.blocks.length > 0 && q.id === "0004/B") q.blocks = long; }
  else { patch(d); patch(d.braid); for (const n of [d.need, ...(d.asks ?? [])]) if (n && n.blocks) n.blocks = long; }
  return new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } }); }; })()`;
async function size(width, height, mobile) { await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }); await sleep(800); }
async function shot(name) { const { data } = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(out, name + ".png"), Buffer.from(data, "base64")); }
async function element(name, find) {
  const box = await run(`(() => { const e = (${find}); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`);
  if (!box) { console.log("missing", name); return; }
  await sleep(300);
  const { data } = await send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } });
  writeFileSync(join(out, name + ".png"), Buffer.from(data, "base64"));
  console.log("shot", name);
}
const card = (text) => `[...document.querySelectorAll("[data-opens-details]")].filter((e) => e.offsetParent && e.textContent.includes(${JSON.stringify(text)})).sort((a, b) => a.textContent.length - b.textContent.length).map((e) => e.closest(".mb-2") ?? e)[0]`;
const button = (text) => `[...document.querySelectorAll("button")].find((b) => b.offsetParent && b.textContent.includes(${JSON.stringify(text)}))`;
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(1000); target = await fetch("http://127.0.0.1:47932/json/list").then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => undefined); }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); const w = waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w.reject(new Error(d.error.message)) : w.resolve(d.result); } };
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: inject });
  for (const [tag, width, height, mobile] of [["desktop", 1600, 1000, false], ["390", 390, 844, true]]) {
    await size(width, height, mobile);
    await send("Page.navigate", { url: "about:blank" });
    await send("Page.navigate", { url: "http://127.0.0.1:47931/" });
    await sleep(5000);
    // The URL with its token, opened in the tab that already shows the board.
    await run(`location.hash = "#token=${token}"`);
    await sleep(1500);
    console.log(tag, "hash after token:", JSON.stringify(await run("location.hash")), "error panel:", await run(`document.body.textContent.includes("not a braid or strand id")`), "page width:", await run("document.documentElement.scrollWidth"));
    await shot(`${tag}-1-token-url-board`);
    await run(`(() => { const i = [...document.querySelectorAll("label")].find((l) => l.textContent.trim() === "Details")?.querySelector("input"); if (i && !i.checked) i.click(); })()`);
    await sleep(800);
    await run(`location.hash = "#/p/demo/0004/B"`);
    await sleep(2500);
    await element(`${tag}-2-blocks-line`, `document.querySelector("[role=dialog]")`);
    console.log(tag, "page width with details:", await run("document.documentElement.scrollWidth"), "dialog scroll/client:", await run(`(() => { const e = document.querySelector("[role=dialog] .overflow-auto"); return e ? e.scrollWidth + "/" + e.clientWidth : null; })()`));
    await run(`location.hash = "#/"`);
    await sleep(800);
    if (mobile) { await run(`[...document.querySelectorAll("button,[role=tab]")].find((b) => b.offsetParent && /^Board/.test(b.textContent.trim()))?.click()`); await sleep(500);
      await run(`document.querySelectorAll('button[aria-expanded="false"].uppercase').forEach((b) => b.offsetParent && b.click())`); await sleep(1000); }
    console.log(tag, "pm card:", await run(`(() => { const e = (${card("expects to answer by")}); if (!e) return null; e.scrollIntoView({ block: "center", inline: "center" }); return true; })()`));
    await sleep(500);
    {
      const box = await run(`(() => { const e = (${card("expects to answer by")}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`);
      if (box) { const { data } = await send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } }); writeFileSync(join(out, tag + "-3-pm-line.png"), Buffer.from(data, "base64")); }
    }
    if (mobile) { await run(`${button("Requests")}?.click()`); await sleep(1000); }
    await element(`${tag}-4-stale-row`, `document.querySelector("[data-stale-read]")?.closest("[data-question]")`);
    await run(`document.querySelector("[data-stale-read]")?.closest("[data-question]").click()`);
    await sleep(800);
    await element(`${tag}-5-stale-opened`, `document.querySelector("[data-stale-read]")?.closest("[data-question]")`);
    await run(`${button("Decided ·")}?.click()`);
    await sleep(800);
    await element(`${tag}-6-decided-times`, `(() => { const f = ${button("Decided ·")}; return f?.nextElementSibling; })()`);
    console.log(tag, "page width with panel:", await run("document.documentElement.scrollWidth"));
    await run(`location.hash = "#/p/demo/0009/A"`);
    await sleep(2500);
    await element(`${tag}-7-details-pm`, `document.querySelector("[role=dialog]")`);
    await run(`location.hash = "#/"`);
    await sleep(800);
    if (mobile) await run(`${button("All projects")}?.click()`); else await run(`${button("Show projects")}?.click()`);
    await sleep(800);
    if (!mobile) await element(`${tag}-8-demo-error`, `[...document.querySelectorAll("[role=note]")].find((e) => e.textContent.includes("status must be one of"))`);
    else await shot(`${tag}-8-projects-sheet`);
    if (!mobile) await run(`${button("Hide projects")}?.click()`);
  }
} finally {
  await send("Browser.close").catch(() => edge.kill());
}
