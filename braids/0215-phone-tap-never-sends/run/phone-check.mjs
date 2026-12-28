// 0215: the browser check on demo data. Usage, after `npm run build`: node phone-check.mjs <repository> <folder for pictures>. Needs Chrome; writes nothing but the pictures and a temporary home.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [repo, out] = process.argv.slice(2);
const home = mkdtempSync(join(tmpdir(), "b0215-"));
const env0 = { ...process.env };
for (const k of ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]) process.env[k] = home;
const Board = await import(pathToFileURL(join(repo, "dist/commands/board.js")).href);
const sent = [];
const demo = Board.demoSources();
// The demo's requests mostly have handle == code: give one words (as every real request has) and add 40 copies, so the list is long.
const longList = () => {
  const sig = demo.signals();
  const r = sig.open.find((x) => x.code === "q-d026");
  const named = { ...r, words: "calm otter" };
  const copies = Array.from({ length: 40 }, (_, n) => ({ ...r, code: `q-x${100 + n}`, words: "plain heron", text: `Filler question ${n}?` }));
  const swap = (x) => (x.code === "q-d026" ? named : x);
  return { ...sig, open: [...sig.open.map(swap), ...copies], requests: new Map([...sig.requests].map(([k, v]) => [k, swap(v)])) };
};
const server = await Board.startBoardWith({ ...demo, signals: longList, action: (name) => (name === "answer" ? async (body) => (sent.push(body), { ok: true }) : demo.action(name)) }, join(repo, "dist/web"));
console.error("served", server.url);
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(home, "chrome")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore", env: env0 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portFile = join(home, "chrome", "DevToolsActivePort");
while (!existsSync(portFile)) await sleep(100);
await sleep(200);
console.error("chrome up");
const [port, path] = readFileSync(portFile, "utf8").split("\n");
const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const open = new Map(); let session;
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { open.get(d.id)(d); open.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((res, rej) => {   setTimeout(() => rej(new Error("cdp timeout " + method + " " + (params.expression ?? "").slice(0, 80))), 30000).unref(); const id = ++seq; open.set(id, (d) => (d.error ? rej(new Error(method + " " + d.error.message)) : res(d.result))); ws.send(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) })); });
console.error("ws");
const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
session = (await cdp("Target.attachToTarget", { targetId, flatten: true })).sessionId;
const js = async (expression) => { const r = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(expression + " " + r.exceptionDetails.exception?.description); return r.result.value; };
const until = async (expression, ms = 25000) => { const end = Date.now() + ms; for (;;) { const v = await js(expression); if (v) return v; if (Date.now() > end) throw new Error("never: " + expression); await sleep(100); } };
const tapAt = async (x, y) => { await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await sleep(40); await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(60); };
const rect = (sel) => js(`(()=>{const e=${sel};if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,top:b.top,bottom:b.bottom,h:b.height,w:b.width}})()`);
// What scrolls on the phone since 0217: the area inside the page, not the window.
const AREA = `document.querySelector('.board-page')`;
const Q = "Should the audit log keep failed sign-ins";
const TEXT = "Keep them a year";
const card = `document.querySelector('[data-waiting]')`;
const button = (words) => `[...document.querySelectorAll('[data-waiting] button')].find(b=>b.textContent.startsWith(${JSON.stringify(words)}))`;
const option = (letter) => `[...document.querySelectorAll('[data-question] button')].find(b=>b.querySelector('b')?.textContent===${JSON.stringify(letter)})`;
let tab = targetId, metrics, touch;
const load = async () => {
  session = undefined;
  await cdp("Target.closeTarget", { targetId: tab });
  tab = (await cdp("Target.createTarget", { url: "about:blank" })).targetId;
  session = (await cdp("Target.attachToTarget", { targetId: tab, flatten: true })).sessionId;
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", metrics);
  await cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `if(!sessionStorage.getItem("cleared")){localStorage.removeItem("braid-sends");sessionStorage.setItem("cleared","1")}` });
  await cdp("Page.navigate", { url: `${server.url}#token=${server.token}` });
  await until(`[...document.querySelectorAll('button,[role=tab]')].some(b=>/^Requests/.test(b.textContent))`);
  await js(`[...document.querySelectorAll('button,[role=tab]')].find(b=>/^Requests/.test(b.textContent)).click()`);
  await until(`[...document.querySelectorAll('[data-question]')].some(e=>e.textContent.includes(${JSON.stringify(Q)}))`);
  await js(`(()=>{const row=[...document.querySelectorAll('[data-question]')].find(e=>e.textContent.includes(${JSON.stringify(Q)}));row.click()})()`);
  await until(`!!(${option("B")})`);
  await js(`(${option("B")}).scrollIntoView({block:"center"})`);
  await sleep(700);
};
const pick = async () => { await load(); const b = await rect(option("B")); await tapAt(b.x, b.y); await until(`!!${card}`); await sleep(700); };
const results = [];
const times = [];
const check = (name, ok, note = "") => { console.error(name, ok, note); results.push(`${ok ? "PASS" : "FAIL"} ${name}${note ? " — " + note : ""}`); };
try {
  await cdp("Page.enable");
  // The new box: the card and Send fully visible soon after the tap, far down a long list, CPU 4x slower.
  for (const height of [664, 720, 664, 720, 664, 720, 664, 720, 664, 720]) {
    metrics = { width: 360, height, deviceScaleFactor: 2, mobile: true }; await cdp("Emulation.setDeviceMetricsOverride", metrics);
    await cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
    for (const where of [1420, 2100, 2700]) {
      sent.length = 0;
      await load();
      // Close the card, move it far down by opening a copy there, as the list is scrolled.
      await js(`document.querySelector('[title="Close the card"],[aria-label="Close the card"]').click()`);
      await sleep(300);
      await js(`${AREA}.scrollTop = ${where}`); await sleep(300);
      await js(`(()=>{const row=[...document.querySelectorAll('[data-question][role=button]')].find(e=>e.textContent.includes('Filler question')&&e.getBoundingClientRect().top>120);row.click()})()`);
      await until(`!!(${option("B")})`);
      await js(`(${option("B")}).scrollIntoView({block:"end"})`); await sleep(700);
      const scrolled = await js(`Math.round(${AREA}.scrollTop)`);
      const windowScroll = await js(`scrollY`);
      await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
      await js(`(()=>{window.__seen=null;addEventListener('touchend',()=>{const t=performance.now();const look=()=>{const c=document.querySelector('[data-waiting]');const s=c&&c.querySelector('button');if(s){const k=c.getBoundingClientRect(),b=s.getBoundingClientRect();if(k.top>=0&&k.bottom<=innerHeight&&c.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))&&c.contains(document.elementFromPoint(k.x+k.width/2,k.top+4))){window.__seen={ms:Math.round(performance.now()-t),card:[Math.round(k.top),Math.round(k.bottom)],send:[Math.round(b.top),Math.round(b.bottom)],scroll:Math.round(document.querySelector('.board-page').scrollTop)};return}}if(performance.now()-t<8000)requestAnimationFrame(look)};requestAnimationFrame(look)},{once:true,capture:true})})()`);
      const b = await rect(option("B")); await tapAt(b.x, b.y);
      const seen = await until(`window.__seen`, 12000).catch(() => null);
      await cdp("Emulation.setCPUThrottlingRate", { rate: 1 });
      writeFileSync(join(out, `scrolled-360x${height}-${where}.png`), Buffer.from((await cdp("Page.captureScreenshot", { format: "png" })).data, "base64"));
      times.push(seen?.ms ?? Infinity);
      check(`360x${height} scroll ${scrolled} (asked ${where}), CPU 4x: card and Send visible after the tap`, seen !== null && seen.ms <= 700 && windowScroll === 0 && scrolled >= 1200 && scrolled <= 2600 && seen.scroll >= 1200 && seen.scroll <= 2600, JSON.stringify(seen));
    }
  }
  for (const height of [720, 664]) {
    metrics = { width: 360, height, deviceScaleFactor: 2, mobile: true }; await cdp("Emulation.setDeviceMetricsOverride", metrics);
    await cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
    const at = `360x${height}`;
    sent.length = 0;
    await pick();
    const s = await rect(button("Send")), c = await rect(button("Change")), k = await rect(card);
    check(`${at} places`, s.h >= 72 && c.h >= 56 && c.top - s.bottom >= 24 && k.top >= 0 && k.bottom <= height, `card ${k.top}..${k.bottom}; Send ${s.top}..${s.bottom} (h ${s.h}, w ${s.w}); gap ${c.top - s.bottom}; Change ${c.top}..${c.bottom} (h ${c.h})`);
    writeFileSync(join(out, `confirm-360x${height}.png`), Buffer.from((await cdp("Page.captureScreenshot", { format: "png" })).data, "base64"));
    await sleep(8000);
    await js(`Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));dispatchEvent(new PageTransitionEvent('pagehide'))`);
    await sleep(500);
    check(`${at} 8 s and hidden: nothing sent, still waiting`, sent.length === 0 && (await js(`!!${card}`)));
    await js(`delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'))`);
    await sleep(500);
    check(`${at} shown again`, sent.length === 0 && (await js(`!!${card}`)));
    await cdp("Page.reload"); await sleep(3000);
    check(`${at} reload: nothing sent`, sent.length === 0);
    // Double tap on an answer.
    for (const gap of [0, 100, 200, 250]) {
      await load(); const b = await rect(option("B"));
      await tapAt(b.x, b.y); await sleep(gap); await tapAt(b.x, b.y); await sleep(800);
      // and aimed at where Send then is
      await load(); const b2 = await rect(option("B"));
      await tapAt(b2.x, b2.y); await sleep(gap); const s2 = await rect(button("Send")); await tapAt(s2.x, s2.y); await sleep(500);
      check(`${at} double tap ${gap} ms (same place; then on Send): nothing sent`, sent.length === 0);
    }
    // A second touch on Send, timed in the page, also with the CPU 4x slower: one that began under 400 ms after the card
    // appeared sends nothing. `after`: aimed that long after the card; `pause`: a double tap with that pause.
    for (const c of [{ after: 340 }, { after: 390 }, { pause: 250, rate: 4 }, { after: 340, rate: 4 }, { after: 390, rate: 4 }]) {
      const rate = c.rate ?? 1;
      let early = 0, wrong = 0; const seenAt = [];
      for (let n = 0; n < 12 && early < 3; n++) {
        sent.length = 0;
        await load(); const b = await rect(option("B"));
        await js(`window.__t={};new MutationObserver(()=>{if(!__t.card&&document.querySelector('[data-waiting]'))__t.card=performance.now()}).observe(document.body,{subtree:true,childList:true});addEventListener('touchstart',e=>{if(__t.card)__t.down=e.timeStamp},true);addEventListener('click',e=>{if(__t.down)__t.click=performance.now()},true)`);
        await cdp("Emulation.setCPUThrottlingRate", { rate });
        await tapAt(b.x, b.y);
        if (c.pause !== undefined) await sleep(c.pause);
        const s2 = await rect(button("Send"));
        if (c.after !== undefined) await js(`new Promise(r=>{const wait=()=>performance.now()-__t.card>=${c.after - (rate > 1 ? 30 : 12)}?r():setTimeout(wait,1);wait()})`);
        await tapAt(s2.x, s2.y); await sleep(600);
        await cdp("Emulation.setCPUThrottlingRate", { rate: 1 });
        const t = await js(`({down:Math.round(__t.down-__t.card),click:Math.round(__t.click-__t.card)})`);
        seenAt.push(`down ${t.down} click ${t.click} sent ${sent.length}`);
        if (t.down < 390) { early++; if (sent.length) wrong++; }
      }
      const what = c.pause !== undefined ? `double tap ${c.pause} ms` : `second touch on Send about ${c.after} ms after the card`;
      check(`${at} ${what}, CPU ${rate}x: nothing sent by a touch begun under 400 ms`, early > 0 && wrong === 0, seenAt.join("; "));
    }
    // Low taps.
    sent.length = 0;
    await pick(); let s3 = await rect(button("Send"));
    await tapAt(s3.x, s3.y + 56); await sleep(500);
    check(`${at} 56 px below Send's middle`, sent.every((x) => x.text === "B"), `sent ${JSON.stringify(sent.map((x) => x.text ?? x.close))}, card still there ${await js(`!!${card}`)}, note ${await js(`document.querySelector("[data-taken-back]")?.textContent ?? "none"`)}`);
    sent.length = 0;
    await pick(); const c3 = await rect(button("Change"));
    const ys = []; for (let y = c3.top + 1; y < c3.bottom + 56; y += 6) ys.push(y); ys.push(c3.bottom - 1 + 56);
    let bad = 0, inView = 0;
    for (const y of ys) {
      if (y >= height) continue;
      inView++;
      await pick(); const c4 = await rect(button("Change"));
      await tapAt(c4.x, y - c3.top + c4.top); await sleep(400);
      if (sent.length) bad++;
    }
    check(`${at} 0..56 px below any point of Change (${inView} taps): nothing sent`, bad === 0 && sent.length === 0);
    // Change, then Send once.
    await pick(); const c5 = await rect(button("Change")); await tapAt(c5.x, c5.y); await sleep(500);
    check(`${at} Change`, sent.length === 0 && !(await js(`!!${card}`)) && (await js(`document.querySelector('[data-taken-back]')?.textContent`)) === "Nothing was sent." && (await js(`!!(${option("B")})`)));
    await pick(); const s6 = await rect(button("Send"));
    await tapAt(s6.x, s6.y); await tapAt(s6.x, s6.y); await sleep(800);
    check(`${at} Send, tapped twice: sent exactly once`, sent.length === 1 && sent[0].text === "B", JSON.stringify(sent.map((x) => ({ text: x.text, button: x.tap?.button }))));
  }
  // Another view and back, and the phone turned: the other view isn't drawn (0218), so the card is drawn anew.
  const tabButton = (name) => `[...document.querySelectorAll('button,[role=tab]')].find(b=>b.textContent.startsWith(${JSON.stringify(name)}))`;
  const press = async (sel) => { await js(`(${sel}).scrollIntoView({block:"nearest"})`); await sleep(150); const r = await rect(sel); await tapAt(r.x, r.y); await sleep(500); };
  const size = async (width, height) => { metrics = { width, height, deviceScaleFactor: 2, mobile: true }; await cdp("Emulation.setDeviceMetricsOverride", metrics); await sleep(1200); };
  const seeCard = () => js(`(()=>{const c=document.querySelector('[data-waiting]');if(!c)return "not in the page";const k=c.getBoundingClientRect();if(!k.width)return "in the page, not shown";return (k.top>=0&&k.bottom<=innerHeight?"fully visible":k.bottom>0&&k.top<innerHeight?"partly visible":"off screen")+" at "+Math.round(k.top)+".."+Math.round(k.bottom)+" of "+innerHeight})()`);
  const sendOnce = async () => { await js(`(${button("Send")}).scrollIntoView({block:"center"})`); await sleep(700); const r = await rect(button("Send")); await tapAt(r.x, r.y); await sleep(800); return sent.length === 1 && sent[0].text === "B" && sent[0].handle === "calm-otter-d026"; };
  for (const height of [720, 664]) {
    await size(360, height);
    const at = `360x${height}`;
    sent.length = 0;
    await pick();
    await press(tabButton("Board"));
    const away = await seeCard(), awaySent = sent.length;
    await press(tabButton("Requests"));
    const back = await seeCard(), backSent = sent.length;
    check(`${at} to the Board and back: nothing sent, the card is back, Send sends once`, awaySent === 0 && backSent === 0 && back !== "not in the page" && (await sendOnce()), `on the Board: ${away}; back: ${back}`);
    for (const [w, h] of [[664, 360], [844, 390]]) {
      for (const view of ["Requests", "Board"]) {
        sent.length = 0;
        await size(360, height);
        await pick();
        if (view === "Board") await press(tabButton("Board"));
        await size(w, h);
        const turned = await seeCard(), turnedSent = sent.length;
        await size(360, height);
        if (view === "Board") await press(tabButton("Requests"));
        const upright = await seeCard(), uprightSent = sent.length;
        check(`${at} turned to ${w}x${h} from ${view} and back: nothing sent, the card is back, Send sends once`, turnedSent === 0 && uprightSent === 0 && upright !== "not in the page" && (await sendOnce()), `turned: ${turned}; upright: ${upright}`);
      }
    }
    // The card drawn anew when the view comes back: a second touch soon after sends nothing.
    for (const rate of [1, 4]) {
      for (const after of [200, 340]) {
        let early = 0, wrong = 0; const seenAt = [];
        for (let n = 0; n < 8 && early < 3; n++) {
          sent.length = 0;
          await pick();
          await press(tabButton("Board"));
          await js(`window.__t={};new MutationObserver(()=>{if(!__t.card&&document.querySelector('[data-waiting]'))__t.card=performance.now()}).observe(document.body,{subtree:true,childList:true});addEventListener('touchstart',e=>{if(__t.card)__t.down=e.timeStamp},true)`);
          await cdp("Emulation.setCPUThrottlingRate", { rate });
          const r = await rect(tabButton("Requests")); await tapAt(r.x, r.y);
          await until(`!!__t.card`);
          const s9 = await rect(button("Send"));
          await js(`new Promise(r=>{const wait=()=>performance.now()-__t.card>=${after - (rate > 1 ? 30 : 12)}?r():setTimeout(wait,1);wait()})`);
          const onIt = await js(`!!document.elementFromPoint(${s9.x},${s9.y})?.closest('[data-waiting] button')`);
          await tapAt(s9.x, s9.y); await sleep(600);
          await cdp("Emulation.setCPUThrottlingRate", { rate: 1 });
          const down = await js(`Math.round(__t.down-__t.card)`);
          seenAt.push(`down ${down}${onIt ? "" : " (not on Send)"} sent ${sent.length}`);
          if (down < 390 && onIt) { early++; if (sent.length) wrong++; }
        }
        check(`${at} card drawn again on Requests, touch on Send about ${after} ms after, CPU ${rate}x: nothing sent`, early > 0 && wrong === 0, seenAt.join("; "));
      }
    }
  }
  // Wide screen: one click sends.
  await cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
  sent.length = 0;
  await js(`localStorage.removeItem('braid-sends')`);
  await cdp("Page.navigate", { url: "about:blank" });
  await cdp("Page.navigate", { url: `${server.url}#token=${server.token}` });
  await until(`[...document.querySelectorAll('[data-question]')].some(e=>e.textContent.includes(${JSON.stringify(Q)}))`);
  await js(`(()=>{const row=[...document.querySelectorAll('[data-question]')].find(e=>e.textContent.includes(${JSON.stringify(Q)}));row.click()})()`);
  await until(`!!(${option("B")})`); await js(`(${option("B")}).click()`); await sleep(800);
  check("1400x900 one click sends", sent.length === 1 && sent[0].text === "B" && !(await js(`!!${card}`)));
} catch (e) {
  results.push("BODY " + (await js(`location.href + " | " + document.body.innerText.slice(0, 600)`).catch(String)));
  results.push("ERROR " + e.stack);
} finally {
  const sorted = [...times].sort((a, b) => a - b);
  results.push(`TIMES ${sorted.length} taps: ${sorted[0]} to ${sorted.at(-1)} ms, median ${(sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2} ms; all: ${sorted.join(" ")}`);
  console.log(results.join("\n"));
  chrome.kill();
  await server.close();
  process.exit(0);
}
