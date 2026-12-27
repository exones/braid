// The trial's checks without a phone: the standard's example, a fake `whois`, a fake push service, a clock of its own,
// and the service worker in a local Chrome that gets the pushes the server encrypted. Nothing leaves this computer.
// From the repository root, after `npm run build`: node --test <this file>
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { whoisGate } from "../../../../dist/board/tailnet.js";
import { encrypt, knownService, newKey, vapid } from "./push.mjs";
import { createTrial, table } from "./server.mjs";
import { chrome, sleep } from "./shoot.mjs";

const bin = (s) => Buffer.from(s, "base64url");
const OWNER = "owner@example.com";
const MIN = 60_000;

/** The phone's side of the encryption, written apart from push.mjs. */
function decrypt(body, ecdh, auth) {
  const as = body.subarray(21, 21 + body[20]);
  const ikm = hkdfSync("sha256", ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), as]), 32);
  const part = (info, n) => Buffer.from(hkdfSync("sha256", ikm, body.subarray(0, 16), `Content-Encoding: ${info}\0`, n));
  const d = createDecipheriv("aes-128-gcm", part("aes128gcm", 16), part("nonce", 12));
  d.setAuthTag(body.subarray(-16));
  const plain = Buffer.concat([d.update(body.subarray(21 + body[20], -16)), d.final()]);
  let end = plain.length - 1;
  while (plain[end] === 0) end--;
  assert.equal(plain[end], 2);
  return plain.subarray(0, end).toString();
}

function phone() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return { sub: { endpoint: "https://fcm.googleapis.com/fcm/send/made-up", keys: { p256dh: ecdh.getPublicKey("base64url"), auth: auth.toString("base64url") } }, open: (body) => JSON.parse(decrypt(body, ecdh, auth)) };
}

/** A trial over plain http on this computer, with a fake whois, a fake push service and a clock the test moves. */
async function setup(t, { login = OWNER, status = 201 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "braid-trial-"));
  const p = phone();
  const sent = [];
  const ntfy = [];
  const time = { now: null };
  const answer = { status };
  const server = createServer((req, res) => trial.handle(req, res));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const trial = createTrial({
    dir, origin, hosts: [`127.0.0.1:${port}`], contact: "https://example.com",
    gate: whoisGate(OWNER, async () => ({ status: 0, stderr: "", stdout: JSON.stringify({ Node: {}, UserProfile: { LoginName: login } }) })),
    now: () => time.now ?? Date.now(),
    fetcher: async (url, init) => {
      if (url === "https://ntfy.sh") return ntfy.push(JSON.parse(init.body)), { status: 200 };
      sent.push({ url, headers: init.headers, size: init.body.length, payload: p.open(init.body) });
      return { status: answer.status };
    },
  });
  t.after(() => { server.closeAllConnections(); server.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });
  const call = (path, { method = "GET", headers = {}, body } = {}) => new Promise((ok, no) => {
    const r = request({ port, host: "127.0.0.1", path, method, headers }, (res) => { let text = ""; res.on("data", (d) => (text += d)).on("end", () => ok({ status: res.statusCode, text })); });
    r.on("error", no).end(body);
  });
  const post = async (name, body, from = origin) => { const r = await call(`/api/${name}`, { method: "POST", headers: { origin: from }, body: JSON.stringify(body) }); return { status: r.status, ...JSON.parse(r.text) }; };
  return { trial, server, origin, call, post, phone: p, sent, ntfy, time, answer };
}

test("the encryption gives the example of RFC 8291, section 5, byte for byte", () => {
  const keys = { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" };
  const fixed = { key: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", salt: "DGv6ra1nlYgDCS1FRnbzlw" };
  const want = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";
  assert.equal(encrypt("When I grow up, I want to be a watermelon", keys, 0, fixed).toString("base64url"), want);
  assert.notEqual(encrypt("When I grow up, I want to be a watermelom", keys, 0, fixed).toString("base64url"), want);
});

test("the signature is valid, for the push service only, and for at most 24 hours", () => {
  const key = newKey();
  const [, token, k] = /^vapid t=(\S+), k=(\S+)$/.exec(vapid("https://fcm.googleapis.com/fcm/send/x", key, "https://example.com"));
  const [head, claims, signature] = token.split(".");
  const jwk = { kty: "EC", crv: "P-256", x: bin(k).subarray(1, 33).toString("base64url"), y: bin(k).subarray(33).toString("base64url") };
  const good = (text) => verify("sha256", Buffer.from(text), { key: createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" }, bin(signature));
  assert.ok(good(`${head}.${claims}`));
  assert.ok(!good(`${head}.${claims}x`));
  const said = JSON.parse(bin(claims));
  assert.equal(said.aud, "https://fcm.googleapis.com");
  assert.ok(said.exp - Date.now() / 1000 < 24 * 3600);
});

test("only known push services are sent to", () => {
  for (const good of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x"]) assert.ok(knownService(good), good);
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.example.com/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "https://127.0.0.1/x", "https://evilpush.apple.com/x", "no address"]) assert.ok(!knownService(bad), bad);
});

test("nobody but the owner gets in, and only from the page itself", async (t) => {
  const mine = await setup(t);
  for (const path of ["/", "/sw.js", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-mask.png", "/api/state"]) assert.equal((await mine.call(path)).status, 200, path);
  assert.equal((await mine.call("/", { headers: { host: "example.com" } })).status, 403);
  assert.equal((await mine.post("push", { kind: "two" }, "https://example.com")).status, 403);
  assert.equal((await mine.call("/api/push", { method: "POST", body: "{}" })).status, 403);
  assert.equal((await mine.call("/../run/server.mjs")).status, 404);
  assert.equal((await mine.post("constructor", {})).status, 404);
  assert.equal((await mine.post("subscribe", { subscription: { endpoint: "https://127.0.0.1/", keys: { p256dh: "x", auth: "x" } } })).status, 400);
  const other = await setup(t, { login: "somebody@example.com" });
  for (const path of ["/", "/api/state", "/sw.js"]) assert.equal((await other.call(path)).status, 403, path);
  assert.equal((await other.post("push", { kind: "two" })).status, 403);
});

test("a stretch sends its pushes at its minutes, both ways with the same text, and skips one the computer slept through", async (t) => {
  const s = await setup(t);
  s.time.now = 1_800_000_000_000;
  const begin = s.time.now;
  await s.post("subscribe", { subscription: s.phone.sub });
  assert.equal((await s.post("stretch", { set: "as it is" })).status, 200);
  assert.equal((await s.post("stretch", { set: "night" })).status, 400);
  const at = async (minutes, seconds = 0) => { s.time.now = begin + minutes * MIN + seconds * 1000; await s.trial.tick(); };
  await at(19);
  assert.equal(s.sent.length, 0);
  await at(20);
  await at(20, 1);
  await at(45);
  await at(75);
  await at(95);
  await at(120);
  assert.equal(s.sent.length, 4);
  assert.deepEqual(s.ntfy.map((m) => [m.title, m.message, m.priority]), s.sent.map((m) => [m.payload.title, m.payload.body, 4]));
  assert.ok(s.sent.every((m) => m.headers.Urgency === "high" && m.payload.silent && m.payload.url === `/#/q/test-${m.payload.n}`));
  assert.equal(new Set(s.sent.map((m) => m.size)).size, 1, "every push has the same size");
  const log = s.trial.store.read();
  assert.deepEqual(log.filter((e) => e.what === "skipped").map((e) => e.n), [3]);
  assert.deepEqual(log.filter((e) => e.what === "sent").map((e) => e.still), [20, 45, 95, 120]);
  // A phone the push service no longer knows is forgotten.
  s.answer.status = 410;
  await s.post("push", { kind: "four" });
  s.time.now += 16_000;
  await s.trial.tick();
  assert.equal(JSON.parse((await s.call("/api/state")).text).phone, false);
});

test("the table corrects the phone's clock, and calls a push lost only after ten minutes of use", () => {
  const T = 1_800_000_000_000;
  const phoneAt = (ms) => T + ms + 90_000; // The phone's clock is 90 seconds ahead.
  const sent = (n, ms, set) => ({ what: "sent", n, at: T + ms, set, still: 1, status: 201 });
  const log = [
    { from: "phone", what: "clock", at: phoneAt(-1000), offset: 90_000, rtt: 20 },
    sent(1, 0, "as it is"), { from: "phone", what: "shown", n: 1, at: phoneAt(2500) },
    sent(2, 10 * MIN, "flight mode"), { from: "phone", what: "shown", n: 2, at: phoneAt(13 * MIN) },
    sent(3, 20 * MIN, "as it is"),
    { from: "phone", what: "clock", at: phoneAt(30 * MIN), offset: 90_000, rtt: 20 },
  ];
  const after = (n, now) => table(log, T + now).split("\n").find((l) => l.startsWith(`| ${n} |`)).split("|")[7].trim();
  assert.equal(after(1, 60 * MIN), "2.5 s");
  assert.equal(after(2, 60 * MIN), "180.0 s", "the known bad case is late");
  assert.equal(after(3, 35 * MIN), "not yet");
  assert.equal(after(3, 41 * MIN), "lost");
});

test("nothing of the phone but the named numbers and short words is written down", async (t) => {
  const s = await setup(t);
  await s.post("events", { events: [{ what: "shown", n: 1, at: 5, secret: "x", page: "https://name@host.example/?a=b" }, "nonsense", null].filter((e) => e !== null) });
  assert.deepEqual(s.trial.store.read()[0], { from: "phone", what: "shown", n: 1, at: 5 });
});

const path = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
test("the service worker shows, opens, answers, takes back and clears", { skip: !existsSync(path) && "no Chrome here" }, async (t) => {
  const s = await setup(t);
  await s.post("subscribe", { subscription: s.phone.sub });
  const dir = mkdtempSync(join(tmpdir(), "braid-chrome-"));
  const b = await chrome(dir, 9378);
  try {
    await b.send("Browser.grantPermissions", { origin: s.origin, permissions: ["notifications"] });
    const page = await b.page();
    await page.on("ServiceWorker.enable");
    await page.on("Page.navigate", { url: `${s.origin}/#/now` });
    const until = async (what, look) => { for (let i = 0; i < 80; i++) { const v = await look(); if (v) return v; await sleep(200); } assert.fail(`never: ${what}`); };
    const registrationId = await until("a registration", () => b.heard.filter((e) => e.method === "ServiceWorker.workerRegistrationUpdated").flatMap((e) => e.params.registrations).find((r) => r.scopeURL.startsWith(s.origin))?.registrationId);
    await until("the page is under the worker", () => page.run("navigator.serviceWorker.controller !== null"));
    const worker = await b.attach((await until("the worker", async () => (await b.send("Target.getTargets")).targetInfos.find((x) => x.type === "service_worker" && x.url.startsWith(s.origin)))).targetId);
    const log = () => s.trial.store.read();
    // Chrome drops a notification from its list when it is asked for the list while still putting it up. So the test
    // follows what was shown through a wrapper, and asks for the list only once the notification has settled.
    await worker.run("self.titles = []; const real = self.registration.showNotification.bind(self.registration); self.registration.showNotification = (t, o) => real(t, o).then(() => void titles.push(t))");
    const last = (title) => until(title, () => worker.run(`titles.at(-1) === ${JSON.stringify(title)}`)).then(() => sleep(700));
    const shown = () => worker.run("self.registration.getNotifications().then((l) => l.map((n) => [n.title, n.actions.map((a) => a.action).join()]))");
    const tap = (action = "") => worker.run(`self.registration.getNotifications().then(([n]) => { self.dispatchEvent(new NotificationEvent("notificationclick", { notification: n, action: ${JSON.stringify(action)} })); })`);
    const close = () => worker.run("self.registration.getNotifications().then((l) => l.forEach((n) => n.close()))");
    /** Sends a test through the server and gives the browser what came out of the encryption. */
    const push = async (kind) => {
      const from = s.sent.length;
      const { n } = await s.post("push", { kind });
      s.time.now = Date.now() + 60_000;
      await s.trial.tick();
      s.time.now = null;
      return { n, deliver: async () => { for (const m of s.sent.slice(from)) await page.on("ServiceWorker.deliverPushMessage", { origin: s.origin, registrationId, data: JSON.stringify(m.payload) }); } };
    };
    await until("the clocks were compared", () => log().some((e) => e.what === "clock"));

    const one = await push("two");
    await one.deliver();
    await until("shown is noted", () => log().some((e) => e.what === "shown" && e.n === one.n));
    await last(`Test ${one.n}: keep the old price?`);
    assert.deepEqual(await shown(), [[`Test ${one.n}: keep the old price?`, "A,B"]]);
    await tap();
    await until("the exact question is open", async () => (await page.run("location.hash")) === `#/q/test-${one.n}` && page.run(`document.body.textContent.includes("Test ${one.n}: should")`));
    await until("opened is noted", () => log().some((e) => e.what === "opened" && e.n === one.n));

    const two = await push("two");
    await two.deliver();
    await last(`Test ${two.n}: keep the old price?`);
    await tap("B");
    await last("Sending: B · Today's");
    assert.ok(!log().some((e) => e.what === "answer"), "nothing is sent while it waits");
    await until("the answer", () => log().some((e) => e.what === "answer" && e.n === two.n && e.button === "B"));
    await last("Answered: B · Today's");
    await close();

    const three = await push("two");
    await three.deliver();
    await last(`Test ${three.n}: keep the old price?`);
    await tap("A");
    await last("Sending: A · Keep the old");
    await tap("back");
    await last("Taken back: nothing was sent");
    await sleep(6000);
    assert.ok(!log().some((e) => e.what === "answer" && e.n === three.n), "a taken-back answer is never sent");
    await close();

    const away = await push("away");
    await away.deliver();
    await until("cleared", () => log().some((e) => e.what === "cleared"));
    assert.deepEqual(await shown(), []);

    const off = await push("two");
    s.server.closeAllConnections();
    await new Promise((r) => s.server.close(r));
    await off.deliver();
    await last(`Test ${off.n}: keep the old price?`);
    await tap("A");
    await last("Not sent: tap to open");
    await page.on("Page.reload");
    await until("the no-connection page", () => page.run("document.body.textContent.includes(\"Can't reach your computer\")").catch(() => false));
    const kept = await worker.run(`inStore("readonly", (s) => s.getAll()).then((l) => l.map((e) => e.what + e.n))`);
    assert.ok(kept.includes(`shown${off.n}`), "what couldn't be sent is kept on the phone");
  } finally {
    await b.close();
    await sleep(500);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
