// 0193/A: a hand-off, and the checkpoint of an item whose PR waits for its merge, are written to the record branch, so the PR's head stays
// the reviewed one: the acceptance, the handover and the merge still hold. Scratch repositories with a local bare remote and a fake GitHub.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs, { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, brief, git, load, resetGithubMemory, scratch, TICKED, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const H: any = await load("../../dist/braids/handoffs.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Holds: any = await load("../../dist/braids/holdrecord.js");
const Life: any = await load("../../dist/braids/lifecycle.js");
const Branch: any = await load("../../dist/braids/gitbranch.js");
const Gitio: any = await load("../../dist/braids/gitio.js");
const Private: any = await load("../../dist/braids/private-text.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const { handoffCommand }: any = await load("../../dist/commands/handoff.js");
const { logEntry }: any = await load("../../dist/commands/logs.js");

type World = ReturnType<typeof world>;
const COORDINATOR = "c0001111-aaaa-4bbb-8ccc-333333333333";
const WORKER = "d0002222-aaaa-4bbb-8ccc-333333333333";
// Made-up names, so no text here is refused for the name of the machine the test runs on.
before(() => Private.namesForTest(["robinvale", "MARLOW-PC7"]));
after(() => Private.namesForTest(undefined));

/** Runs `fn` with the clock at `iso`. */
function at<T>(iso: string, fn: () => T): T {
  process.env["BRAID_NOW"] = iso;
  try {
    return fn();
  } finally {
    delete process.env["BRAID_NOW"];
  }
}

let files = 0;
/** A hand-off written from a file with this text, as `braid handoff <number> --file` does it. */
function write(root: string, number: string, text: string, ...args: string[]): string {
  const file = join(scratch, `text-${++files}.md`);
  writeFileSync(file, text);
  return handoffCommand(root, [number, "--file", file, ...args], root, {});
}

const onRecord = (w: World, number: string): string[] => git(w.root, "--git-dir", w.remote, "ls-tree", "-r", "--name-only", "braid-records", "--", `handoffs/${number}/`).split("\n").filter((l) => l !== "").map((p) => p.slice(p.lastIndexOf("/") + 1));
const recordText = (w: World, number: string, name: string): string => w.show("braid-records", `handoffs/${number}/${name}`);

/** An item whose PR is accepted at its head and handed over to the user. */
async function handedOver(id: "0001" | "0002") {
  const w = world();
  const branch = id === "0002" ? "braid/0002-story" : "braid/0001-alpha";
  if (id === "0001") {
    w.prs.push({ number: 7, branch, base: "main", state: "OPEN", checks: "SUCCESS", mergeable: "MERGEABLE" });
    w.workerCommit(branch, "braids/0001-alpha/brief.md", brief("0001", "In Progress", TICKED));
    w.workerCommit(branch, "braids/0001-alpha/report.md", "# braid report\n");
    w.prs[0]!.state = "MERGED";
    git(w.root, "fetch", "-q", "origin");
  }
  resetGithubMemory();
  const head = w.headOf(branch);
  await acceptCommand(w.root, [id, "--head", head], w.opts);
  await Cmd.handoverCommand(w.root, ["--context", "Why.", id, "--head", head, "--thread", COORDINATOR], { ...w.opts, env: {}, warn: () => undefined });
  const review = () => Rec.loadRequests(w.root).find((r: any) => r.kind === "review" && r.id === id);
  /** How the board would end the review request now, from the PR as it is; undefined: it stays open. */
  const ending = () => Rec.holding([review()], () => ({ state: "OPEN", headRefOid: w.headOf(branch) })).get(review().code);
  return { w, id, branch, head, review, ending, pr: id === "0002" ? 6 : 7 };
}

for (const [what, id] of [["a story's PR", "0002"], ["a goal's final PR", "0001"]] as const) {
  test(`after a hand-off and a pause checkpoint ${what} that was handed over still merges at the reviewed head`, async () => {
    const f = await handedOver(id);
    const { w, head } = f;
    const local = git(w.root, "rev-parse", "HEAD");
    const out = write(w.root, id, "State: handed over.\nNext: wait for the merge.\n", "--moment", "limit", "--thread", COORDINATOR);
    assert.match(out, new RegExp(`^Hand-off of ${id}: \\d{4}-\\d\\d-\\d\\dT\\d{6}Z-limit\\.md \\(handoffs/${id}/ on braid-records, pushed\\)\n$`));
    const logged = logEntry(w.root, w.root, [id, "Done: all. Next: the merge.", "--checkpoint", "--thread", WORKER], {});
    assert.match(logged, new RegExp(`^Checkpoint of ${id}: \\S+Z-checkpoint\\.md \\(handoffs/${id}/ on braid-records, pushed\\)\n${id}'s PR #${f.pr} is handed over \\(\\S+\\), so nothing was staged: `));

    assert.equal(onRecord(w, id).length, 2);
    assert.equal(git(w.root, "diff", "--cached", "--name-only"), "", "nothing staged");
    assert.equal(git(w.root, "status", "--porcelain", "--", "braids"), "", "no log file written");
    assert.equal(git(w.root, "rev-parse", "HEAD"), local);
    assert.equal(w.headOf(f.branch), head, "the PR's head didn't move");
    assert.ok(f.review() !== undefined, "the handover is still open");
    assert.equal(f.ending(), undefined, "and the board has no reason to end it");

    resetGithubMemory();
    await acceptCommand(w.root, [id, "--head", head, "--merge"], w.opts);
    assert.deepEqual(w.merges, [["pr", "merge", String(f.pr), "--merge", "--match-head-commit", head]]);
    assert.equal(H.waitsForMerge(w.root, id), null, "once it is Done nothing waits");
  });
}

test("the known bad case: the hand-off committed on the PR's branch ends the handover and the merge is refused", async () => {
  const f = await handedOver("0002");
  assert.equal(f.ending(), undefined);
  f.w.workerCommit(f.branch, "braids/0002-story/handoffs/2026-12-04T1000Z-limit.md", "State: handed over.\n");
  assert.notEqual(f.w.headOf(f.branch), f.head);
  assert.equal(f.ending()?.state, "withdrawn");
  resetGithubMemory();
  await assert.rejects(acceptCommand(f.w.root, ["0002", "--head", f.head, "--merge"], f.w.opts), /head is [0-9a-f]{7}, not the reviewed/);
  assert.equal(f.w.merges.length, 0);
});

test("braid log while the PR waits: --commit is refused and says why, a plain entry is staged as ever; accepted alone counts too, a moved branch doesn't", async () => {
  const f = await handedOver("0002");
  const head = git(f.w.root, "rev-parse", "HEAD");
  assert.throws(() => logEntry(f.w.root, f.w.root, ["0002", "Found: x", "--commit"], {}), /--commit refused, nothing changed: 0002's PR #6 is handed over \(.+\), and a commit on its branch would void the review and the handover; log a checkpoint with --checkpoint/);
  assert.equal(git(f.w.root, "rev-parse", "HEAD"), head);
  assert.equal(git(f.w.root, "status", "--porcelain", "--", "braids"), "");
  assert.match(logEntry(f.w.root, f.w.root, ["0002", "Found: x"], {}), /\(staged, not committed\)\n$/);

  const w = world();
  const plain = () => logEntry(w.root, w.root, ["0002", "Done: x.", "--checkpoint"], {});
  assert.match(plain(), /^Logged 0002: .*\(staged, not committed\)\n$/, "no PR waits: the item's log, as before");
  const reviewed = w.headOf("braid/0002-story");
  await acceptCommand(w.root, ["0002", "--head", reviewed], w.opts);
  assert.match(plain(), new RegExp(`^Checkpoint of 0002: [^]*0002 is accepted at ${reviewed.slice(0, 7)} and waits for its merge, so nothing was staged`));
  // A fix round moved the branch: that acceptance is void already.
  w.workerCommit("braid/0002-story", "code.txt", "b\n");
  git(w.root, "fetch", "-q", "origin");
  assert.match(plain(), /^Logged 0002: /);
});

test("a strand's log on the braid branch counts as that branch's while the braid's final PR is handed over: refused, or sent to the record and printed, though the strand is Done", async () => {
  const f = await handedOver("0001");
  const { root } = f.w;
  Life.recordDone(root, "0001/A", 5, { merge: null, mergedAt: null, thread: null });
  assert.equal(Life.doneOn(Life.loadLifecycle(root).get("0001/A")), true, "a strand is Done by the final PR");
  const local = git(root, "rev-parse", "HEAD");
  assert.throws(() => logEntry(root, root, ["0001/A", "Found: x", "--commit"], {}), /--commit refused, nothing changed: 0001's PR #7 is handed over /);
  assert.match(logEntry(root, root, ["0001/A", "Done: x.", "--checkpoint"], {}), /^Checkpoint of 0001\/A: \S+ \(handoffs\/0001\/ on braid-records, pushed\)\n0001's PR #7 is handed over [^]*nothing was staged/);
  assert.equal(git(root, "rev-parse", "HEAD"), local);
  assert.equal(git(root, "status", "--porcelain", "--", "braids"), "");
  assert.equal(f.w.headOf(f.branch), f.head);
  assert.match(handoffCommand(root, ["0001"]), /^Read from: \S+ {2}handoffs\/0001\/\S+-checkpoint\.md\n\n# Checkpoint 0001\/A\n[^]*Done: x\.\n$/, "what the output promises is printed");
});

test("when origin can't be fetched a handover on the record is taken to stand: --commit is refused, the entry stays staged; a checkpoint is kept on the local record", async () => {
  const f = await handedOver("0002");
  const { root } = f.w;
  // The head has moved, which this clone can't know: it saw the new head, then lost origin.
  f.w.workerCommit(f.branch, "code.txt", "a fix\n");
  git(root, "fetch", "-q", "origin");
  git(root, "remote", "set-url", "origin", join(root, "no-such-remote"));
  const local = git(root, "rev-parse", "HEAD");
  assert.throws(() => logEntry(root, root, ["0002", "Found: x", "--commit"], {}), /^\S*Error: wrote and staged braids\/0002-story\/log-\S+, but --commit refused: 0002's PR #6 is handed over \(.+\), as far as can be told: origin couldn't be fetched \(.+\)\. /);
  assert.equal(git(root, "rev-parse", "HEAD"), local);
  assert.match(git(root, "diff", "--cached", "--name-only"), /^braids\/0002-story\/log-\S+-user\.md$/);
  assert.match(logEntry(root, root, ["0002", "Done: x.", "--checkpoint"], {}), /^Checkpoint of 0002: .*not pushed\)\n/);
  git(root, "remote", "set-url", "origin", f.w.remote);
  assert.equal(H.waitsForMerge(root, "0002"), null, "with origin back the moved head is known");
});

test("a handover whose head the branch has left no longer holds commits back, though its request is still open", async () => {
  const f = await handedOver("0002");
  const { root } = f.w;
  assert.match(H.waitsForMerge(root, "0002").why, /is handed over/);
  // Pushed from another clone: this one hasn't fetched it.
  f.w.workerCommit(f.branch, "code.txt", "a fix\n");
  assert.ok(f.review() !== undefined, "the board hasn't ended it yet");
  assert.equal(H.waitsForMerge(root, "0002"), null);
  assert.match(logEntry(root, root, ["0002", "Done: the fix.", "--checkpoint"], {}), /^Logged 0002: .*\(staged, not committed\)\n$/);
});

test("a hand-off has its opening lines, names the previous one of either place, and its writer's thread can be read", () => {
  const w = world();
  w.workerCommit("braid/0002-story", "braids/0002-story/handoffs/2026-12-03T1630Z-daily.md", "older text\n");
  git(w.root, "fetch", "-q", "origin");
  at("2026-12-24T10:15:30.000Z", () => write(w.root, "2", "State: x.\n", "--moment", "after-A", "--thread", COORDINATOR));
  assert.equal(recordText(w, "0002", "2026-12-24T101530Z-after-A.md"), `# Hand-off 0002\n\n- Time: 2026-12-24T10:15:30Z\n- Moment: after-A\n- Thread: ${COORDINATOR}\n- Previous hand-off: 2026-12-03T1630Z-daily.md\n\nState: x.`);
  const newest = H.newestHandoff(w.root, "0002");
  assert.equal(newest.name, "2026-12-24T101530Z-after-A.md");
  assert.equal(H.handoffThread(newest), COORDINATOR);
  assert.equal(git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%s", "braid-records"), "docs(record): 0002 hand-off");
  // Without --thread: the thread T3 runs the command in; without that, unknown.
  const file = join(scratch, "own.md");
  writeFileSync(file, "y\n");
  at("2026-12-24T10:20:00.000Z", () => handoffCommand(w.root, ["0002", "--file", file], w.root, { T3CODE_THREAD_ID: WORKER }));
  assert.equal(H.handoffThread(H.newestHandoff(w.root, "0002")), WORKER);
  at("2026-12-24T10:21:00.000Z", () => write(w.root, "0002", "z\n"));
  assert.equal(H.handoffThread(H.newestHandoff(w.root, "0002")), null);
});

test("braid handoff prints the newest of both places: only on the branch, only on the record, and in both", () => {
  const w = world();
  assert.throws(() => handoffCommand(w.root, ["0002"]), /braid 0002 has no hand-off \(handoffs\/0002\/ on braid-records, or braids\/0002-story\/handoffs\/ on /);
  // Only on the braid's branch, as written before.
  w.workerCommit("braid/0002-story", "braids/0002-story/handoffs/2026-12-03T1630Z-daily.md", "from the branch\n");
  git(w.root, "fetch", "-q", "origin");
  assert.match(handoffCommand(w.root, ["0002"]), /^Read from: \S*braid\/0002-story {2}braids\/0002-story\/handoffs\/2026-12-03T1630Z-daily\.md\n\nfrom the branch\n$/);
  // In both, the record's newer.
  at("2026-12-04T10:00:00.000Z", () => write(w.root, "0002", "from the record\n", "--moment", "limit"));
  const both = handoffCommand(w.root, ["0002"]);
  assert.match(both, /^Read from: braid-records {2}handoffs\/0002\/2026-12-04T100000Z-limit\.md\n\n# Hand-off 0002\n[^]*from the record\n$/);
  assert.doesNotMatch(both, /from the branch/);
  // In both, the branch's newer.
  w.workerCommit("braid/0002-story", "braids/0002-story/handoffs/2026-12-05T0900Z-daily.md", "newer on the branch\n");
  git(w.root, "fetch", "-q", "origin");
  assert.match(handoffCommand(w.root, ["0002"]), /2026-12-05T0900Z-daily\.md\n\nnewer on the branch\n$/);
  // Only on the record.
  at("2026-12-04T10:00:00.000Z", () => write(w.root, "0001", "the goal's\n"));
  assert.match(handoffCommand(w.root, ["1"]), /^Read from: braid-records {2}handoffs\/0001\/2026-12-04T100000Z-hand-off\.md\n[^]*the goal's\n$/);
});

test("each item's newest checkpoint is printed below the hand-off, a later one too, also once the item is Done; it is never the newest hand-off", async () => {
  const f = await handedOver("0002");
  const { root } = f.w;
  const checkpoint = (iso: string, text: string) => at(iso, () => logEntry(root, root, ["0002", text, "--checkpoint", "--thread", WORKER], {}));
  checkpoint("2026-12-24T09:00:00.000Z", "Done: early.");
  assert.equal(H.newestHandoff(root, "0002"), null);
  assert.match(handoffCommand(root, ["0002"]), /# Checkpoint 0002\n[^]*Done: early\./);
  at("2026-12-24T10:00:00.000Z", () => write(root, "0002", "the hand-off\n", "--moment", "limit"));
  checkpoint("2026-12-24T11:00:00.000Z", "Done: late.");
  assert.equal(H.newestHandoff(root, "0002").name, "2026-12-24T100000Z-limit.md");
  const out = handoffCommand(root, ["0002"]);
  assert.match(out, /^Read from: \S+ {2}\S+-limit\.md\n[^]*the hand-off\n\nRead from: \S+ {2}\S+-checkpoint\.md\n[^]*- Previous hand-off: 2026-12-24T100000Z-limit\.md\n[^]*Done: late\.\n$/);
  assert.doesNotMatch(out, /Done: early/);
  // The coordinator's later hand-off doesn't hide what the worker goes on from.
  at("2026-12-24T12:00:00.000Z", () => write(root, "0002", "a later hand-off\n", "--moment", "daily"));
  assert.match(handoffCommand(root, ["0002"]), /^Read from: \S+ {2}\S+-daily\.md\n[^]*a later hand-off\n\nRead from: \S+ {2}\S+-checkpoint\.md\n[^]*Done: late\.\n$/);
  resetGithubMemory();
  await acceptCommand(root, ["0002", "--head", f.head, "--merge"], f.w.opts);
  assert.match(handoffCommand(root, ["0002"]), /Done: late\.\n$/, "saved is printed");
});

test("two hand-offs in the same minute, or from two machines, are both kept", () => {
  const w = world();
  const iso = "2026-12-24T10:15:00.000Z";
  const names = (n: number) => Array.from({ length: n }, (_, i) => `2026-12-24T10150${i}Z-limit.md`);
  at(iso, () => write(w.root, "0002", "first\n", "--moment", "limit"));
  at(iso, () => write(w.root, "0002", "second\n", "--moment", "limit"));
  at(iso, () => write(w.worker, "0002", "third, from another machine\n", "--moment", "limit"));
  assert.deepEqual(onRecord(w, "0002"), names(3));
  for (const [i, text] of ["first", "second", "third, from another machine"].entries()) {
    assert.ok(recordText(w, "0002", names(3)[i] as string).endsWith(`\n\n${text}`));
  }
  // The second machine writes offline, under the name the first then takes: one file, both texts.
  git(w.worker, "remote", "set-url", "origin", join(w.root, "no-such-remote"));
  assert.match(at(iso, () => write(w.worker, "0002", "offline there\n", "--moment", "limit")), /101503Z-limit\.md \(.*, not pushed\)/);
  assert.match(at(iso, () => write(w.root, "0002", "online here\n", "--moment", "limit")), /101503Z-limit\.md \(.*, pushed\)/);
  git(w.worker, "remote", "set-url", "origin", w.remote);
  at(iso, () => write(w.worker, "0002", "back online\n", "--moment", "limit"));
  assert.deepEqual(onRecord(w, "0002"), names(5));
  const shared = recordText(w, "0002", names(5)[3] as string);
  assert.ok(shared.includes("online here") && shared.includes("offline there"), shared);
});

test("a private text is refused with its words, kept in a local file, and the printed command sends it once it is fixed: a hand-off and a checkpoint", async () => {
  const f = await handedOver("0002");
  const { w } = f;
  const bad = "Ask Robinvale; the notes are in /home/someone/todo.md";
  const tip = () => git(w.root, "--git-dir", w.remote, "rev-parse", "braid-records");
  const cases: [string, RegExp, () => unknown, (args: string[]) => string][] = [
    ["limit", /send it with: braid handoff (.+) --file "(.+)"$/, () => write(w.root, "0002", `${bad}\n`, "--moment", "limit", "--thread", COORDINATOR), (args) => handoffCommand(w.root, args, w.root, {})],
    ["checkpoint", /send it with: braid log (.+) --file "(.+)"$/, () => logEntry(w.root, w.root, ["0002", bad, "--checkpoint", "--thread", WORKER], {}), (args) => logEntry(w.root, w.root, args, {})],
  ];
  for (const [moment, command, refused, again] of cases) {
    const was = tip();
    let said = "";
    assert.throws(refused, (error: Error) => {
      said = error.message;
      return true;
    });
    assert.match(said, /the text would be published on braid-records and name a local path \(\/home\/someone\/todo\.md\) and this machine's user or host name \(Robinvale\)/);
    assert.equal(tip(), was, "nothing was sent");
    const [, args = "", kept = ""] = command.exec(said) ?? assert.fail(said);
    assert.ok(kept.startsWith(join(w.root, ".braid")), kept);
    assert.equal(readFileSync(kept, "utf8").trim(), bad);
    assert.equal(git(w.root, "status", "--porcelain"), "", "the kept file is no change of the checkout");
    // Still not fixed: refused again, and no second copy.
    assert.throws(() => again([...args.split(" "), "--file", kept]), (error: Error) => error.message.includes(`The text is kept in ${kept};`));
    writeFileSync(kept, "Ask the user; the notes are in ~/todo.md\n");
    assert.match(again([...args.split(" "), "--file", kept]), new RegExp(`-${moment}\\.md \\(.*, pushed\\)`));
    assert.match(recordText(w, "0002", onRecord(w, "0002").at(-1) as string), /Ask the user; the notes are in ~\/todo\.md$/);
    assert.equal(existsSync(kept), false, "a sent text isn't kept");
  }
  assert.equal(w.headOf(f.branch), f.head);
});

test("the printed command leaves out what was refused, and a --thread refused before the command runs keeps the piped text too", async () => {
  const f = await handedOver("0002");
  const { root } = f.w;
  const messageOf = (fn: () => unknown): string => {
    try {
      fn();
    } catch (error) {
      return (error as Error).message;
    }
    return assert.fail("not refused");
  };
  const sends = (said: string, command: string): void => {
    const [, name = "", args = "", kept = ""] = /send it with: braid (handoff|log) (.+) --file "(.+)"\s*$/.exec(said) ?? assert.fail(said);
    assert.equal(`${name} ${args}`, command);
    const again = [...args.split(" "), "--file", kept];
    assert.match(name === "handoff" ? handoffCommand(root, again, root, {}) : logEntry(root, root, again, {}), /, pushed\)/);
    assert.equal(existsSync(kept), false);
  };
  for (const moment of ["after A", "checkpoint", "robinvale"]) {
    sends(messageOf(() => write(root, "0002", "text\n", "--moment", moment, "--thread", COORDINATOR)), `handoff 0002 --thread ${COORDINATOR}`);
  }
  sends(messageOf(() => write(root, "0002", "text\n", "--moment", "limit", "--thread", "abc")), "handoff 0002 --moment limit");
  sends(messageOf(() => write(root, "0001/A", "text\n")), "handoff 0001");
  sends(messageOf(() => logEntry(root, root, ["0002", "text", "--checkpoint", "--thread", "abc"], {})), "log 0002 --checkpoint");

  // The real CLI with its text piped: the private --thread is refused before the command is loaded, and before T3 is asked.
  const home = join(scratch, "home");
  mkdirSync(home, { recursive: true });
  const cli = (...args: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL("../dist/cli.js", import.meta.url)), ...args], { cwd: root, encoding: "utf8", input: "piped text\n", env: { ...process.env, HOME: home, USERPROFILE: home } });
  const cases: [string[], string][] = [
    [["handoff", "0002", "--moment", "limit", "--file", "-", "--thread", "thread-10.0.0.12"], "handoff 0002 --moment limit"],
    [["log", "0002", "-", "--checkpoint", "--thread", "thread-10.0.0.12"], "log 0002 --checkpoint"],
    [["log", "0002", "-", "--checkpoint", "--commit", "--thread", "thread-10.0.0.12"], "log 0002 --checkpoint --commit"],
  ];
  for (const [args, command] of cases) {
    const r = cli(...args);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /an IP address \(10\.0\.0\.12\)/);
    const kept = /The text is kept in (.+?); fix it/.exec(r.stderr)?.[1] ?? assert.fail(r.stderr);
    assert.equal(readFileSync(kept, "utf8"), "piped text\n");
    sends(r.stderr, command);
  }
});

test("braid handoff says when the record couldn't be fetched or read, and what it read instead", () => {
  const w = world();
  w.workerCommit("braid/0002-story", "braids/0002-story/handoffs/2026-12-03T1630Z-daily.md", "from the branch\n");
  git(w.root, "fetch", "-q", "origin");
  at("2026-12-04T10:00:00.000Z", () => write(w.root, "0002", "from the record\n"));
  assert.match(handoffCommand(w.root, ["0002"]), /^Read from: braid-records /, "no note when both were read");
  git(w.root, "remote", "set-url", "origin", join(w.root, "no-such-remote"));
  assert.match(handoffCommand(w.root, ["0002"]), /^note: braid-records couldn't be fetched \(.+\); read from its copy here and .+, and a newer hand-off may exist\nRead from: braid-records [^]*from the record\n$/);
  // The branch's ref names something that is no commit.
  git(w.root, "update-ref", "-d", "refs/remotes/origin/braid-records");
  writeFileSync(join(w.root, ".git", "refs", "heads", "braid-records"), `${git(w.root, "hash-object", "-w", "BRAID.md")}\n`);
  assert.match(handoffCommand(w.root, ["0002"]), /^note: braid-records can't be read \([^]+\); only braids\/0002-story\/handoffs\/ on .+ was read, and a newer hand-off may exist\nRead from: [^]*from the branch\n$/);
});

test("reads and writes of the record load no hand-off's text; a write that asks for one gets it", async () => {
  const w = world();
  write(w.root, "0002", "a long text\n", "--moment", "limit");
  const calls: string[] = [];
  const texts: string[] = [];
  Gitio.spyOnGit((args: readonly string[]) => void calls.push(args.join(" ")));
  Gitio.setReadRun(true);
  try {
    assert.equal(Rec.loadRecord(w.root).requests.length, 0);
    assert.equal(Life.loadLifecycle(w.root).size, 0);
    Gitio.setReadRun(false);
    await Branch.lockedBranchAsync(w.root, Rec.REQUESTS, () =>
      Branch.writeBranchUnlockedAsync(w.root, Rec.REQUESTS, (view: any) => {
        texts.push(view.read(view.paths().find((p: string) => p.startsWith("handoffs/0002/"))));
        return { files: new Map([["handoffs/0002/note.md", "x\n"]]), message: "a write" };
      }),
    );
  } finally {
    Gitio.setReadRun(false);
    Gitio.spyOnGit(undefined);
  }
  assert.match(texts[0] ?? "", /a long text$/);
  assert.ok(calls.length > 0);
  assert.deepEqual(calls.filter((c) => c === "cat-file --batch"), [], "the record holds nothing but the hand-off, so nothing was loaded");
});

test("offline, or when the push is refused, the hand-off stays on the local record branch, the output says so, and the next write pushes it", () => {
  const w = world();
  const localNames = () => git(w.root, "ls-tree", "-r", "--name-only", "refs/heads/braid-records", "--", "handoffs/0002/").split("\n");
  git(w.root, "remote", "set-url", "origin", join(w.root, "no-such-remote"));
  const offline = at("2026-12-24T10:00:00.000Z", () => write(w.root, "0002", "offline\n", "--moment", "limit"));
  assert.match(offline, /^Hand-off of 0002: 2026-12-24T100000Z-limit\.md \(handoffs\/0002\/ on braid-records, not pushed\)\nwarning: can't reach origin .*the next braid write pushes it/);
  assert.deepEqual(localNames(), ["handoffs/0002/2026-12-24T100000Z-limit.md"]);
  assert.match(handoffCommand(w.root, ["0002"]), /offline\n$/, "it is read here meanwhile");
  git(w.root, "remote", "set-url", "origin", w.remote);

  const hook = join(w.remote, "hooks", "pre-receive");
  mkdirSync(join(w.remote, "hooks"), { recursive: true });
  writeFileSync(hook, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  assert.match(at("2026-12-24T10:05:00.000Z", () => write(w.root, "0002", "refused\n", "--moment", "limit")), /not pushed\)\nwarning: the push failed: /);
  assert.equal(git(w.root, "ls-remote", w.remote, "refs/heads/braid-records"), "");
  rmSync(hook);
  assert.match(at("2026-12-24T10:10:00.000Z", () => write(w.root, "0002", "online\n", "--moment", "limit")), /, pushed\)\n$/);
  assert.deepEqual(onRecord(w, "0002"), ["2026-12-24T100000Z-limit.md", "2026-12-24T100500Z-limit.md", "2026-12-24T101000Z-limit.md"]);
});

test("a record without handoffs/ reads as before, and files there that aren't hand-offs never break requests, lifecycle or holds", async () => {
  const f = await handedOver("0002");
  const { root } = f.w;
  const read = () => ({ record: Rec.loadRecord(root), lifecycle: [...Life.loadLifecycle(root)], holds: Holds.loadPublicHolds(root) });
  assert.equal(H.newestHandoff(root, "0002"), null);
  const was = read();
  assert.equal(was.record.requests.length, 1);
  assert.deepEqual(was.record.problems, []);
  Branch.writeBranch(root, Rec.REQUESTS, () => ({ files: new Map([["handoffs/README", "x\n"], ["handoffs/0002.json", "{"], ["handoffs/0002/no-time.md", "odd\n"], ["handoffs/0002/2026-99-99T9999Z-x.md", ""]]), message: "odd files" }));
  assert.deepEqual(read(), was);
  assert.equal(H.handoffThread(H.newestHandoff(root, "0002")), null);
  write(root, "0002", "a real one\n", "--moment", "limit");
  assert.match(H.newestHandoff(root, "0002").name, /-limit\.md$/, "a file without a time is older than every hand-off");
  assert.deepEqual(read(), was);
});

test("what braid handoff refuses: a strand, an unknown braid, a moment that is no word or the checkpoint's, flags without a text", () => {
  const w = world();
  const refused = (args: string[], why: RegExp) => assert.throws(() => handoffCommand(w.root, args, w.root, {}), why);
  const file = join(scratch, "refused.md");
  writeFileSync(file, "x\n");
  refused(["0001/A", "--file", file], /not a strand/);
  refused(["0099", "--file", file], /no braid 0099/);
  refused(["0002", "--file", file, "--moment", "after A"], /--moment is a short word/);
  refused(["0002", "--file", file, "--moment", "../x"], /--moment is a short word/);
  refused(["0002", "--file", file, "--moment", "checkpoint"], /is for braid log <id> --checkpoint/);
  refused(["0002", "--file", file, "--thread", "abc"], /--thread needs an id with at least 8 letters or digits/);
  refused(["0002", "--moment", "limit"], /--moment and --thread go with --file/);
  assert.equal(readFileSync(file, "utf8"), "x\n", "the given file is left alone");
  assert.equal(git(w.root, "ls-remote", w.remote, "refs/heads/braid-records"), "");
});

/** The names in `.braid/unsent/`, where a text waits until it is sent. */
const unsent = (root: string): string[] => {
  const dir = join(root, ".braid", "unsent");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
};
/** The names of the hand-offs and checkpoints `braid handoff` printed, in their order. */
const printed = (root: string, number: string): string[] => [...handoffCommand(root, [number]).matchAll(/^Read from: \S+ {2}\S*\/(\S+\.md)$/gm)].map((m) => m[1] ?? "");
/** A checkpoint of `item` on the record, at this second of 2026-12-24 10:00 UTC. */
const checkpointAt = (root: string, second: number, item: string, text: string): string =>
  H.sendHandoff(root, { number: item.slice(0, 4), item, moment: "checkpoint", thread: WORKER, text, at: new Date(Date.UTC(2026, 11, 24, 10, 0, second)) });
const checkpointName = (second: number): string => `2026-12-24T10000${second}Z-checkpoint.md`;

test("a checkpoint that quotes another item's heading, as its own first line or with the opening lines, hides no item's newest checkpoint", () => {
  const w = world();
  checkpointAt(w.root, 0, "0001/A", "A's own.");
  checkpointAt(w.root, 1, "0001/B", "B's own.");
  checkpointAt(w.root, 2, "0001", "# Checkpoint 0001/B\n\nIt is done.");
  assert.deepEqual(printed(w.root, "0001"), [0, 1, 2].map(checkpointName));
  checkpointAt(w.root, 3, "0001", `As A wrote:\n\n${recordText(w, "0001", checkpointName(0))}\n\nIt is done.`);
  assert.deepEqual(printed(w.root, "0001"), [0, 1, 3].map(checkpointName));
});

test("one file with the checkpoints of two offline machines counts for both items, and only until each has a newer one", () => {
  const w = world();
  git(w.worker, "remote", "set-url", "origin", join(w.root, "no-such-remote"));
  assert.match(checkpointAt(w.worker, 0, "0001/B", "B's, offline."), /, not pushed\)/);
  assert.match(checkpointAt(w.root, 0, "0001/A", "A's, online."), /, pushed\)/);
  git(w.worker, "remote", "set-url", "origin", w.remote);
  checkpointAt(w.worker, 5, "0001", "The goal's.");
  assert.deepEqual(printed(w.root, "0001"), [0, 5].map(checkpointName));
  const out = handoffCommand(w.root, ["0001"]);
  assert.ok(out.includes("A's, online.") && out.includes("B's, offline."), out);
  checkpointAt(w.root, 6, "0001/A", "A's later.");
  assert.deepEqual(printed(w.root, "0001"), [0, 5, 6].map(checkpointName), "B's newest is still in the joined file");
  checkpointAt(w.root, 7, "0001/B", "B's later.");
  assert.deepEqual(printed(w.root, "0001"), [5, 6, 7].map(checkpointName));
});

test("braid handoff prints a hand-off another clone just pushed on the braid's branch, and says when that branch was read as last fetched", () => {
  const w = world();
  at("2026-12-04T10:00:00.000Z", () => write(w.root, "0002", "from the record\n"));
  const elsewhere = (day: string, text: string) => w.workerCommit("braid/0002-story", `braids/0002-story/handoffs/2026-12-${day}T1630Z-daily.md`, text);
  elsewhere("05", "pushed elsewhere\n");
  assert.match(handoffCommand(w.root, ["0002"]), /^Read from: origin\/braid\/0002-story {2}\S+\/2026-12-05T1630Z-daily\.md\n\npushed elsewhere\n$/);
  // The record is fetched, but this clone can't move its copy of the branch.
  elsewhere("06", "pushed later\n");
  const folder = join(w.root, ".git", "refs", "remotes", "origin", "braid");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "0002-story.lock"), "");
  assert.match(handoffCommand(w.root, ["0002"]), /^note: the branches of braid 0002 couldn't be fetched \(.+\); braids\/0002-story\/handoffs\/ on origin\/braid\/0002-story was read as last fetched, and a newer hand-off may exist\nRead from: [^]*pushed elsewhere\n$/);
  rmSync(join(folder, "0002-story.lock"));
  assert.match(handoffCommand(w.root, ["0002"]), /^Read from: [^]*pushed later\n$/);
  elsewhere("07", "pushed last\n");
  git(w.root, "remote", "set-url", "origin", join(w.root, "no-such-remote"));
  assert.match(handoffCommand(w.root, ["0002"]), /^note: \S+ couldn't be fetched \(.+\); read from its copy here and braids\/0002-story\/handoffs\/ on origin\/braid\/0002-story as last fetched, and a newer hand-off may exist\nRead from: [^]*pushed later\n$/);
});

test("a piped hand-off or checkpoint is kept when the process ends inside the write, or while a checkpoint fetches", async () => {
  const child = join(scratch, "ends.mjs");
  const dist = (path: string) => JSON.stringify(new URL(`../dist/${path}`, import.meta.url).href);
  writeFileSync(
    child,
    `import { spyOnGit } from ${dist("braids/gitio.js")};
import { handoffCommand } from ${dist("commands/handoff.js")};
import { logEntry } from ${dist("commands/logs.js")};
const [root, last, command, ...args] = process.argv.slice(2);
spyOnGit((git) => {
  if (git[0] === last) process.exit(7);
});
process.stdout.write(command === "handoff" ? handoffCommand(root, args, root, {}) : logEntry(root, root, args, {}));
`,
  );
  /** Runs the command in a process that ends right before its first `git <last>`. */
  const ends = (root: string, last: string, ...command: string[]): void => {
    const r = spawnSync(process.execPath, [child, root, last, ...command], { cwd: root, encoding: "utf8", input: "piped text\n" });
    assert.equal(r.status, 7, `${r.stdout}${r.stderr}`);
  };
  const kept = (root: string, count: number): void => {
    assert.equal(unsent(root).length, count);
    for (const name of unsent(root)) {
      assert.equal(readFileSync(join(root, ".braid", "unsent", name), "utf8"), "piped text\n");
    }
  };
  const w = world();
  ends(w.root, "push", "handoff", "0002", "--file", "-");
  kept(w.root, 1);
  assert.equal(git(w.root, "ls-remote", w.remote, `refs/heads/${Rec.REQUESTS_BRANCH}`), "", "nothing was sent");
  const { root } = (await handedOver("0002")).w;
  ends(root, "fetch", "log", "0002", "--checkpoint", "--file", "-");
  kept(root, 1);
  ends(root, "push", "log", "0002", "-", "--checkpoint");
  kept(root, 2);
});

test("a text is kept only until it is safe: sent, committed offline, or staged in the item's log", async () => {
  const { root } = (await handedOver("0002")).w;
  /** What the command said, and how many texts were kept while it ran. */
  const during = (run: () => string): [string, number] => {
    let most = 0;
    Gitio.spyOnGit(() => void (most = Math.max(most, unsent(root).length)));
    try {
      return [run(), most];
    } finally {
      Gitio.spyOnGit(undefined);
    }
  };
  const safe = (run: () => string, said: RegExp, count = 1): void => {
    const [out, most] = during(run);
    assert.match(out, said);
    assert.equal(most, count);
    assert.deepEqual(unsent(root), []);
  };
  safe(() => write(root, "0002", "text\n"), /^Hand-off of 0002: .*, pushed\)\n$/);
  safe(() => logEntry(root, root, ["0002", "Done: x.", "--checkpoint"], {}), /^Checkpoint of 0002: .*, pushed\)\n/);
  safe(() => logEntry(root, root, ["0001", "Done: x.", "--checkpoint"], {}), /^Logged 0001: .*\(staged, not committed\)\n$/);
  safe(() => logEntry(root, root, ["0001", "Found: x"], {}), /^Logged 0001: /, 0);
  git(root, "remote", "set-url", "origin", join(root, "no-such-remote"));
  safe(() => write(root, "0002", "text\n"), /^Hand-off of 0002: .*, not pushed\)\nwarning: /);
  // An entry that is in the log needs no copy, though the command fails after it.
  assert.throws(() => logEntry(root, root, ["0001", "Done: y.", "--checkpoint", "--commit"], {}), (error: Error) => /^committed \S+ locally, but the push failed/.test(error.message) && !error.message.includes("kept"));
  assert.deepEqual(unsent(root), []);
  writeFileSync(join(root, "other.txt"), "x\n");
  git(root, "add", "other.txt");
  assert.throws(() => logEntry(root, root, ["0001", "Done: z.", "--checkpoint", "--commit"], {}), /other changes are staged [^]*The text is kept in .+ send it with: braid log 0001 --checkpoint --commit --file /);
  assert.equal(unsent(root).length, 1);
});

test("a kept file that can't be removed is only a warning, and a text that can't be kept is still sent", () => {
  const a = world().root;
  // The kept file becomes a folder during the write, so removing the file fails.
  Gitio.spyOnGit((args: readonly string[]) => {
    for (const name of args[0] === "push" ? unsent(a) : []) {
      rmSync(join(a, ".braid", "unsent", name));
      mkdirSync(join(a, ".braid", "unsent", name));
    }
  });
  try {
    assert.match(write(a, "0002", "text\n"), /^Hand-off of 0002: .*, pushed\)\nwarning: the text is saved, but its copy \S.* can't be removed \(.+\)\n$/);
  } finally {
    Gitio.spyOnGit(undefined);
  }
  const b = world().root;
  mkdirSync(join(b, ".braid"), { recursive: true });
  writeFileSync(join(b, ".braid", "unsent"), "a file where the folder goes\n");
  assert.match(write(b, "0002", "text\n"), /^Hand-off of 0002: .*, pushed\)\n$/);
  assert.throws(() => write(b, "0002", "Ask Robinvale\n"), /Robinvale[^]*The text could not be kept in a local file either \(.+\)$/);
});

test("a text whose copy can't be written whole, as on a full disk, leaves no part of it behind and is still sent", () => {
  const { root } = world();
  const real = fs.writeFileSync;
  fs.writeFileSync = ((file: Parameters<typeof real>[0], data: Parameters<typeof real>[1], options: Parameters<typeof real>[2]) => {
    if (typeof file !== "number" && !String(file).includes("unsent")) {
      return real(file, data, options);
    }
    real(file, "par", options);
    throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
  }) as typeof fs.writeFileSync;
  syncBuiltinESMExports();
  try {
    assert.match(write(root, "0002", "text\n"), /^Hand-off of 0002: .*, pushed\)\n$/);
    assert.deepEqual(unsent(root), []);
    assert.throws(() => write(root, "0002", "Ask Robinvale\n"), /could not be kept in a local file either \(ENOSPC: no space left on device\)$/);
    assert.deepEqual(unsent(root), []);
  } finally {
    fs.writeFileSync = real;
    syncBuiltinESMExports();
  }
});

test("braid log --checkpoint for an item that isn't here keeps the piped text and says where", () => {
  const { root } = world();
  const cli = (...args: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL("../dist/cli.js", import.meta.url)), ...args], { cwd: root, encoding: "utf8", input: "piped text\n" });
  const r = cli("log", "0099", "--checkpoint", "--file", "-");
  assert.equal(r.status, 1, r.stderr);
  const [, kept = "", again = ""] = /^error: no braid 0099\. The text is kept in (.+?); fix it there and send it with: braid log <id> --checkpoint --file "(.+)"\s*$/.exec(r.stderr) ?? assert.fail(r.stderr);
  assert.equal(again, kept);
  assert.equal(readFileSync(kept, "utf8"), "piped text\n");
  assert.throws(() => logEntry(root, root, ["0001/Z", "text", "--checkpoint"], {}), /^\S*Error: no strand 0001\/Z\. The text is kept in /);
  assert.equal(unsent(root).length, 2);
  // Nothing to keep: a plain entry, as before, and a checkpoint without a text.
  assert.throws(() => logEntry(root, root, ["0099", "text"], {}), /no braid 0099$/);
  assert.throws(() => logEntry(root, root, ["0099", "--checkpoint"], {}), /no braid 0099$/);
  assert.equal(unsent(root).length, 2);
});
