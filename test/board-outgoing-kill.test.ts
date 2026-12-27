import "./support/git-pin.ts";
// 0204/A: a board killed at any step of an outgoing click. The board is a process of its own and is really killed; the next one, started over
// the same repository, ends with the click once on the record, for the other computer too.
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, scratch, world } from "./support/done-fixtures.ts";
import { ask, clickId, endingsOf, fileOf, hook, offline, onOrigin, recordOf, saved, until, type World } from "./support/outgoing.ts";

const running = new Set<ChildProcess>();
after(() => running.forEach((c) => c.kill("SIGKILL")));

interface Process {
  answer(handle: string, text: string, n: number): Promise<void>;
  kill(): Promise<void>;
}

/** Starts a board process over `w`; the locks its killed predecessor left are made old, as they are half a minute later. */
async function start(w: World, dir: string): Promise<Process> {
  for (const lock of ["requests.lock", "outgoing.lock", "outgoing-edit.lock"]) {
    const file = join(w.root, ".braid", lock);
    if (existsSync(file)) {
      const old = new Date(statSync(file).mtimeMs - 60_000);
      utimesSync(file, old, old);
    }
  }
  const child = spawn(process.execPath, [fileURLToPath(new URL("./support/outgoing-board.ts", import.meta.url)), w.root, dir], { stdio: ["ignore", "pipe", "pipe"] });
  running.add(child);
  const ended = new Promise<void>((done) => child.once("exit", () => done()));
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
    answer: async (handle, text, n) => {
      const r = await fetch(`${url}api/action/answer`, { method: "POST", headers: { "content-type": "application/json", "x-braid-token": token }, body: JSON.stringify({ handle, text, id: clickId(n) }) });
      assert.deepEqual([r.status, await r.json()], [200, { ok: true, saved: clickId(n) }]);
    },
    kill: async () => {
      child.kill("SIGKILL");
      await ended;
      running.delete(child);
    },
  };
}

/** One kill: `arm` sets where the first board stops, `reached` when it is there, `then` what its git children and the network do after it. */
interface Case {
  readonly name: string;
  arm(w: World, dir: string): { readonly reached: (w: World, code: string) => boolean; readonly then: () => void };
  /** How often the agent may have been told. */
  readonly told?: number;
}
const cases: Case[] = [
  {
    name: "after the save",
    arm: (w) => {
      const lock = join(w.root, ".braid", "outgoing.lock");
      writeFileSync(lock, "another board");
      return { reached: () => saved(w).length === 1 && fileOf(w).tries === 0, then: () => rmSync(lock) };
    },
  },
  {
    name: "during the write, before anything is recorded",
    arm: (w) => {
      const h = hook(w, "pre-push");
      return { reached: () => existsSync(h.at), then: () => (h.end(1), h.remove()) };
    },
  },
  {
    name: "after the commit on this computer, offline",
    arm: (w, dir) => {
      const online = offline(w);
      writeFileSync(join(dir, "t3.mode"), "before");
      return { reached: (_w, code) => recordOf(w.root, code).state === "answered" && existsSync(join(dir, "t3.at")), then: () => (online(), rmSync(join(dir, "t3.mode"))) };
    },
  },
  {
    name: "during the push, which then doesn't arrive",
    arm: (w) => {
      const h = hook(w, "pre-receive");
      return { reached: () => existsSync(h.at), then: () => (h.end(1), h.remove()) };
    },
  },
  {
    name: "during the push, which arrives without it",
    arm: (w) => {
      const h = hook(w, "pre-receive");
      return { reached: () => existsSync(h.at), then: () => h.end(0) };
    },
  },
  {
    name: "after the push, before it knew",
    arm: (w) => {
      const h = hook(w, "post-receive");
      return { reached: () => existsSync(h.at), then: () => h.end(0) };
    },
  },
  {
    name: "after the send and before its mark",
    arm: (_w, dir) => {
      writeFileSync(join(dir, "t3.mode"), "after");
      return { reached: () => existsSync(join(dir, "t3.at")), then: () => rmSync(join(dir, "t3.mode")) };
    },
    // T3 took the message and nothing says so: it is told again, as an agent told twice loses nothing and one never told does.
    told: 2,
  },
];

for (const c of cases) {
  test(`the board is killed ${c.name}: the click is once on the record`, async () => {
    const w = world();
    const dir = mkdtempSync(join(scratch, "board-"));
    const q = ask(w, "When?");
    const first = await start(w, dir);
    const at = c.arm(w, dir);
    await first.answer(q.handle, "a", 1);
    const made = fileOf(w).at;
    await until("the board is where it is killed", () => at.reached(w, q.code));
    await first.kill();
    assert.equal(saved(w).length, 1, "the click is still on the list");
    at.then();
    const second = await start(w, dir);
    try {
      await until("the list is empty", () => saved(w).length === 0);
    } catch (error) {
      assert.fail(`${error instanceof Error ? error.message : String(error)}: ${JSON.stringify(fileOf(w))}`);
    } finally {
      await second.kill();
    }
    assert.deepEqual(onOrigin(w), [clickId(1)]);
    assert.deepEqual(endingsOf(w.worker, q.code).map((e) => [e.at, e.text]), [[made, "A. Now"]]);
    git(w.root, "merge-base", "--is-ancestor", "braid-records", "refs/remotes/origin/braid-records");
    assert.equal(readFileSync(join(dir, "sent.log"), "utf8").trim().split("\n").length, c.told ?? 1);
  });
}
