// 0162/E: the board's lane moves. Each action (queue, unqueue, order, backlog, drop, undrop) runs the command of its name on a
// temporary repository: the queue is one commit to pm/<slug> (changing only the queue lines), a backlog or drop is an event on
// braid-requests, and a refusal or a failed write is a message with nothing changed, so the page puts the card back.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const PlanX: any = await load("../../dist/braids/plan.js");
const Moves: any = await load("../../dist/board/lane-moves.js");
const Private: any = await load("../../dist/braids/private-text.js");
const Pause: any = await load("../../dist/board/pause.js");

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const T0 = new Date("2026-12-15T10:00:00.000Z");

const PLAN = [
  "---",
  "programme: demo",
  "title: Demo",
  "goal: A demo programme",
  `thread: ${PM}`,
  "limit: 2",
  "state: running",
  "hold:",
  "next: P2 after P1",
  "digest: 10:00 · 1 running",
  "rows:",
  "  - P1 | 0001 | Alpha | running",
  "  - P2 | 0003 | Gamma | planned",
  "  - P3 | 0004 | Delta | planned",
  "---",
  "",
  "# Demo",
  "",
].join("\n");

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** The fixture world plus Planned braids 0003, 0004 (rows of pm/demo) and 0005 (no programme), and pm/demo checked out in the PM's worktree. */
function programme() {
  const w = world();
  for (const [n, slug] of [["0003", "gamma"], ["0004", "delta"], ["0005", "eps"]] as const) {
    put(w.root, `braids/${n}-${slug}/brief.md`, brief(n, "Planned"));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", PLAN);
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const opts = { gh: w.opts.gh, now: () => T0, env: {} };
  const remoteFile = (): string => w.show("pm/demo", "pm/demo.md");
  const queueOf = (): string[] => PlanX.parsePlan(remoteFile(), "pm/demo.md").queue.map((e: any) => e.braid);
  const tip = (): string => git(w.root, "--git-dir", w.remote, "rev-parse", "pm/demo").trim();
  /** The last commit on the remote: its subject, the files it changes, and its changed lines. */
  const last = () => ({
    subject: git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%s", "pm/demo").trim(),
    files: git(w.root, "--git-dir", w.remote, "diff", "--name-only", "pm/demo~1", "pm/demo").trim().split("\n"),
    changed: git(w.root, "--git-dir", w.remote, "diff", "-U0", "pm/demo~1", "pm/demo", "--", "pm/demo.md")
      .split("\n")
      .filter((l) => /^[-+](?![-+]{2})/.test(l)),
  });
  return { w, pm, opts, remoteFile, queueOf, tip, last };
}

const act = (p: ReturnType<typeof programme>) => Moves.laneMoveActions(p.w.root, { gh: p.w.opts.gh });
const body = (b: object) => ({ project: "x", ...b });

test("queue, order and unqueue each make one commit to pm/demo that changes only the queue lines", async () => {
  const p = programme();
  const a = act(p);
  const r = (await a["queue"](body({ id: "0003" }))) as any;
  assert.equal(r.ok, true);
  assert.match(r.text, /^Queued 0003 \(T 0003\) in pm\/demo at place 1 of 1/);
  assert.deepEqual(p.queueOf(), ["0003"]);
  assert.deepEqual(p.last().files, ["pm/demo.md"]);
  await a["queue"](body({ id: "0004", at: 1 }));
  assert.deepEqual(p.queueOf(), ["0004", "0003"], "dropped at place 1");
  const before = p.tip();
  await a["order"](body({ order: ["0003", "0004"] }));
  assert.deepEqual(p.queueOf(), ["0003", "0004"]);
  assert.notEqual(p.tip(), before);
  assert.deepEqual(p.last().files, ["pm/demo.md"]);
  const u = (await a["unqueue"](body({ id: "0003" }))) as any;
  assert.match(u.text, /^Unqueued 0003 from pm\/demo: back to Planned/);
  assert.deepEqual(p.queueOf(), ["0004"]);
});

test("refusals change nothing and say why: a braid outside a programme, one already queued, a line that doesn't match", async () => {
  const p = programme();
  const a = act(p);
  await assert.rejects(() => Promise.resolve(a["queue"](body({ id: "0005" }))), /no programme runs 0005/);
  await a["queue"](body({ id: "0003" }));
  const tip = p.tip();
  await assert.rejects(() => Promise.resolve(a["queue"](body({ id: "0003" }))), /already in the line of pm\/demo, at place 1/);
  await assert.rejects(() => Promise.resolve(a["order"](body({ order: ["0003", "0004"] }))), /0004 is in no line of pm\/demo: its line is 0003; nothing changed/);
  await assert.rejects(() => Promise.resolve(a["unqueue"](body({ id: "0004" }))), /is in no line/);
  await assert.rejects(() => Promise.resolve(a["queue"](body({ id: "0003", at: 0 }))), /place in the line/);
  await assert.rejects(() => Promise.resolve(a["order"](body({ order: "0003" }))), /Order needs/);
  assert.equal(p.tip(), tip, "no commit was made");
});

test("a write that can't be pushed is a refusal that says nothing changed, and the line is as it was", async () => {
  const p = programme();
  const a = act(p);
  await a["queue"](body({ id: "0003" }));
  const tip = p.tip();
  git(p.w.root, "remote", "set-url", "origin", join(p.w.root, "no-such-remote"));
  await assert.rejects(() => Promise.resolve(a["queue"](body({ id: "0004" }))), (e: Error) => e instanceof Error && /nothing changed/.test(e.message));
  git(p.w.root, "remote", "set-url", "origin", p.w.remote);
  assert.equal(p.tip(), tip);
  assert.deepEqual(p.queueOf(), ["0003"]);
});

test("backlog moves a Planned braid to Backlog, drop needs a why, undrop moves it back to Backlog", async () => {
  const p = programme();
  const a = act(p);
  const b = (await a["backlog"](body({ id: "0005" }))) as any;
  assert.match(b.text, /^0005: Planned → Backlog, recorded on braid-requests/);
  await assert.rejects(() => Promise.resolve(a["backlog"](body({ id: "0005" }))), /already in the backlog/);
  await assert.rejects(() => a["drop"](body({ id: "0004", why: "  " })), /--why must say why/);
  await assert.rejects(() => a["drop"](body({ id: "0004", why: "line one\nline two" })), /one line/);
  const d = (await a["drop"](body({ id: "0004", why: "replaced by 0305", force: true }))) as any;
  assert.match(d.text, /^0004: Planned → Dropped/);
  await assert.rejects(() => a["drop"](body({ id: "0004", why: "again", force: true })), /already Dropped/);
  const u = (await a["undrop"](body({ id: "0004" }))) as any;
  assert.match(u.text, /^0004: Dropped → Backlog/);
  await assert.rejects(() => a["undrop"](body({ id: "0004" })), /not Dropped/);
  await assert.rejects(() => Promise.resolve(a["drop"](body({ id: "4", why: "x" }))), /needs \{ id \}/);
});

test("a Drop whose reason names a private detail is refused in the page's words, once, and nothing is recorded", async () => {
  const p = programme();
  Private.namesForTest(["robinvale"]);
  try {
    const before = git(p.w.root, "for-each-ref", "--format=%(refname) %(objectname)");
    await assert.rejects(async () => act(p)["drop"](body({ id: "0004", why: "robinvale does it by hand", force: true })), (e: Error) => {
      assert.equal(e.message, `the reason would be published on braid-requests and name this machine's user or host name (robinvale): write "the user" or "the PC" instead; nothing was recorded`);
      return true;
    });
    assert.equal(git(p.w.root, "for-each-ref", "--format=%(refname) %(objectname)"), before);
  } finally {
    Private.namesForTest(undefined);
  }
});

test("Hold is offered on a Queued card with no thread; a Working or Not started card without one has none", () => {
  assert.equal(Pause.holdOnCard(null, "Queued", false), true);
  assert.equal(Pause.holdOnCard(null, "In Progress", false), false);
  assert.equal(Pause.holdOnCard(null, "To Do", true), false);
  assert.equal(Pause.holdOnCard(null, "In Progress", true), true);
});
