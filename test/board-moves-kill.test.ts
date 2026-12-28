import "./support/git-pin.ts";
// 0204/C: a board killed between the writes of a move, a Hold or a Release, or before its texts. The board is a process of its own and is
// really killed; the next one goes on after the last write made: each step is once on origin, and the agents hear each thing in order.
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, scratch } from "./support/done-fixtures.ts";
import { clickId, fileOf, saved, until, type World } from "./support/outgoing.ts";
import { CO, CO3, heldHere, heldThere, lastEvent, lineOf, lock, moves, planOf, PM, programmeHeldHere, stepsOnOrigin, waiting, waits } from "./support/moves.ts";

const running = new Set<ChildProcess>();
after(() => running.forEach((c) => c.kill("SIGKILL")));

/** Starts a board process over `w` with its agents and its hold texts; the locks its killed predecessor left are made old, as they are half a minute later. */
async function start(w: World, dir: string) {
  for (const name of readdirSync(join(w.root, ".braid")).filter((n) => n.endsWith(".lock"))) {
    const file = join(w.root, ".braid", name);
    const old = new Date(statSync(file).mtimeMs - 60_000);
    utimesSync(file, old, old);
  }
  const child = spawn(process.execPath, [fileURLToPath(new URL("./support/moves-board.ts", import.meta.url)), w.root, dir], { stdio: ["ignore", "pipe", "pipe"] });
  running.add(child);
  const ended = new Promise<void>((end) => child.once("exit", () => end()));
  let out = "";
  let err = "";
  child.stdout.on("data", (c: Buffer) => (out += c.toString()));
  child.stderr.on("data", (c: Buffer) => (err += c.toString()));
  await until("the board process listens", () => {
    assert.equal(child.exitCode, null, err);
    return out.includes("\n");
  });
  const { url, token } = JSON.parse(out) as { url: string; token: string };
  return {
    log: () => err,
    click: async (name: string, body: object, n: number) => {
      const r = await fetch(`${url}api/action/${name}`, { method: "POST", headers: { "content-type": "application/json", "x-braid-token": token }, body: JSON.stringify({ ...body, click: clickId(n) }) });
      assert.deepEqual([r.status, await r.json()], [200, { ok: true, saved: clickId(n) }]);
    },
    kill: async () => {
      child.kill("SIGKILL");
      await ended;
      running.delete(child);
    },
  };
}

interface Case {
  readonly name: string;
  readonly line?: readonly string[];
  readonly prepare?: (w: World) => unknown;
  /** Who is told of the hold there is before the click. */
  readonly holds?: readonly string[];
  readonly noPause?: true;
  readonly action: string;
  readonly body: object;
  /** Where the first board is stopped: `line`: before its write to pm/demo arrives; `record`: after that and before the record's; `texts` and `told`: before and after the first text is sent. */
  readonly at: "saved" | "line" | "record" | "texts" | "told";
  /** The steps on origin when it was killed, and in the end. */
  readonly then: readonly string[];
  readonly steps: readonly string[];
  readonly end: (w: World, sent: readonly (readonly [string, string])[]) => unknown;
}
const kinds = (sent: readonly (readonly [string, string])[], thread: string): string[] => sent.filter(([t]) => t === thread).map(([, text]) => /^(Hold|Go) from/.exec(text)?.[1] ?? text);
const started = (w: World): Promise<void> => heldHere(w, "0001");
const cases: readonly Case[] = [
  { name: "a Queue, before anything began", line: ["0003"], action: "queue", body: { id: "0004", at: 1 }, at: "saved", then: [], steps: ["line"], end: (w) => assert.deepEqual(lineOf(w), ["0004", "0003"]) },
  { name: "a Queue, before its write", line: ["0003"], action: "queue", body: { id: "0004", at: 1 }, at: "line", then: [], steps: ["line"], end: (w) => assert.deepEqual(lineOf(w), ["0004", "0003"]) },
  // Without the click's id on the release, the second try finds 0001 in the line and still held, or not held at all.
  { name: "a Release, between its place in the line and the release", line: ["0004"], prepare: started, holds: [CO, PM], action: "go", body: { braid: "0001" }, at: "record", then: ["line"], steps: ["line", "release"], end: async (w, sent) => {
    assert.deepEqual([lineOf(w), await heldThere(w)], [["0001", "0004"], []]);
    assert.deepEqual(kinds(sent, CO), ["Hold", "Go"]);
  } },
  { name: "a Release, after it was released and before anyone is told", line: ["0004"], prepare: started, holds: [CO, PM], action: "go", body: { braid: "0001" }, at: "texts", then: ["line", "release"], steps: ["line", "release"], end: async (w, sent) => {
    assert.deepEqual([lineOf(w), await heldThere(w)], [["0001", "0004"], []]);
    assert.deepEqual(kinds(sent, CO), ["Hold", "Go"]);
  } },
  // Nobody told the coordinator of a hold it recorded itself, nor, on a board that sends no hold texts, of any: the go is still for it.
  { name: "a Release of a hold the coordinator recorded, before anyone is told", prepare: (w) => heldHere(w, "0001", CO), holds: [PM], action: "go", body: { braid: "0001" }, at: "texts", then: ["line", "release"], steps: ["line", "release"], end: (_w, sent) => assert.deepEqual([kinds(sent, CO), sent.filter(([t]) => t === PM).length], [["Go"], 2]) },
  { name: "a Release on a board with --no-pause, before anyone is told", noPause: true, prepare: started, action: "go", body: { braid: "0001" }, at: "texts", then: ["line", "release"], steps: ["line", "release"], end: (_w, sent) => assert.deepEqual([kinds(sent, CO), sent.filter(([t]) => t === PM).length], [["Go"], 1]) },
  { name: "a programme's Release on a board with --no-pause, before anyone is told", noPause: true, line: ["0003"], prepare: (w) => programmeHeldHere(w, "demo"), action: "go", body: { programme: "demo" }, at: "texts", then: ["release"], steps: ["release"], end: (_w, sent) => assert.deepEqual([kinds(sent, CO), kinds(sent, CO3), sent.some(([t]) => t === PM)], [["Go"], ["Go"], true]) },
  { name: "a Queue from Held, between the line and the release", line: ["0003"], prepare: (w) => heldHere(w, "0004"), action: "queue", body: { id: "0004", release: true, at: 1 }, at: "record", then: ["line"], steps: ["line", "release"], end: async (w) => assert.deepEqual([lineOf(w), await heldThere(w)], [["0004", "0003"], []]) },
  { name: "a To backlog from Held, between the record and the line", line: ["0004"], prepare: (w) => heldHere(w, "0004"), action: "backlog", body: { id: "0004", release: true }, at: "line", then: ["backlog"], steps: ["backlog", "line", "release"], end: async (w) => assert.deepEqual([lineOf(w), await heldThere(w), lastEvent(w, "0004")], [[], [], "backlog"]) },
  { name: "a Hold of a braid, before anyone is told", action: "hold", body: { braid: "0001", words: "freeze" }, at: "texts", then: ["hold"], steps: ["hold"], end: async (w, sent) => {
    assert.deepEqual(await heldThere(w), ["0001"]);
    assert.deepEqual([kinds(sent, CO), sent.filter(([t]) => t === PM).length], [["Hold"], 1]);
  } },
  // The line of a held programme lifts the old wait of a braid in it: its second write, on the record.
  { name: "a programme's Hold, between its two writes", line: ["0003"], prepare: (w) => waits(w, "0003"), action: "hold", body: { programme: "demo", words: "freeze" }, at: "record", then: ["hold"], steps: ["hold", "more"], end: (w, sent) => {
    assert.match(planOf(w).hold?.words, /^freeze/);
    assert.deepEqual(waiting(w), []);
    assert.deepEqual([kinds(sent, CO), kinds(sent, CO3)], [["Hold"], ["Hold"]]);
  } },
  { name: "a programme's Release, before anyone is told", line: ["0003"], prepare: (w) => programmeHeldHere(w, "demo"), holds: [CO, PM], action: "go", body: { programme: "demo", first: "0004" }, at: "texts", then: ["release"], steps: ["release"], end: (w, sent) => {
    assert.deepEqual([planOf(w).hold, lineOf(w)], [null, ["0004", "0003"]]);
    assert.deepEqual([kinds(sent, CO), kinds(sent, CO3)], [["Hold", "Go"], ["Hold", "Go"]]);
  } },
];

for (const c of cases) {
  test(`the board is killed: ${c.name}`, async () => {
    const w = moves(c.line);
    await c.prepare?.(w);
    git(w.root, "fetch", "-q", "origin");
    git(w.root, "push", "-q", "origin", "braid-records");
    const dir = mkdtempSync(join(scratch, "board-"));
    if (c.noPause === true) {
      writeFileSync(join(dir, "no-pause"), "");
    }
    const first = await start(w, dir);
    const steps = (): string[] => stepsOnOrigin(w).map((l) => l.replace(`${clickId(1)} `, ""));
    const log = join(dir, "sent.log");
    if (c.holds !== undefined) {
      await until("the hold before is told", () => existsSync(log) && c.holds?.every((t) => readFileSync(log, "utf8").includes(t)));
    }
    let free = (): void => {};
    let there = (): boolean => existsSync(join(dir, "t3.at"));
    if (c.at === "saved") {
      free = lock(w, "outgoing");
      there = () => saved(w).length === 1 && fileOf(w).tries === 0;
    } else if (c.at === "record") {
      free = lock(w, "requests");
      there = () => steps().length === c.then.length;
    } else if (c.at === "line") {
      free = lock(w, "pm-demo.lock");
      there = () => fileOf(w).tries > 0 && steps().length === c.then.length;
    } else {
      writeFileSync(join(dir, "t3.mode"), c.at === "texts" ? "before" : "after");
    }
    await first.click(c.action, c.body, 1);
    await until(`the board is where it is killed: ${first.log()}`, there);
    await first.kill();
    assert.deepEqual(steps(), c.then, "what was written when it was killed");
    assert.equal(saved(w).length, 1, "the click is still on the list");
    free();
    rmSync(join(dir, "t3.mode"), { force: true });
    const second = await start(w, dir);
    try {
      await until("the list is empty", () => saved(w).length === 0);
    } catch (error) {
      assert.fail(`${error instanceof Error ? error.message : String(error)}: ${JSON.stringify(fileOf(w))} ${second.log()}`);
    } finally {
      await second.kill();
    }
    assert.deepEqual(steps(), c.steps);
    await c.end(w, existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l) as [string, string]) : []);
  });
}
