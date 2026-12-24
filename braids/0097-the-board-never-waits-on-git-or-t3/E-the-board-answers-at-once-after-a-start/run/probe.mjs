// The start probe and the timed actions of 0097/E: `node probe.mjs <port> <board.jsonl> <out.jsonl> <minutes> <data folder>`.
// From the moment the board listens: `/`, `/api/projects` and `/api/all` every 500 ms, each on its own, with how old the data is
// (`ageMs`) and how many projects are still on their first read; at fixed times the actions of `AT`, one row each. The same on both sides.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
const [port, board, out, minutes, data] = process.argv.slice(2);
const PATHS = ["/", "/api/projects", "/api/all"];
const TIMEOUT_MS = 120_000;
// Seconds after the board listens. Two accepted answers, two refused answers, two refused merges, one queue move.
const AT = [[150, "refused answer"], [165, "refused merge"], [180, "answer"], [225, "queue"], [240, "refused answer"], [255, "refused merge"], [270, "answer"]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let token;
while (token === undefined) {
  await sleep(50);
  token = existsSync(board) ? readFileSync(board, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((r) => r.ready)?.token : undefined;
}
const began = Date.now();
const url = `http://127.0.0.1:${port}`;
const say = (row) => appendFileSync(out, `${JSON.stringify(row)}\n`);
const ask = async (path) => {
  const at = new Date().toISOString();
  const from = performance.now();
  const row = { at, path, status: 0 };
  try {
    const r = await fetch(`${url}${path}`, { headers: { "x-braid-token": token }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await r.text();
    row.ms = performance.now() - from;
    row.status = r.status;
    if (path !== "/" && r.status === 200) {
      const projects = JSON.parse(text).projects;
      row.age = Math.max(0, ...projects.map((p) => p.ageMs ?? 0));
      row.unread = projects.filter((p) => p.readAt === null).length;
    }
  } catch {
    // no answer: status 0
  }
  row.ms = Math.round((row.ms ?? performance.now() - from) * 10) / 10;
  say(row);
};
const all = async () => (await fetch(`${url}/api/all`, { headers: { "x-braid-token": token } })).json();
const stubbed = JSON.parse(readFileSync(join(data, "stub", "alpha", "gh", "list-all.json"), "utf8")).filter((p) => p.state === "MERGED").reverse();
const used = new Set();
const bodyOf = async (kind) => {
  if (kind === "refused merge") {
    const pr = stubbed.shift();
    const [, number, letter] = /^braid\/(\d{4})(?:\/([A-Z]+)-|-)/.exec(pr.headRefName) ?? [];
    return ["merge", { id: letter === undefined ? number : `${number}/${letter}`, head: pr.headRefOid }];
  }
  const page = await all();
  const mine = (list) => list.filter((x) => x.project === "alpha" && !used.has(x.handle ?? x.id));
  if (kind === "queue") {
    const card = mine(page.braids).find((c) => c.lane === "To Do");
    return ["queue", { id: card?.id }];
  }
  const request = mine(kind === "answer" ? page.questions.filter((q) => q.kind === "question" || q.kind === "decision") : page.decided)[0];
  used.add(request?.handle);
  return ["answer", { handle: request?.handle, text: "Yes, as proposed." }];
};
const act = async (kind) => {
  const row = { action: kind, after: Math.round((Date.now() - began) / 1000), status: 0 };
  try {
    const [name, body] = await bodyOf(kind);
    row.at = new Date().toISOString();
    const from = performance.now();
    const r = await fetch(`${url}/api/action/${name}`, { method: "POST", headers: { "content-type": "application/json", "x-braid-token": token, "x-braid-request": "1" }, body: JSON.stringify({ project: "alpha", ...body }), signal: AbortSignal.timeout(TIMEOUT_MS) });
    const reply = await r.json();
    row.ms = Math.round(performance.now() - from);
    row.status = r.status;
    row.said = String(reply.error ?? reply.wake ?? reply.text ?? "").slice(0, 160);
  } catch (error) {
    row.said = String(error).slice(0, 160);
  }
  say(row);
};
const actions = AT.map(async ([after, kind]) => {
  await sleep(after * 1000);
  await act(kind);
});
const until = began + Number(minutes) * 60_000;
const waiting = [...actions];
while (Date.now() < until) {
  waiting.push(...PATHS.map(ask));
  await sleep(500);
}
await Promise.all(waiting);
