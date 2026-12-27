// The trial's service worker: shows the pushes, opens their question, answers from a notification, and notes what happened.
// Everything it notes is kept on the phone first and sent when the computer can be reached.
const BACK_MS = 5000;
const REPLY_MS = 8000;
const OFFLINE = `<!doctype html><meta name="viewport" content="width=device-width"><title>braid</title><style>body{font:17px/1.5 system-ui;margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;background:#f1f5f9;color:#0f172a;box-sizing:border-box}h1{font-size:24px;margin:16px 0 4px}p{color:#475569;margin:4px 0 24px}button{font:600 17px system-ui;min-height:56px;width:260px;border:0;border-radius:14px;background:#082a48;color:#fff}</style><div style="font-size:48px">🔌</div><h1>Can't reach your computer</h1><p>Is Tailscale on, on this phone and there?</p><button onclick="location.reload()">Try again</button>`;

const db = () => new Promise((ok, no) => {
  const r = indexedDB.open("trial", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("log", { autoIncrement: true });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const inStore = async (mode, act) => {
  const d = await db();
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction("log", mode);
      const r = act(t.objectStore("log"));
      t.oncomplete = () => ok(r?.result);
      t.onerror = () => no(t.error);
    });
  } finally {
    d.close();
  }
};
const note = (e) => inStore("readwrite", (s) => s.add({ at: Date.now(), ...e }));
const post = (path, body, ms) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
let sending = Promise.resolve();
/** Sends what was noted; what couldn't be sent stays for the next time. One at a time, so nothing goes out twice. */
const flush = () => (sending = sending.then(async () => {
  const keys = await inStore("readonly", (s) => s.getAllKeys());
  if (keys.length === 0) return;
  const events = await inStore("readonly", (s) => s.getAll(IDBKeyRange.upperBound(keys.at(-1))));
  const r = await post("/api/events", { events }, REPLY_MS);
  if (r.ok) await inStore("readwrite", (s) => s.delete(IDBKeyRange.upperBound(keys.at(-1))));
}).catch(() => undefined));

const show = (title, p, more = {}) => self.registration.showNotification(title, { body: p.body, tag: p.tag, icon: "/icon-192.png", renotify: false, data: p, ...more });

async function onPush(p) {
  await note({ what: "received", n: p.n });
  if (p.clear) {
    for (const n of await self.registration.getNotifications({ tag: p.tag })) n.close();
    await note({ what: "cleared", n: p.n });
  } else {
    await show(p.title, p, { actions: p.actions ?? [], silent: p.silent === true, renotify: p.silent !== true });
    await note({ what: "shown", n: p.n });
  }
}
/** One push after the other: after a sleep several arrive at once, and "take it away" must not overtake what it takes away. */
let turn = Promise.resolve();
const inTurn = (p) => (turn = turn.then(() => onPush(p)).catch(() => undefined));

/** Opens the address in the open window of the app, else in a new one. */
async function open(url) {
  const [w] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (w === undefined) return self.clients.openWindow(url);
  // Focus first: it uses up the tap's permission.
  await w.focus().catch(() => undefined);
  w.postMessage({ go: url });
}

const waits = new Map();
async function answer(p, choice) {
  const label = p.actions.find((a) => a.action === choice).title;
  let back;
  const taken = new Promise((ok) => (back = ok));
  waits.set(p.tag, back);
  await show(`Sending: ${label}`, { ...p, body: "In 5 seconds. Tap to take it back.", waiting: true }, { silent: true, actions: [{ action: "back", title: "Take back" }] });
  await note({ what: "button", n: p.n, button: choice });
  const stopped = await Promise.race([taken.then(() => true), new Promise((ok) => setTimeout(() => ok(false), BACK_MS))]);
  waits.delete(p.tag);
  if (stopped) return;
  let ok = false;
  try {
    ok = (await post("/api/answer", { n: p.n, choice }, REPLY_MS)).ok;
  } catch {
    ok = false;
  }
  if (ok) await show(`Answered: ${label}`, { ...p, body: p.title }, { silent: true });
  else await show("Not sent: tap to open", { ...p, body: `${p.title}\nYour computer didn't reply. ${label}` });
  await note({ what: "result", n: p.n, result: ok ? "answered" : "not sent" });
  await flush();
}

async function onClick(event) {
  const { notification: shown, action } = event;
  const p = shown.data;
  if (p.waiting) {
    // The button or anywhere else on it takes the answer back; a worker that was stopped meanwhile never sent it.
    waits.get(p.tag)?.();
    await note({ what: "button", n: p.n, button: "back" });
    shown.close();
    if (action === "back") await show("Taken back: nothing was sent", { ...p, waiting: false, body: p.title }, { silent: true, actions: p.actions });
    else await open(p.url);
    return flush();
  }
  if (action === "A" || action === "B") return answer(p, action);
  shown.close();
  if (action === "thread" || action === "thread-page") {
    let result = "opened";
    try {
      await self.clients.openWindow(action === "thread" ? p.thread : "/#/thread");
    } catch (e) {
      result = e.name;
    }
    await note({ what: "result", n: p.n, button: action, result });
  } else {
    await note({ what: "opened", n: p.n });
    await open(p.url);
  }
  await flush();
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => e.waitUntil(inTurn(e.data.json()).then(flush)));
self.addEventListener("notificationclick", (e) => e.waitUntil(onClick(e)));
self.addEventListener("message", (e) => e.waitUntil((e.data.note ? note(e.data.note) : Promise.resolve()).then(flush)));
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  // Without Tailscale a connection can hang for a minute: give up after 8 seconds.
  const late = new Promise((ok) => setTimeout(ok, REPLY_MS));
  e.respondWith(Promise.race([fetch(e.request).catch(() => undefined), late]).then((r) => r ?? new Response(OFFLINE, { headers: { "content-type": "text/html; charset=utf-8" } })));
});
