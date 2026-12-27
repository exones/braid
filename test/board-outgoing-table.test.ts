import "./support/git-pin.ts";
// 0204/A: every state of a first answer x every next action on it x the board that made it or another board of the project: what the user
// gets, and that afterwards each click is on the record once at most, no answer is lost, and no agent is told the same thing twice.
import assert from "node:assert/strict";
import { readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load, scratch, world } from "./support/done-fixtures.ts";
import { ask, clickId, closingOf, endingsOf, folder, hook, onOrigin, saved, sender, until, type World } from "./support/outgoing.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Board: any = await load("../../dist/commands/board.js");
const Feed: any = await load("../../dist/board/feed.js");

type Action = "second answer" | "change" | "take back" | "close";
const ACTIONS: readonly Action[] = ["second answer", "change", "take back", "close"];
const [A, B] = ["A. Now", "B. Later"];
/** What the reply says (`ok` or its refusal) and the answers on the record in the end. */
type Row = Readonly<Record<Action, readonly [reply: "ok" | RegExp, answers: readonly string[]]>>;
const GOING: Row = { "second answer": [/still going out/, [A]], change: ["ok", [A, B]], "take back": [/write has begun/, [A]], close: [/still going out/, [A]] };
/** On the record already, so the board reads it as answered. */
const RECORDED: Row = { ...GOING, "second answer": [/already answered by the user at .*: A\. Now/, [A]] };
const FREE: Row = { "second answer": ["ok", [B]], change: ["ok", [A, B]], "take back": ["ok", []], close: [/still going out/, [A]] };

interface State {
  readonly name: string;
  readonly row: Row;
  /** Makes the first tries end in this state; the result takes the fault away. Absent: the clicks aren't tried. */
  readonly fault?: (w: World, t: ReturnType<typeof sender>, qs: readonly { handle: string }[]) => Promise<() => void> | (() => void);
  readonly reached?: (row: any) => boolean;
  /** Written into the files, for a state only another process can be seen in. */
  readonly file?: object;
}
const failed = (r: any): boolean => r.error !== null && r.tries === 1;
const states: readonly State[] = [
  { name: "waiting", row: FREE },
  { name: "being tried", row: GOING, file: { tries: 1, lastTry: "2026-12-26T10:00:00.000Z" } },
  {
    name: "failed before the record",
    row: FREE,
    // The record's branch checked out somewhere: every write of it is refused.
    fault: (w) => {
      const at = join(scratch, "records-out");
      git(w.root, "worktree", "add", "-q", at, "braid-records");
      return () => void git(w.root, "worktree", "remove", "--force", at);
    },
    reached: (r) => failed(r) && !r.steps.recorded,
  },
  {
    name: "recorded, not pushed",
    row: RECORDED,
    fault: (w) => {
      const h = hook(w, "pre-receive");
      h.end(1);
      return h.remove;
    },
    reached: (r) => failed(r) && r.steps.recorded && !r.steps.pushed,
  },
  {
    name: "recorded, not told",
    row: RECORDED,
    fault: (_w, t) => {
      t.down = true;
      return () => void (t.down = false);
    },
    reached: (r) => failed(r) && r.steps.pushed && !r.steps.told,
  },
  {
    name: "refused: somebody answered first",
    row: { "second answer": [/already answered by the user at .*: B\. Later/, [B]], change: ["ok", [B, "In March"]], "take back": ["ok", [B]], close: ["ok", [B]] },
    fault: async (w, _t, qs) => {
      git(w.worker, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
      for (const q of qs) {
        await Board.answerAction(() => new Map(), w.worker, sender().t3)({ handle: q.handle, text: "b" });
      }
      await Board.pageWakes();
      return () => {};
    },
    reached: (r) => r.state === "refused",
  },
];

for (const state of states) {
  test(`a first answer that is ${state.name}: a second one, a change, take back and close, from its board and another one`, async () => {
    const w = world();
    const t = sender();
    const cells = ["its board", "another board"].flatMap((board) => ACTIONS.map((action) => ({ board, action }))).map((c, i) => ({ ...c, n: i + 1, q: ask(w, `Question ${i + 1}?`) }));
    const board = () => {
      const src = Board.repoSources(w.root, w.opts.gh, t.t3, undefined, undefined, undefined, undefined, { waits: [60_000], log: () => {} });
      let snap: any;
      return {
        src,
        run: () => src.outgoing.start({ changed: () => {}, refresh: () => {}, good: () => snap }),
        read: async () => void (snap = Object.assign(await Feed.readSnapshot(src, false), { began: Date.now() })),
      };
    };
    const [own, other] = [board(), board()];
    // Another holder of the list keeps both boards from working on it, but for the first tries.
    const lock = join(w.root, ".braid", "outgoing.lock");
    const hold = (): NodeJS.Timeout => {
      writeFileSync(lock, "held");
      return setInterval(() => utimesSync(lock, new Date(), new Date()), 5000);
    };
    let held: NodeJS.Timeout | undefined = state.fault === undefined ? hold() : undefined;
    const mend = await state.fault?.(w, t, cells.map((c) => c.q));
    own.run();
    const file = (n: number): string => join(folder(w), saved(w).find((x) => x.includes(clickId(n))) as string);
    const at = new Map<number, string>();
    try {
      for (const { n, q } of cells) {
        await own.src.action("answer")({ handle: q.handle, text: "a", id: clickId(n) });
        at.set(n, JSON.parse(readFileSync(file(n), "utf8")).at);
      }
      if (state.reached !== undefined) {
        await until("the first tries ended", () => own.src.outgoing.rows(undefined).every(state.reached as any));
        await until("the list is free", () => { try { held = (writeFileSync(lock, "held", { flag: "wx" }), hold()); return true; } catch { return false; } });
      }
      if (state.file !== undefined) {
        cells.forEach(({ n }) => writeFileSync(file(n), JSON.stringify({ ...JSON.parse(readFileSync(file(n), "utf8")), ...state.file })));
      }
      other.run();
      await own.read();
      await other.read();
      for (const c of cells) {
        const src = (c.board === "its board" ? own : other).src;
        const [reply, answers] = state.row[c.action];
        const change = answers.includes("In March") ? closingOf(w.root, c.q.code).at : at.get(c.n);
        const next = { handle: c.q.handle, text: answers.includes("In March") ? "In March" : "b", id: clickId(100 + c.n) };
        const run = async () => c.action === "second answer" ? src.action("answer")(next) : c.action === "change" ? src.action("answer")({ ...next, change }) : src.action(c.action === "close" ? "outgoing-close" : "outgoing-take-back")({ id: clickId(c.n) });
        const got = await run().then(() => "ok", (e: Error) => e.message);
        const where = `${state.name}, ${c.action}, ${c.board}: ${got}`;
        reply === "ok" ? assert.equal(got, "ok", where) : assert.match(got, reply, where);
      }
      mend?.();
      clearInterval(held);
      rmSync(lock);
      for (const r of own.src.outgoing.rows(undefined).filter((x: any) => x.state !== "refused")) {
        await own.src.outgoing.retry(r.id);
      }
      await until("what goes out is out", () => own.src.outgoing.rows(undefined).every((r: any) => r.state === "refused"));
    } finally {
      clearInterval(held);
      await Promise.all([own, other].map((b) => b.src.outgoing.stop()));
    }
    const out = onOrigin(w);
    assert.equal(new Set(out).size, out.length, "no click is recorded twice");
    for (const c of cells) {
      const ends = (() => { try { return endingsOf(w.worker, c.q.code).map((e) => e.text); } catch { return []; } })();
      assert.deepEqual(ends, state.row[c.action][1], `${state.name}, ${c.action}, ${c.board}`);
      const told = t.sent.filter((m) => m.text.includes(c.q.handle)).map((m) => m.text);
      assert.equal(new Set(told).size, told.length, `${state.name}, ${c.action}, ${c.board}: told twice`);
      const mine = out.some((id) => id === clickId(c.n) || id === clickId(100 + c.n));
      assert.equal(told.length > 0, mine, `${state.name}, ${c.action}, ${c.board}: told ${told.length} times`);
      if (mine) {
        assert.ok(told.at(-1)?.includes(ends.at(-1)), `${state.name}, ${c.action}, ${c.board}: the last word is the answer that counts`);
      }
    }
    // Only a refused click whose second answer was refused too is left, for the user to close.
    assert.deepEqual(saved(w).length, state.name.startsWith("refused") ? 2 : 0);
  });
}
