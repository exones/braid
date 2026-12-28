import "./git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { git, load, scratch, world } from "./done-fixtures.ts";
import { CO3, PM, type FakeT3 } from "./moves-t3.ts";
import { saved, until, type World } from "./outgoing.ts";

export * from "./moves-t3.ts";

// What the tests of the moves, Hold and Go as clicks (0204/C) share: two programmes with a line, their agents in a fake T3, a board over
// them with its hold texts, and the PM's own changes from the other computer (the clone `worker`).

/* eslint-disable @typescript-eslint/no-explicit-any */
const PlanX: any = await load("../../dist/braids/plan.js");
const Board: any = await load("../../dist/commands/board.js");
const Feed: any = await load("../../dist/board/feed.js");
const PlanQueue: any = await load("../../dist/braids/planqueue.js");
const Holds: any = await load("../../dist/braids/holds.js");
const HoldRecord: any = await load("../../dist/braids/holdrecord.js");
const Switch: any = await load("../../dist/board/switch.js");
const Pauses: any = await load("../../dist/braids/pauses.js");
const Life: any = await load("../../dist/braids/lifecycle.js");
const Requests: any = await load("../../dist/braids/requests.js");
const { steerer }: any = await load("../../dist/board/steerer.js");

const T0 = "2026-12-20T09:00:00.000Z";

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const plan = (slug: string, rows: readonly string[]) =>
  ["---", `programme: ${slug}`, `title: ${slug}`, "goal: G", `thread: ${PM}`, "limit: 2", "state: running", "hold:", "next: n", "digest: d", "rows:", ...rows.map((r, i) => `  - P${i + 1} | ${r} | T | ${r === "0001" ? "running" : "planned"}`), "---", "", "# x", ""].join("\n");

/** pm/demo runs 0001 (its coordinator works) with 0003, 0004 and 0006 planned; pm/side has 0007 and 0008; 0005 is in no programme. */
export function moves(line: readonly string[] = []): World {
  const w = world();
  for (const n of ["0003", "0004", "0005", "0006", "0007", "0008"]) {
    put(w.root, `braids/${n}-x/brief.md`, brief(n, "Planned"));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  git(w.root, "push", "-q", "origin", "HEAD:main", "HEAD:braid/0001-alpha");
  git(w.worker, "fetch", "-q", "origin");
  for (const [slug, rows] of [["demo", ["0001", "0003", "0004", "0006"]], ["side", ["0007", "0008"]]] as const) {
    git(w.worker, "checkout", "-q", "-B", `pm/${slug}`, "origin/main");
    put(w.worker, `pm/${slug}.md`, plan(slug, rows));
    git(w.worker, "add", "-A");
    git(w.worker, "commit", "-q", "-m", "docs(pm): plan");
    git(w.worker, "push", "-q", "-u", "origin", `pm/${slug}`);
  }
  git(w.worker, "checkout", "-q", "--detach", "origin/main");
  // A record to start from, so that every test's first write is on a branch both computers have.
  Life.recordEvent(w.root, "0001", { kind: "started", at: T0, thread: null });
  if (line.length > 0) {
    pmLine(w, "demo", line);
  }
  git(w.root, "fetch", "-q", "origin");
  return w;
}

/** The plan of a programme on origin. */
export const planOf = (w: World, slug = "demo"): any => PlanX.parsePlan(w.show(`pm/${slug}`, `pm/${slug}.md`), `pm/${slug}.md`);
export const lineOf = (w: World, slug = "demo"): string[] => planOf(w, slug).queue.map((e: any) => e.braid ?? e.row);
/** The PM changes the line from its own computer. */
export function pmLine(w: World, slug: string, line: readonly string[]): void {
  PlanQueue.editQueue(w.worker, slug, () => ({ queue: line.map((braid) => ({ braid, since: T0 })), message: "the PM's line" }));
}
/** The PM holds a braid, or releases it, from its own computer. */
export const pmHold = async (w: World, braid: string): Promise<void> => {
  await HoldRecord.primeHolds(w.worker);
  Holds.holdBraid(w.worker, braid, { words: "the PM's hold", who: "pm", waitsFor: null, thread: "", at: new Date() });
};
export const pmGo = async (w: World, braid: string): Promise<void> => {
  git(w.worker, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
  await HoldRecord.primeHolds(w.worker);
  assert.notEqual(Holds.goBraid(w.worker, braid), null, `${braid} was held`);
};
/** The user, or the coordinator in `thread`, holds a braid here, before the board runs. */
export const heldHere = async (w: World, braid: string, thread = ""): Promise<void> => {
  await HoldRecord.primeHolds(w.root);
  Holds.holdBraid(w.root, braid, { words: "first", who: thread === "" ? "user" : "coordinator", waitsFor: null, thread, at: new Date() });
};
export const programmeHeld = (w: World, slug: string): void =>
  void PlanQueue.editHold(w.worker, slug, (p: any) => ({ hold: PlanX.parsePlan(plan(slug, ["0001"]).replace("hold:", `hold: ${new Date().toISOString()} | user | freeze |`), "pm/x.md").hold, queue: p.queue, message: "held" }));
/** The user holds a programme here, before the board runs: this computer tells its agents. */
export const programmeHeldHere = async (w: World, slug: string): Promise<void> => {
  await HoldRecord.primeHolds(w.root);
  Switch.holdProgramme(w.root, slug, { words: "first", who: "user", waitsFor: null, thread: "", at: new Date() }, { gh: () => ({ status: 0, stdout: "[]", stderr: "" }) });
};
export const waits = (w: World, braid: string): void =>
  void Requests.openRequest(w.root, { id: braid, kind: "question", text: "the PM's go", at: T0, thread: CO3, to: "self", doneWhen: Requests.QUEUE_OPEN, queue: { for: "pm", until: null } });
export const waiting = (w: World): string[] => Requests.loadRequests(w.root).filter((r: any) => r.state === "open").map((r: any) => r.id);

/** The braids held by a hold of their own on origin's record, as the other computer reads it. */
export async function heldThere(w: World): Promise<string[]> {
  git(w.worker, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
  await HoldRecord.primeHolds(w.worker);
  return [...(Pauses.knownPauses(w.worker).pauses ?? [])].filter((p: any) => p.reason === "hold").map((p: any) => p.braid).sort();
}
export const lastEvent = (w: World, braid: string): string | undefined => {
  git(w.worker, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
  return Life.loadLifecycle(w.worker).get(braid)?.events.at(-1)?.kind;
};
/** `<click> <step>` of every commit of a click on origin, on the plans' branches and the record. */
export const stepsOnOrigin = (w: World): string[] =>
  git(w.root, "--git-dir", w.remote, "log", "--reverse", "--format=%B", "--glob=refs/heads/pm/*", "--glob=refs/heads/braid-record[s]")
    .split(/\r?\n/)
    .flatMap((l) => (l.startsWith("Braid-Click: ") ? [l.slice("Braid-Click: ".length)] : []))
    .sort();

/** A board over `w`: its sources and its hold texts, read again whenever its list asks. `pause: false`: `--no-pause`. */
export function board(w: World, t3: FakeT3, o: { readonly pause?: boolean; readonly waits?: readonly number[]; readonly now?: () => Date; readonly heardMs?: number } = {}) {
  const src = Board.repoSources(w.root, w.opts.gh, t3.run, undefined, undefined, undefined, undefined, { waits: o.waits ?? [150], log: () => {}, ...(o.now === undefined ? {} : { now: o.now }), ...(o.heardMs === undefined ? {} : { heardMs: o.heardMs }) });
  let good: any;
  let reading: Promise<void> = Promise.resolve();
  const steer = o.pause === false ? null : steerer({ t3: t3.run, caches: mkdtempSync(join(scratch, "caches-")), home: mkdtempSync(join(scratch, "home-")), warn: () => {} });
  if (steer !== null) {
    src.steered(() => steer.poke());
  }
  const read = (): Promise<void> => {
    reading = reading.then(async () => {
      const began = Date.now();
      const snap = await Feed.readSnapshot(src, false);
      assert.equal(snap.ok, true, snap.error);
      good = Object.assign(snap, { began });
      steer?.observe({ name: "proj", root: w.root, repo: "proj", folder: () => w.root }, good);
    });
    return reading;
  };
  let asked = 0;
  return {
    src,
    read,
    /** The board as the page gets it: the last read with the clicks on their way. */
    shown: (): any => src.outgoing.over(good).board,
    card: (id: string): any => src.outgoing.over(good).board.braids.find((c: any) => c.id === id),
    rows: (): any[] => src.outgoing.rows(good),
    run: () => src.outgoing.start({ changed: () => {}, refresh: () => void (asked++ < 400 && read()), good: () => good }),
    click: (name: string, body: object, id: string): Promise<any> => Promise.resolve(src.action(name)({ project: "x", ...body, click: id })),
    stop: async (): Promise<void> => {
      await src.outgoing.stop();
      await reading;
      await steer?.idle();
    },
  };
}

/** Until every click is out, or came back. */
export const done = (w: World, b: ReturnType<typeof board>): Promise<void> => until(`every click is out or refused: ${JSON.stringify(b.rows())}`, () => saved(w).length === 0 || b.rows().every((r) => r.state === "refused"));

/** Takes a lock of `.braid/`, as another braid on this computer; it stays fresh until it is let go. */
export function lock(w: World, name: string): () => void {
  const file = join(w.root, ".braid", `${name}.lock`);
  writeFileSync(file, "another braid");
  const keep = setInterval(() => existsSync(file) && utimesSync(file, new Date(), new Date()), 2000);
  return () => {
    clearInterval(keep);
    if (existsSync(file) && readFileSync(file, "utf8") === "another braid") {
      rmSync(file, { force: true });
    }
  };
}
