// The outgoing list with a Start and a Merge over a fake T3, for the tests of 0204/D.
import type { Fake } from "./launch-t3.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string): Promise<any> => import(new URL(path, import.meta.url).href);

/** A read of the board as `done` needs it: the coordinators that run and the PRs. */
export const read = (o: { running?: readonly string[]; idle?: readonly (readonly [string, string])[]; prs?: readonly { number: number; state: string }[] } = {}): any => ({
  began: Date.now(),
  t3: { status: { state: "ok" }, coordinators: new Map((o.running ?? []).map((id) => [id, {}])), idleCoordinators: new Map((o.idle ?? []).map(([id, thread]) => [id, { id: thread }])) },
  github: { status: { state: "ok" }, prs: new Map((o.prs ?? []).map((p) => [String(p.number), p])) },
  board: { braids: [], questions: [] },
  sig: {},
});

export interface Rig {
  readonly list: any;
  /** The read the runner sees; a test changes it. */
  good: () => any;
  show: (next: any) => void;
  readonly lines: string[];
}

const EXPECTED = { main: "main", expected: { provider: "Claude_Everix", model: "claude-opus-5-6" } };

/** `merge`: what the checks of a Merge give, run right before the send; `check`: what the start checks do (may throw). */
export async function startClick(root: string, t3: Fake, o: { check?: () => void | Promise<void>; merge?: (body: any) => Promise<any>; lookUp?: boolean } = {}): Promise<Rig> {
  const { outgoing } = await load("../../dist/board/outgoing.js");
  const { startKind, mergeKind } = await load("../../dist/board/launch-clicks.js");
  const { coordinatorWarning } = await load("../../dist/board/model.js");
  let good = read();
  const lines: string[] = [];
  const launch = async (plan: { id: string; branch: string }) => {
    const out = await t3.run(root, ["thread", "start", "proj", "-", "--title", `coordinator ${plan.id}`, "--branch", plan.branch]);
    if (out.status !== 0) {
      // As the board's `launch`: no reply means it may have launched, and no `t3` at all that it didn't.
      const missing = /ENOENT/.test((out as { error?: Error }).error?.message ?? "");
      return out.status === null && !missing ? { state: "lost" } : { state: "refused", why: out.stderr };
    }
    const thread = JSON.parse(out.stdout).threadId;
    return { state: "sent", thread, link: null, warning: coordinatorWarning({ provider: "Claude_Everix", model: "other-model" }, EXPECTED) };
  };
  const start = startKind({
    ask: async (body: { id: string }) => {
      await o.check?.();
      return { id: body.id, base: "origin/main", branch: `braid/${body.id}-x`, planned: true, title: "T", ctx: EXPECTED };
    },
    launch,
    context: () => EXPECTED,
    project: () => "proj",
    title: (plan: { id: string }) => `coordinator ${plan.id}`,
    // Switched off, the look-up finds nothing: the known bad case.
    t3: o.lookUp === false ? (r: string, a: readonly string[]) => (a[1] === "list" ? Promise.resolve({ status: 0, stdout: "[]", stderr: "" }) : t3.run(r, a)) : t3.run,
    root,
  });
  const merge = mergeKind({ ask: o.merge ?? (async (body: any) => ({ pr: 12, thread: "co-1", message: `Merge #12 at ${body.head}, from the board.` })), refuse: () => {}, t3: t3.run, root });
  // A Hold that never gets on the record, as offline: saved here only.
  const hold = { checked: (b: any) => b, label: () => "Hold", key: () => "hold", record: () => Promise.reject(new Error("offline")), tell: () => Promise.resolve(null), apply: () => null, recorded: () => false };
  const list = outgoing(root, { start, merge, hold }, { waits: [100], log: (l: string) => void lines.push(l) });
  return { list, good: () => good, show: (next) => (good = next), lines };
}
