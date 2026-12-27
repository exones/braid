// The trial of 0209/A: the mockups over https on this computer's Tailscale address, with real test pushes. Made-up data only.
// From the repository root, after `npm ci` and `npm run build`:
//   node <this file> serve   the server, until Ctrl+C
//   node <this file> table   the numbers, as Markdown
//   node <this file> clean   removes its keys, the phone's subscription and its log
// What it stores is outside the repository, in ~/.braid/artifacts/agento/0209/trial. The certificate stays in memory.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { knownService, newKey, sendPush } from "./push.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../../../..");
const pages = join(here, "../mockups");
export const PORT = 8447;
const MIN = 60_000;
/** Pushes of a stretch: minutes after its start. Older Androids reach deep sleep about 65 minutes after the screen went off. */
export const STRETCHES = { "as it is": [20, 45, 70, 95, 120], unrestricted: [20, 45, 70, 95, 120], night: [90, 150, 210, 270, 330, 390], "flight mode": [1] };
/** The "once each" pushes: what the phone gets, 15 seconds after the tap, so the phone can be locked first. */
const KINDS = ["two", "four", "merge", "several", "elsewhere", "away", "thread"];
const FILES = { "/": ["index.html", "text/html; charset=utf-8"], "/sw.js": ["sw.js", "text/javascript"], "/icon-192.png": ["icon-192.png", "image/png"], "/icon-512.png": ["icon-512.png", "image/png"], "/icon-mask.png": ["icon-mask.png", "image/png"] };
const MANIFEST = {
  id: "/", name: "braid trial", short_name: "braid trial", start_url: "/", scope: "/", display: "standalone", background_color: "#f1f5f9", theme_color: "#f1f5f9",
  icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-mask.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
};

/** What the trial keeps between restarts: its key, the phone's subscription, the test topic, the running stretch, and the log. */
export function store(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "state.json");
  const log = join(dir, "log.jsonl");
  const state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { key: newKey(), topic: `braid-trial-${randomBytes(12).toString("hex")}`, sub: null, n: 0, plan: [] };
  const save = () => writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  save();
  return { state, save, note: (e) => appendFileSync(log, `${JSON.stringify(e)}\n`, { mode: 0o600 }), read: () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []) };
}

const two = (n) => ({ tag: `t${n}`, title: `Test ${n}: keep the old price?`, body: "0304 Saved carts\nA. Keep the price of that day\nB. Show today's price", url: `/#/q/test-${n}`, actions: [{ action: "A", title: "A · Keep the old" }, { action: "B", title: "B · Today's" }] });
/** The payloads one test sends. */
export function payloads(kind, n) {
  const open = [{ action: "open", title: "Open" }];
  if (kind === "two" || kind === "still") return [{ ...two(n), silent: kind === "still" }];
  if (kind === "four") return [{ tag: `t${n}`, title: `Test ${n}: which report comes first?`, body: "0312 Reports · 4 answers", url: "/#/q/q-four", actions: open }];
  if (kind === "merge") return [{ tag: `t${n}`, title: `Test ${n}: merge PR #212?`, body: "0298 Search remembers its last words\nChecks green, reviewed", url: "/#/q/q-merge", actions: open }];
  if (kind === "several") return [{ ...two(n), tag: `t${n}-1` }, { tag: `t${n}-2`, title: `Test ${n}: which report comes first?`, body: "0312 Reports · 4 answers", url: "/#/q/q-four", actions: open }, { tag: `t${n}-3`, title: `Test ${n}: merge PR #212?`, body: "0298 Search remembers its last words", url: "/#/q/q-merge", actions: open }];
  if (kind === "elsewhere") return [two(n), { tag: `t${n}`, title: "Answered on the computer", body: `Test ${n}: B. Show today's price`, url: `/#/q/q-closed`, silent: true, after: 20 }];
  if (kind === "away") return [two(n), { tag: `t${n}`, clear: true, after: 20 }];
  return [{ tag: `t${n}`, title: `Test ${n}: the PM writes`, body: "Try both buttons, one after the other.", url: "/#/", thread: "t3code://threads/made-up/made-up", actions: [{ action: "thread", title: "Thread, directly" }, { action: "thread-page", title: "Thread, by page" }] }];
}

/** The trial without its listener: `handle` answers requests, `tick` sends what is due. Tests give fakes for all of it. */
export function createTrial({ dir, hosts, origin, gate, contact, fetcher = fetch, now = Date.now }) {
  const s = store(dir);
  const { state } = s;
  const queue = [];
  const push = async (payload, meta) => {
    const n = payload.n;
    const at = now();
    if (state.sub === null) return s.note({ what: "sent", n, at, ...meta, status: null, error: "no phone" });
    // Both ways at the same moment, each with its own answer.
    const [own, ntfy] = await Promise.all([
      sendPush(state.sub, state.key, { ...payload, sent: at }, contact, fetcher),
      meta.set === undefined ? null : fetcher("https://ntfy.sh", { method: "POST", signal: AbortSignal.timeout(10_000), body: JSON.stringify({ topic: state.topic, title: payload.title, message: payload.body, priority: 4 }) }).then((r) => r.status, (e) => e.name),
    ]);
    s.note({ what: "sent", n, at, ...meta, ...own, ...(ntfy === null ? {} : { ntfy }) });
    if (own.status === 404 || own.status === 410) {
      state.sub = null;
      s.save();
    }
  };
  let ticking = false;
  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      const t = now();
      const due = [...state.plan.filter((p) => p.at <= t), ...queue.filter((q) => q.at <= t)];
      state.plan = state.plan.filter((p) => p.at > t);
      if (due.length > 0) s.save();
      for (const d of due) {
        queue.splice(0, queue.length, ...queue.filter((q) => q !== d));
        // The computer slept or the server was down: a late push would say nothing about the phone.
        if (d.set !== undefined && t - d.at > MIN) s.note({ what: "skipped", n: d.payload.n, at: t, due: d.at, set: d.set });
        else await push(d.payload, { kind: d.kind, due: d.at, ...(d.set === undefined ? {} : { set: d.set, still: d.still }) });
      }
    } finally {
      ticking = false;
    }
  };
  const api = {
    state: () => ({ key: state.key.publicKey, phone: state.sub !== null, topic: state.topic, now: now(), plan: state.plan.map((p) => ({ at: p.at, set: p.set })), log: s.read().slice(-60) }),
    clock: () => ({ now: now() }),
    subscribe: ({ subscription: sub }) => {
      if (!knownService(sub?.endpoint) || typeof sub.keys?.p256dh !== "string" || typeof sub.keys?.auth !== "string") return { refused: "not a known push service" };
      state.sub = { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
      s.save();
      return { ok: true };
    },
    // Only these fields are kept, each a number or a short word: nothing else of the phone is written down.
    events: ({ events }) => {
      for (const e of Array.isArray(events) ? events.slice(0, 500) : []) {
        const kept = Object.fromEntries(["what", "n", "at", "offset", "rtt", "page", "mode", "inner", "screen", "button", "result"].flatMap((k) => (typeof e[k] === "number" || (typeof e[k] === "string" && /^[\w .:/#'-]{1,60}$/.test(e[k])) ? [[k, e[k]]] : [])));
        s.note({ from: "phone", ...kept });
      }
      return { ok: true };
    },
    push: ({ kind }) => {
      if (!KINDS.includes(kind)) return { refused: "unknown test" };
      const n = ++state.n;
      s.save();
      // Several pushes of one test are 7, 7.1 and 7.2, so each has its own line.
      for (const [i, { after = 0, ...p }] of payloads(kind, n).entries()) queue.push({ at: now() + (15 + after) * 1000, kind, payload: { n: Number((n + i / 10).toFixed(1)), ...p } });
      return { ok: true, n };
    },
    stretch: ({ set }) => {
      if (!Object.hasOwn(STRETCHES, set)) return { refused: "unknown stretch" };
      if (state.plan.length > 0) return { refused: "a stretch is running" };
      const t = now();
      s.note({ what: "stretch", set, at: t });
      state.plan = STRETCHES[set].map((still) => ({ at: t + still * MIN, still, set, kind: "still", payload: { ...payloads("still", ++state.n)[0], n: state.n } }));
      s.save();
      return { ok: true };
    },
    stop: () => {
      s.note({ what: "stopped", at: now(), n: state.plan.length });
      state.plan = [];
      queue.length = 0;
      s.save();
      return { ok: true };
    },
    answer: ({ n, choice }) => {
      if (!["A", "B"].includes(choice)) return { refused: "unknown answer" };
      s.note({ what: "answer", n: Number(n), at: now(), button: choice });
      return { ok: true, said: choice };
    },
  };
  const handle = async (req, res) => {
    const reply = (status, body, type = "application/json") => {
      res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'self' 'unsafe-inline'; frame-ancestors 'none'" });
      res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    try {
      if (!hosts.includes(String(req.headers.host).toLowerCase()) || !(await gate(req.socket.remoteAddress ?? "", req.socket.remotePort ?? 0))) return reply(403, { refused: "not for you" });
      const path = new URL(req.url, origin).pathname;
      if (req.method === "GET") {
        if (path === "/manifest.webmanifest") return reply(200, MANIFEST, "application/manifest+json");
        if (Object.hasOwn(FILES, path)) return reply(200, readFileSync(join(pages, FILES[path][0])), FILES[path][1]);
        return path === "/api/state" ? reply(200, api.state()) : reply(404, { refused: "nothing here" });
      }
      const name = /^\/api\/(\w+)$/.exec(path)?.[1];
      if (req.method !== "POST" || name === undefined || !Object.hasOwn(api, name)) return reply(404, { refused: "nothing here" });
      if (req.headers.origin !== origin) return reply(403, { refused: "not from this page" });
      let text = "";
      for await (const part of req) if ((text += part).length > 100_000) return reply(413, { refused: "too long" });
      const out = api[name](JSON.parse(text || "{}"));
      return reply(out.refused === undefined ? 200 : 400, out);
    } catch {
      return reply(400, { refused: "unreadable" });
    }
  };
  return { handle, tick, store: s };
}

const clock = (at) => new Date(at).toTimeString().slice(0, 8);
/** The log as Markdown. A phone time is corrected by the difference of the two clocks measured nearest to it. */
export function table(log, now = Date.now()) {
  const clocks = log.filter((e) => e.what === "clock");
  const fix = (at) => at - (clocks.length === 0 ? 0 : clocks.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a)).offset);
  const first = (n, what) => log.find((e) => e.from === "phone" && e.n === n && e.what === what);
  const rows = log.filter((e) => e.what === "sent" || e.what === "skipped").map((e) => {
    if (e.what === "skipped") return `| ${e.n} | ${e.set} | - | ${clock(e.due)} not sent: the computer slept or the server was down | | | | | |`;
    const shown = first(e.n, "shown");
    const opened = first(e.n, "opened");
    // Lost only once the phone was in use for 10 minutes after the push: the page was opened then, and has reported since.
    const used = clocks.find((c) => fix(c.at) > e.at);
    const late = shown === undefined ? (used !== undefined && now - fix(used.at) > 10 * MIN ? "lost" : "not yet") : `${((fix(shown.at) - e.at) / 1000).toFixed(1)} s`;
    return `| ${e.n} | ${e.set ?? e.kind} | ${e.still ?? "-"} | ${clock(e.at)} | ${e.status ?? e.error} | ${shown === undefined ? "-" : clock(fix(shown.at))} | ${late} | ${opened === undefined ? "-" : clock(fix(opened.at))} | ${e.ntfy ?? "-"} |`;
  });
  const others = log.filter((e) => ["page", "button", "answer", "result", "cleared", "clock", "phone", "stretch", "stopped"].includes(e.what)).map((e) => `- ${clock(e.from === "phone" ? fix(e.at) : e.at)} ${Object.entries(e).filter(([k]) => !["at", "from"].includes(k)).map(([k, v]) => `${k}=${v}`).join(" ")}`);
  return ["| Push | Set | Minutes still | Sent | Push service | Shown | Shown after | Opened | ntfy |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |", ...rows, "", ...others].join("\n");
}

async function main(command) {
  const dir = join(homedir(), ".braid/artifacts/agento/0209/trial");
  if (command === "table") return console.log(table(store(dir).read()));
  if (command === "clean") return rmSync(dir, { recursive: true, force: true });
  if (command !== "serve") throw new Error("serve, table or clean");
  const t = await import(pathToFileURL(join(root, "dist/board/tailnet.js")).href);
  const net = await t.readTailnet();
  if (net.name === null) throw new Error("MagicDNS is off: no name for a certificate");
  const address = t.tailnetAddress("tailscale", net);
  // Both parts on standard output: no file is written.
  const pem = await new Promise((ok, no) => execFile("tailscale", ["cert", "--cert-file", "-", "--key-file", "-", net.name], { timeout: 120_000, windowsHide: true }, (e, out) => (e ? no(new Error("no certificate: tailscale cert failed")) : ok(out))));
  const origin = `https://${net.name}:${PORT}`;
  const contact = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).repository.url.replace(/^git\+|\.git$/g, "");
  const trial = createTrial({ dir, hosts: [`${net.name}:${PORT}`], origin, gate: t.whoisGate(net.owner), contact });
  const server = createServer({ cert: pem, key: pem }, trial.handle);
  server.on("error", (e) => {
    console.error(`the trial server stopped: ${e.code}`);
    process.exit(1);
  });
  server.listen(PORT, address, () => console.log(`process ${process.pid}, open on the phone: ${origin}`));
  setInterval(() => void trial.tick(), 1000);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv[2]);
