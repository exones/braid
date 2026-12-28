// 0218's browser proof: the built page of two commits, the same sample data, headless Chrome.
//   node measure.mjs <check|faults|scroll|time> <before dist/web> <after dist/web> <all.json> <out dir>
// all.json is `GET /api/all` of `braid board --demo`; its braids are copied to 156 here. No board runs: a small server
// gives the page, that data, and a reply to an answer after ANSWER_MS. Nothing is read from or sent to a real board.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import os from "node:os";

const [mode, beforeDir, afterDir, dataFile, out] = process.argv.slice(2);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ANSWER_MS = 6000;
const PORTS = { before: 8801, after: 8802 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const data = JSON.parse(readFileSync(dataFile, "utf8"));
const copies = [1, 2].flatMap((k) => data.braids.map((b) => {
  const id = String(Number(b.id) + 1000 * k).padStart(4, "0");
  return { ...b, id, strands: b.strands.map((s) => ({ ...s, id: s.id.replace(b.id, id) })) };
}));
data.braids.push(...copies);
// `faults`: the sample's one Backlog card is held by its programme; free it, so it offers Plan it.
if (mode === "faults") {
  const b = data.braids.find((x) => x.project === "demo" && x.id === "0039");
  b.start = { ...b.start, reason: null };
}
const posts = [];
const questions = data.questions;

let reads = 0;
const serve = (dir) => createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  const send = (body, type = "application/json", status = 200) => { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  if (path === "/api/all") {
    // A refresh brings new ages, as the board's does.
    if (mode !== "check") reads += 1;
    return send(JSON.stringify({ ...data, projects: data.projects.map((p) => ({ ...p, ageMs: reads })) }));
  }
  if (path === "/api/session") return send("", "text/plain", 204);
  if (path === "/api/events") { res.writeHead(200, { "content-type": "text/event-stream" }); return res.write(": open\n\n"); }
  if (path.startsWith("/api/action/")) {
    let text = "";
    req.on("data", (c) => (text += c));
    return void req.on("end", () => {
      const name = path.slice("/api/action/".length);
      posts.push(name);
      setTimeout(() => {
        // `faults`: an answered request leaves the next read, as on the board.
        if (mode === "faults" && name === "answer") data.questions = data.questions.filter((q) => q.handle !== JSON.parse(text).handle);
        send("{}");
      }, ANSWER_MS);
    });
  }
  if (path === "/blank") return send("<!doctype html>", "text/html");
  if (path.startsWith("/api/")) return send("{}", "application/json", 404);
  try {
    const file = path === "/" ? "index.html" : path.slice(1);
    const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png" };
    return send(readFileSync(join(dir, file)), types[extname(file)] ?? "application/octet-stream");
  } catch {
    return send("", "text/plain", 404);
  }
}).listen(PORTS[dir === beforeDir ? "before" : "after"], "127.0.0.1");
const servers = [serve(beforeDir), serve(afterDir)];

const profile = join(out, `profile-${process.pid}`);
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--remote-debugging-port=9347", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
let targets;
for (let i = 0; i < 100 && targets === undefined; i += 1) {
  await sleep(200);
  targets = await fetch("http://127.0.0.1:9347/json").then((r) => r.json()).catch(() => undefined);
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) pending.get(m.id)(m);
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
};
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  id += 1;
  pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
  ws.send(JSON.stringify({ id, method, params }));
});
const js = async (expression) => {
  const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description} in ${expression}`);
  return r.result.value;
};
await cdp("Runtime.enable");
await cdp("Page.enable");
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([e.startTime, e.duration]))).observe({ type: 'longtask' });" });

const size = (width) => cdp("Emulation.setDeviceMetricsOverride", { width, height: width < 768 ? 720 : 900, deviceScaleFactor: 1, mobile: width < 768 });
/** A fresh page: empty storage, the phone view as named. */
async function open(version, width, view) {
  const origin = `http://127.0.0.1:${PORTS[version]}`;
  await cdp("Emulation.setCPUThrottlingRate", { rate: 1 });
  await size(width);
  await cdp("Page.navigate", { url: "about:blank" });
  await cdp("Storage.clearDataForOrigin", { origin, storageTypes: "all" });
  await cdp("Page.navigate", { url: `${origin}/blank` });
  await sleep(200);
  await js(`sessionStorage.clear(); sessionStorage.setItem("braid-token", "x"); localStorage.setItem("braid-phone-view", ${JSON.stringify(view)})`);
  await cdp("Page.navigate", { url: `${origin}/` });
  for (let i = 0; i < 100; i += 1) {
    await sleep(200);
    if (await js(`document.querySelector('[role=tablist][aria-label="Board or requests"]') !== null`)) break;
  }
  await sleep(1500);
}

const elements = () => js("document.querySelectorAll('*').length");
const present = () => js(`({ questions: !!document.querySelector('aside[aria-label=Questions]'), lanes: !!document.querySelector('[role=tablist][aria-label=Lanes]'), programmes: !!document.querySelector('aside[aria-label=Programmes]') })`);
const click = (expression) => js(`(() => { const e = ${expression}; if (!e) throw new Error("nothing to click"); e.click(); })()`);
const viewTab = (name) => `[...document.querySelectorAll('[role=tablist][aria-label="Board or requests"] button')].find((b) => b.textContent.startsWith(${JSON.stringify(name)}))`;
const laneTab = (name) => `[...document.querySelectorAll('[role=tablist][aria-label=Lanes] button')].find((b) => b.textContent.includes(${JSON.stringify(name)}))`;
const selectedLane = () => js(`document.querySelector('[role=tablist][aria-label=Lanes] [aria-selected=true]').textContent`);
// On the phone the area `.board-page` scrolls, not the document (0217).
const top = () => js(`document.querySelector('.board-page').scrollTop`);
const setTop = (n) => js(`void (document.querySelector('.board-page').scrollTop = ${n})`);
const shot = async (name) => writeFileSync(join(out, `${name}.png`), Buffer.from((await cdp("Page.captureScreenshot", { format: "png" })).data, "base64"));
const firstOption = `[...document.querySelectorAll('aside[aria-label=Questions] [data-question] button')].find((b) => b.querySelector('b')?.textContent === 'A')`;
async function openQuestion() {
  const rows = await js(`document.querySelectorAll('aside[aria-label=Questions] [data-question][aria-expanded=false]').length`);
  for (let i = 0; i < rows; i += 1) {
    await click(`document.querySelectorAll('aside[aria-label=Questions] [data-question][aria-expanded=false]')[${i}]`);
    // On the phone a tap within 400 ms of its buttons appearing is ignored.
    await sleep(700);
    if (await js(`!!(${firstOption})`)) return;
  }
  throw new Error("no question with options");
}

const log = (...a) => console.log(...a);
try {
  if (mode === "check") {
    log(`braids in the data: ${data.braids.length}, questions: ${data.questions.length}`);
    for (const view of ["requests", "board"]) {
      for (const version of ["before", "after"]) {
        await open(version, 360, view);
        log(`360 ${version} ${view} view: ${await elements()} elements; in the page: ${JSON.stringify(await present())}`);
        await shot(`360-${version}-${view}`);
      }
    }
    // Wide: the same page before and after.
    const html = {};
    for (const version of ["before", "after"]) {
      await open(version, 1280, "requests");
      html[version] = await js("document.getElementById('root').innerHTML");
      log(`1280 ${version}: ${await elements()} elements; in the page: ${JSON.stringify(await present())}`);
      await shot(`1280-${version}`);
    }
    const at = [...html.before].findIndex((c, i) => c !== html.after[i]);
    log(`1280 #root markup identical before and after: ${html.before === html.after} (${html.before.length} and ${html.after.length} characters)${at < 0 ? "" : `; first difference before "${html.before.slice(at - 150, at + 100)}" after "${html.after.slice(at - 150, at + 100)}"`}`);

    // The pace marks sit where the clock puts them, so they move between two loads.
    const still = (m) => m.replace(/left: [0-9.]+%/g, "left: N%");
    log(`the same with the clock-placed marks' positions left out: ${still(html.before) === still(html.after)}`);

    // There and back: lane, opened strands, scroll; then the Requests tab's card, typed answer and scroll.
    await open("after", 360, "board");
    await click(laneTab("Working"));
    await sleep(300);
    const strands = `[...document.querySelectorAll('section:not(.max-md\\\\:hidden) button[aria-expanded]')].find((b) => b.textContent.includes("strands"))`;
    await click(strands);
    await sleep(300);
    await setTop(500);
    const before = { lane: await selectedLane(), strands: await js(`(${strands}).getAttribute("aria-expanded")`), y: await top() };
    await click(viewTab("Requests"));
    await sleep(400);
    log(`switched to Requests: in the page ${JSON.stringify(await present())}`);
    await openQuestion();
    await click(`document.querySelector('aside[aria-label=Questions] button[aria-label="Custom answer"]')`);
    await sleep(200);
    await js(`(() => { const i = document.querySelector('input[aria-label="Your answer"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, "typed before leaving"); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await setTop(260);
    const card = `document.querySelector('input[aria-label="Your answer"]')`;
    const requests = { handle: await js(`${card}.closest('[data-question]').dataset.question`), y: await top() };
    await click(viewTab("Board"));
    await sleep(400);
    const after = { lane: await selectedLane(), strands: await js(`(${strands}).getAttribute("aria-expanded")`), y: await top() };
    log(`Board left as ${JSON.stringify(before)}, came back as ${JSON.stringify(after)}; in the page ${JSON.stringify(await present())}`);
    await click(viewTab("Requests"));
    await sleep(400);
    log(`Requests left as ${JSON.stringify({ ...requests, typed: "typed before leaving" })}, came back as ${JSON.stringify({ handle: await js(`${card}.closest('[data-question]').dataset.question`), y: await top(), typed: await js(`${card}.value`) })}`);
    await shot("360-after-requests-back");

    // Across 768 px, without a reload.
    await js("window.__same = 1");
    for (const [width, view] of [[1280, "Requests"], [360, "Requests"], [767, "Requests"], [768, "Requests"], [360, "Requests"]]) {
      await size(width);
      await sleep(500);
      log(`resized to ${width}: in the page ${JSON.stringify(await present())}, typed answer "${await js(`${card}?.value ?? null`)}", same page ${await js("window.__same === 1")}`);
    }
    await click(viewTab("Board"));
    await sleep(300);
    await size(1280);
    await sleep(500);
    log(`Board view widened to 1280: in the page ${JSON.stringify(await present())}`);
    await size(360);
    await sleep(500);
    log(`and narrowed to 360: in the page ${JSON.stringify(await present())}, lane ${await selectedLane()}`);

    // An answer sent, then the other view while it goes: the card says the same as when you stay.
    for (const [version, away] of [["before", true], ["after", false], ["after", true]]) {
      await open(version, 360, "requests");
      await openQuestion();
      const sent = await js(`(${firstOption}).closest('[data-question]').dataset.question`);
      await click(firstOption);
      await sleep(300);
      log(`tapped, waiting card: ${await js(`document.querySelector('[data-question="${sent}"]')?.textContent.slice(0, 120)`)}`);
      if (away) await click(viewTab("Board"));
      await sleep(5000 + ANSWER_MS + 1000);
      if (away) await click(viewTab("Requests"));
      await sleep(500);
      log(`${version}, answered ${sent}, ${away ? "away while it went" : "stayed"}: ${await js(`(() => { const c = document.querySelector('[data-question="${sent}"]'); return c === null ? "card gone" : (c.getAttribute("aria-expanded") === "false" ? "folded line" : "open card") + ", says: " + c.textContent.slice(-170); })()`)}`);
    }
  } else if (mode === "scroll") {
    // 0217: the document never scrolls, and a scroller that fills the window has an ancestor that clips, so Chrome can't
    // take it for the page (the scan of its report).
    const still = () => js(`(() => { window.scrollTo(0, 500); return "document " + document.documentElement.scrollHeight + "/" + innerHeight + " at " + scrollY; })()`);
    const scan = () => js(`[...document.querySelectorAll('*')].filter((e) => {
      const c = getComputedStyle(e);
      if (![c.overflowX, c.overflowY].some((o) => o === "auto" || o === "scroll")) return false;
      const r = e.getBoundingClientRect();
      return Math.round(r.left) <= 0 && Math.round(r.top) <= 0 && e.clientWidth >= innerWidth && e.clientHeight >= innerHeight;
    }).map((e) => {
      let at = e;
      for (;;) {
        const position = getComputedStyle(at).position;
        let next = at.parentElement;
        if (position === "fixed") while (next && getComputedStyle(next).transform === "none") next = next.parentElement;
        else if (position === "absolute") while (next && getComputedStyle(next).position === "static" && getComputedStyle(next).transform === "none") next = next.parentElement;
        at = next;
        if (!at || at === document.body || at === document.documentElement) return (e.className.split(" ")[0] || e.tagName) + " NOT CLIPPED";
        const c = getComputedStyle(at);
        if (c.overflowX !== "visible" || c.overflowY !== "visible") return (e.className.split(" ")[0] || e.tagName) + " clipped by " + (at.id ? "#" + at.id : at.tagName) + " " + c.overflowY;
      }
    }).join(", ") || "none fills the window"`);
    for (const height of [720, 664]) {
      for (const version of ["before", "after"]) {
        log(`--- ${version}, 360 x ${height}`);
        await open(version, 360, "board");
        await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height, deviceScaleFactor: 1, mobile: true });
        await sleep(400);
        const here = async (what) => log(`${what}: area at ${await top()}; ${await still()}; ${await scan()}`);
        await setTop(1500);
        await here("Board, scrolled");
        await click(viewTab("Requests"));
        await sleep(500);
        await here("to Requests, first time");
        await setTop(260);
        await click(viewTab("Board"));
        await sleep(500);
        await here("to Board (left at 1500)");
        await click(viewTab("Requests"));
        await sleep(500);
        await here("to Requests (left at 260)");
        for (const [view, place] of [["Board", 1500], ["Requests", 900]]) {
          await click(viewTab(view));
          await sleep(500);
          await setTop(place);
          await js(`void (location.hash = "#/inbox")`);
          await sleep(700);
          await setTop(0);
          await js("history.back()");
          await sleep(900);
          await here(`${view} at ${place}, inbox, Back`);
        }
      }
    }
  } else if (mode === "faults") {
    const field = `document.querySelector('input[aria-label="Your answer"]')`;
    const type = async () => {
      await openQuestion();
      await click(`document.querySelector('aside[aria-label=Questions] button[aria-label="Custom answer"]')`);
      await sleep(200);
      await js(`(() => { const i = ${field}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, "typed"); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    };
    const value = () => js(`${field}?.value ?? null`);
    const strands = `[...document.querySelectorAll('section:not(.max-md\\\\:hidden) button[aria-expanded]')].find((b) => b.textContent.includes("strands"))`;
    const button = (text) => `[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim().endsWith(${JSON.stringify(text)}))`;
    const state = (e) => js(`(() => { const b = ${e}; return b == null ? "not there" : b.disabled ? "disabled" : "enabled"; })()`);
    const away = async (from, back) => { await click(viewTab(from)); await sleep(300); await click(viewTab(back)); await sleep(500); };
    for (const version of ["before", "after"]) {
      log(`--- ${version}`);
      await open(version, 360, "requests");
      await type();
      await click(viewTab("Board"));
      await sleep(300);
      await size(844);
      await sleep(500);
      log(`A: typed at 360, switched to Board, widened to 844: the field holds ${JSON.stringify(await value())}`);

      await open(version, 1280, "board");
      await type();
      await size(700);
      await sleep(500);
      await size(1280);
      await sleep(500);
      log(`B: typed at 1280 (phone view Board), narrowed to 700 and back: the field holds ${JSON.stringify(await value())}`);

      await open(version, 360, "board");
      await click(laneTab("Working"));
      await sleep(300);
      await click(strands);
      await click(viewTab("Requests"));
      await sleep(300);
      await size(1280);
      await sleep(500);
      log(`strands opened at 360, switched to Requests, widened to 1280: ${await js(`[...document.querySelectorAll('button[aria-expanded=true]')].filter((b) => b.textContent.includes("strands")).length`)} card with open strands`);

      await open(version, 1280, "requests");
      await type();
      const handle = await js(`${field}.closest('[data-question]').dataset.question`);
      await click(`document.querySelector('[data-question="${handle}"] button[aria-label="Close the card"]')`);
      await sleep(300);
      await click(`document.querySelector('[data-question="${handle}"]')`);
      await sleep(500);
      log(`wide, card closed and reopened: the field holds ${JSON.stringify(await value())}`);

      // Plan it: Cancel while it starts, away and back, confirm again.
      await open(version, 360, "board");
      await click(laneTab("Not started"));
      await sleep(300);
      const plan = `document.querySelector('button[aria-label^="Plan it"]')`;
      posts.length = 0;
      await click(plan);
      await sleep(300);
      await click(button("Start coordinator"));
      await sleep(300);
      await click(button("Cancel"));
      await away("Requests", "Board");
      await click(plan);
      await sleep(300);
      log(`Plan it, cancelled while starting, away and back, pressed again: confirm button ${await state(button("Starting…") + " ?? " + button("Start coordinator"))}`);
      await js(`(${button("Start coordinator")})?.click()`);
      await sleep(ANSWER_MS + 1500);
      await away("Requests", "Board");
      log(`  after the reply, away and back: Plan it is ${await state(plan)}; "Coordinator started" ${await js(`document.body.textContent.includes("Coordinator started")`)}; start posts: ${posts.filter((p) => p === "start").length}`);

      // Merge: the same from the Requests view.
      await open(version, 360, "requests");
      posts.length = 0;
      const merge = `document.querySelector('[data-question] button[aria-label="Merge"]:not([disabled])')`;
      const rows = await js(`document.querySelectorAll('[data-question][aria-expanded=false]').length`);
      for (let i = 0; i < rows && !(await js(`!!(${merge})`)); i += 1) {
        await click(`document.querySelectorAll('[data-question][aria-expanded=false]')[${i}]`);
        await sleep(700);
      }
      await click(merge);
      await sleep(300);
      await click(button("Ask coordinator to merge"));
      await sleep(300);
      await click(button("Cancel"));
      await away("Board", "Requests");
      await js(`(${merge})?.click()`);
      await sleep(300);
      await js(`(${button("Ask coordinator to merge")})?.click()`);
      await sleep(ANSWER_MS + 1500);
      log(`Merge, cancelled while asking, away and back, pressed again: merge posts ${posts.filter((p) => p === "merge").length}; the button is then ${await state(`document.querySelector('[data-question] button[aria-label="Merge"]')`)}`);

      // Retry under Decided.
      await open(version, 360, "requests");
      posts.length = 0;
      const retry = `document.querySelector('button[aria-label^="Retry the wake"]')`;
      await click(`[...document.querySelectorAll('aside[aria-label=Questions] button')].find((b) => b.textContent.includes("Decided ·"))`);
      await sleep(700);
      await click(retry);
      await away("Board", "Requests");
      const open2 = await js(`!!(${retry})`);
      if (!open2) await click(`[...document.querySelectorAll('aside[aria-label=Questions] button')].find((b) => b.textContent.includes("Decided ·"))`);
      await sleep(300);
      log(`Retry, pressed, away and back: ${await state(retry)}`);
      await js(`(${retry})?.click()`);
      await sleep(ANSWER_MS + 1500);
      log(`  wake posts ${posts.length} (${[...new Set(posts)].join(", ")}); beside it: ${await js(`(${retry})?.parentElement.querySelector('[role=status]')?.textContent ?? null`)}`);

      // The next question opens by itself, also after a switch while the answer goes.
      data.questions = questions;
      await open(version, 360, "requests");
      await openQuestion();
      const sent = await js(`(${firstOption}).closest('[data-question]').dataset.question`);
      await click(firstOption);
      await sleep(6000);
      await away("Board", "Requests");
      await sleep(ANSWER_MS);
      await click(`document.querySelector('button[aria-label=Refresh]')`);
      await sleep(1500);
      log(`answered ${sent}, away and back while it was sent: open card then ${await js(`document.querySelector('[data-question]:not([aria-expanded])')?.dataset.question ?? "none"`)}`);
      data.questions = questions;
    }
  } else {
    const busy = () => {
      const sample = () => os.cpus().reduce((a, c) => [a[0] + c.times.idle, a[1] + Object.values(c.times).reduce((x, y) => x + y, 0)], [0, 0]);
      const start = sample();
      return () => { const end = sample(); return Math.round(100 * (1 - (end[0] - start[0]) / (end[1] - start[1]))); };
    };
    const total = async (from) => Math.round((await js(`window.__long.filter(([s]) => s >= ${from}).map(([, d]) => d)`)).reduce((a, b) => a + b, 0));
    const whole = busy();
    const results = [];
    log(`machine: ${os.cpus().length} logical CPUs, ${os.cpus()[0].model}; ${new Date().toISOString()}`);
    for (const rate of [4, 6]) {
      for (let run = 1; run <= 3; run += 1) {
        for (const version of ["before", "after"]) {
          const load = busy();
          await open(version, 360, "requests");
          await cdp("Emulation.setCPUThrottlingRate", { rate });
          await sleep(1500);
          let from = await js("performance.now()");
          await click(`document.querySelector('button[aria-label=Refresh]')`);
          await sleep(6000);
          const refresh = await total(from);
          await openQuestion();
          await sleep(1500);
          from = await js("performance.now()");
          await click(firstOption);
          await sleep(5000 + ANSWER_MS);
          // From the tap to the reply: the 5 s in which it can be taken back and the send itself.
          const span = 5000 + ANSWER_MS;
          const blocked = await total(from);
          // Each switch, from the click to the second frame after it.
          const switchTo = (name) => js(`new Promise((done) => { const t = performance.now(); (${viewTab(name)}).click(); requestAnimationFrame(() => requestAnimationFrame(() => done(Math.round(performance.now() - t)))); })`);
          await sleep(1000);
          const toBoard = await switchTo("Board");
          await sleep(1500);
          const toRequests = await switchTo("Requests");
          const r = { rate, run, version, refresh, send: blocked, sendShare: Math.round((100 * blocked) / span), toBoard, toRequests, machineBusy: load() };
          results.push(r);
          log(JSON.stringify(r));
        }
      }
    }
    const median = (v) => v.sort((a, b) => a - b)[1];
    for (const rate of [4, 6]) {
      for (const version of ["before", "after"]) {
        const of = results.filter((r) => r.rate === rate && r.version === version);
        const m = (k) => median(of.map((r) => r[k]));
        log(`median ${rate}x ${version}: refresh ${m("refresh")} ms of long tasks, send ${m("send")} ms (${m("sendShare")} %), switch to Board ${m("toBoard")} ms, to Requests ${m("toRequests")} ms`);
      }
    }
    log(`machine busy over the whole run: ${whole()} %`);
  }
} finally {
  log(`page errors: ${errors.length === 0 ? "none" : errors.join("; ")}`);
  chrome.kill();
  for (const s of servers) { s.closeAllConnections(); s.close(); }
}
process.exit(0);
