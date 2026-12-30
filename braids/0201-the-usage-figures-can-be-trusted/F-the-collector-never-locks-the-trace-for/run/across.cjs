// Calls claimed by a message to one T3 thread that another T3 thread ran, on a copy of a trace and of T3's tables.
//
//   node across.cjs <trace copy> <t3 copy> <dist> <since> <until>
//
// Which T3 thread ran a call: the one T3 lists its provider session under. Whom a message was sent to: T3's own message row.
// The claiming is claimsOf's; its total is compared with claimsOf's own, so the count is of what the page reads. Also counted:
// calls whose newest covering message was sent to their own thread and that no message claims.
const { DatabaseSync } = require("node:sqlite");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
const [, , trace, t3, dist, since, until] = process.argv;
(async () => {
  const load = (m) => import(pathToFileURL(resolve(dist, m)).href);
  const { threadsOf, claimsOf, receiverSessions, END_SLACK_MS } = await load("trace/claims.js");
  const { idOfThread } = await load("trace/tie.js");
  const { idOf } = await load("trace/events.js");
  const db = new DatabaseSync(trace, { readOnly: true });
  const x = new DatabaseSync(t3, { readOnly: true });
  const app = new Set(x.prepare("SELECT thread_id AS t FROM orchestration_v2_projection_threads").all().map((r) => idOfThread(r.t)));
  const native = new Map(x.prepare("SELECT thread_id AS id, json_extract(payload_json, '$.nativeThreadRef.nativeId') AS n FROM orchestration_v2_projection_provider_threads").all().filter((r) => typeof r.n === "string" && r.id).map((r) => [r.n.toLowerCase(), idOfThread(r.id)]));
  const sentTo = new Map(x.prepare("SELECT message_id AS m, thread_id AS t FROM orchestration_v2_projection_messages").all().map((r) => [idOf(`t3msg:${r.m}`), idOfThread(r.t)]));
  const rowSessions = new Map(db.prepare("SELECT thread, sessions FROM threads").all().map((r) => [r.thread, (r.sessions ?? "").split(",").filter(Boolean)]));
  const receiver = (m) => {
    if (sentTo.has(m.id)) return sentTo.get(m.id);
    const own = idOfThread(m.r ?? "");
    if (app.has(own)) return own;
    const ran = new Set((rowSessions.get(m.r) ?? []).map((v) => native.get(v.toLowerCase())).filter(Boolean));
    return ran.size === 1 ? [...ran][0] : undefined;
  };
  // The build under test says which calls a message may claim: the base build allows any, this one the receiver's sessions.
  const listed = receiverSessions(db);
  const restricts = require("node:fs").readFileSync(resolve(dist, "trace/claims.js"), "utf8").includes("const covers");
  const may = (m, c) => !restricts || !listed[m.r]?.length || c.session === null || listed[m.r].some((v) => v.toLowerCase() === c.session.toLowerCase());
  const th = threadsOf(db);
  const q = { since: new Date(since), until: new Date(until) };
  const messages = db.prepare("SELECT id, at, run_end, receiver_thread AS r FROM messages WHERE run_end IS NOT NULL AND woken_calls IS NOT NULL AND run_end >= ? ORDER BY at, id").all(q.since.getTime() - END_SLACK_MS);
  const spans = new Map();
  let last = q.until.getTime();
  for (const m of messages) {
    const key = th.keyOf(m.r);
    if (key === null) continue;
    (spans.get(key) ?? spans.set(key, []).get(key)).push(m);
    last = Math.max(last, m.run_end + END_SLACK_MS + 1);
  }
  const out = { claimed: 0, claimedByClaimsOf: 0, acrossT3Threads: 0, ownCallsNotClaimed: 0, threadUnknown: 0 };
  for (const c of db.prepare("SELECT at, thread, session FROM calls WHERE at >= ? AND at < ? ORDER BY at").all(q.since.getTime(), last)) {
    const list = spans.get(th.keyOf(c.thread, c.session) ?? "");
    if (list === undefined) continue;
    const covering = [];
    for (let i = list.length - 1; i >= 0; i--) if (list[i].at <= c.at && list[i].run_end + END_SLACK_MS >= c.at) covering.push(list[i]);
    const claim = covering.find((m) => may(m, c));
    const mine = c.session === null ? undefined : native.get(c.session.toLowerCase());
    if (claim === undefined) {
      if (covering.length > 0 && mine !== undefined && receiver(covering[0]) === mine) out.ownCallsNotClaimed += 1;
      continue;
    }
    out.claimed += 1;
    const theirs = receiver(claim);
    if (mine === undefined || theirs === undefined) out.threadUnknown += 1;
    else if (mine !== theirs) out.acrossT3Threads += 1;
  }
  out.claimedByClaimsOf = [...claimsOf(db, q, th).byMessage.values()].reduce((a, v) => a + v.calls, 0);
  console.log(JSON.stringify(out));
})();
