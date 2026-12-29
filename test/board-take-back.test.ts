import "./support/git-pin.ts";
// 0204/H: Take back stops a Start or a Merge while a try runs, as long as T3 wasn't asked, and says so when it can't; a Merge that only
// waits makes no open page read again. The outgoing list over a fake T3, with checks that hang.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { git, load, scratch } from "./support/done-fixtures.ts";
import { read, startClick, type Rig } from "./support/launch-clicks.ts";
import { fakeT3 } from "./support/launch-t3.ts";
import { clickId, until } from "./support/outgoing.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { lockedAsync }: any = await load("../../dist/braids/state.js");
const HEAD = "a".repeat(12);
const merge = { id: "0001/B", head: HEAD, pr: 12 };

function place(): { root: string; dir: string } {
  const root = mkdtempSync(join(scratch, "back-root-"));
  git(root, "init", "-q");
  return { root, dir: mkdtempSync(join(scratch, "back-t3-")) };
}
const rows = (r: Rig): any[] => r.list.rows(r.good());
const running: Rig[] = [];
after(() => Promise.all(running.map((r) => r.list.stop(100))));
const rig = async (...args: Parameters<typeof startClick>): Promise<Rig> => {
  const r = await startClick(...args);
  running.push(r);
  return r;
};
let signals = 0;
const go = (r: Rig): void => r.list.start({ changed: () => void signals++, refresh: () => {}, good: () => r.good() });
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A check that hangs until it is let go, and whether it was reached. */
function hung(): { reached: () => boolean; wait: () => Promise<void>; answer: () => void } {
  let at = false;
  let answer = (): void => {};
  const gate = new Promise<void>((done) => (answer = done));
  return { reached: () => at, wait: () => ((at = true), gate), answer: () => answer() };
}

for (const second of [false, true]) {
  for (const name of ["start", "merge"] as const) {
    test(`Take back while a try of a ${name} runs stops it, ${second ? "also from a second board on the same list" : "and T3 is never asked"}`, async () => {
      const { root, dir } = place();
      const t3 = fakeT3(dir);
      const check = hung();
      const r = await rig(root, t3, { check: check.wait, merge: async (body) => (await check.wait(), { pr: 12, thread: "co-1", message: `Merge #12 at ${body.head}, from the board.` }) });
      go(r);
      await r.list.save(name, name === "start" ? { id: "0001" } : merge, clickId(1));
      await until("the try runs", check.reached);
      const other = second ? await rig(root, t3) : r;
      await other.list.takeBack(clickId(1));
      assert.deepEqual([rows(r), rows(other)], [[], []]);
      check.answer();
      await sleep(600);
      assert.deepEqual([t3.calls("start").length, t3.calls("send").length], [0, 0]);
      assert.deepEqual([rows(r), rows(other)], [[], []]);
    });
  }
}

test("once `ask` is written Take back is refused in words that fit, and T3 is asked once", async () => {
  for (const [name, words] of [["start", /coordinator is being launched already/], ["merge", /coordinator is being asked to merge already/]] as const) {
    const { root, dir } = place();
    const t3 = fakeT3(dir, () => "after");
    const r = await rig(root, t3);
    go(r);
    await r.list.save(name, name === "start" ? { id: "0001" } : merge, clickId(1));
    await until("T3 is being asked", () => existsSync(join(dir, "t3.at")));
    await assert.rejects(r.list.takeBack(clickId(1)), words);
    assert.equal(rows(r).length, 1);
    assert.equal(t3.calls(name === "start" ? "start" : "send").length, 1);
  }
});

test("a click that may have been asked is never taken back as if nothing had been sent", async () => {
  const { root, dir } = place();
  const t3 = fakeT3(dir);
  const lost = { status: null, stdout: "", stderr: "" };
  const r = await rig(root, { ...t3, run: (root_: string, a: readonly string[]) => (a[1] === "send" ? Promise.resolve(lost) : t3.run(root_, a)) });
  go(r);
  await r.list.save("merge", merge, clickId(1));
  await until("it can't tell", () => rows(r)[0]?.unsure === true);
  await assert.rejects(r.list.takeBack(clickId(1)), /may have been asked already/);
});

test("a Take back pressed as the click turns noted is refused, by the file as it is under the list's lock", async () => {
  const { root, dir } = place();
  const r = await rig(root, fakeT3(dir));
  // Not started, so that only this test writes the file.
  await r.list.save("merge", merge, clickId(1));
  const lock = join(root, ".braid", "outgoing-edit");
  let pressed: Promise<unknown> = Promise.resolve();
  await lockedAsync(lock, async () => {
    // The press reads the click as waiting, then stands at the lock.
    pressed = assert.rejects(r.list.takeBack(clickId(1)), /happened already/);
    const file = join(root, ".braid", "outgoing", readdirSync(join(root, ".braid", "outgoing"))[0] as string);
    const click = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, JSON.stringify({ ...click, ask: { pr: 12, sent: true }, state: "noted", note: "Said on the way" }));
  }, "the outgoing list");
  await pressed;
  assert.equal(rows(r)[0]?.state, "noted");
});

test("a Merge that only waits signals no change over several passes, and one does when it is merged", async () => {
  const { root, dir } = place();
  const r = await rig(root, fakeT3(dir));
  r.show(read({ prs: [{ number: 12, state: "open" }] }));
  go(r);
  await r.list.save("merge", merge, clickId(1));
  await until("T3 has it", () => rows(r)[0]?.ask?.sent === true);
  await sleep(200);
  signals = 0;
  // Nothing wakes the runner sooner than its look at the folder, every 5 s: two or three passes.
  await sleep(12_000);
  assert.equal(signals, 0);
  r.show(read({ prs: [{ number: 12, state: "merged" }] }));
  await until("it is gone", () => rows(r).length === 0);
  await until("the pages hear of it", () => signals > 0);
});
