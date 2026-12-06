// Which programme runs a braid (0134): a row of its plan, as before, or else the launch record of a fast-lane sprinter
// (`braid launch <id> --role sprinter --thread <pm>`, `.braid/reviews.json`) whose PM thread is the `thread` of a plan that is
// neither done nor stopped. A row always wins, in any plan and in any state. The plans are read with their sprinters tied on
// (`tieSprinters`, called by `readPlans` and `readPlansSync`), and every reader asks `tiesBraid` instead of reading the rows.
import type { Plan } from "./plan.js";
import { childRole, type ReviewRecord } from "./reviews.js";
import { BRAID_FOLDER, fsTree, loadItem } from "./store.js";

/** A braid a sprinter of the plan's PM works on, with no row in any plan. */
export interface SprinterLink {
  /** The braid number. */
  readonly braid: string;
  /** The sprinter's thread. */
  readonly thread: string;
  /** The PM's thread the sprinter was launched under. */
  readonly pm: string;
  /** When the launch was recorded, ISO. */
  readonly at: string;
  /** The braid is Done (merged today, its record still kept): it shows in the Sprinters section but is no longer open. */
  readonly done?: true;
}

/** A programme's plan as the readers see it: its slug, the plan, and the sprinter braids tied to it. */
export interface PlanSource {
  readonly slug: string;
  readonly plan: Plan | null;
  /** Braids tied to the plan by a sprinter's launch record (`tieSprinters`); absent: none. */
  readonly sprinters?: readonly SprinterLink[];
}

/** Whether a plan runs: it parsed and is neither done nor stopped. */
export const planRuns = (plan: Plan | null): plan is Plan => plan !== null && plan.state !== "done" && plan.state !== "stopped";

/** The newest sprinter launch record per braid (a story's, with a PM thread); older records without `role` or `pm` tie nothing. */
export function sprinterLinks(records: readonly ReviewRecord[]): Map<string, SprinterLink> {
  const out = new Map<string, SprinterLink>();
  for (const r of records) {
    if (childRole(r) !== "sprinter" || r.pm === undefined || r.pm === "" || !/^\d{4}$/.test(r.id)) {
      continue;
    }
    const had = out.get(r.id);
    if (had === undefined || had.at <= r.at) {
      out.set(r.id, { braid: r.id, thread: r.thread, pm: r.pm, at: r.at });
    }
  }
  return out;
}

/** The plans with each running plan's sprinter braids tied on: a launch record under its thread, for a braid no plan has a row of. */
export function tieSprinters<P extends PlanSource>(plans: readonly P[], records: readonly ReviewRecord[], isDone: (braid: string) => boolean = () => false): P[] {
  const links = [...sprinterLinks(records).values()];
  if (links.length === 0) {
    return [...plans];
  }
  const rowed = new Set(plans.flatMap((p) => (p.plan === null ? [] : p.plan.rows.flatMap((r) => (r.braid === null ? [] : [r.braid])))));
  return plans.map((p) => {
    const thread = planRuns(p.plan) ? p.plan.thread : null;
    const mine = thread === null ? [] : links.filter((l) => l.pm === thread && !rowed.has(l.braid)).map((l) => (isDone(l.braid) ? { ...l, done: true as const } : l));
    return mine.length === 0 ? p : { ...p, sprinters: mine };
  });
}

/** Whether the plan has the braid as a row. */
export const rowOf = (p: PlanSource, braid: string): boolean => p.plan !== null && p.plan.rows.some((r) => r.braid === braid);

/** Whether the plan runs this braid: a row of it, or a sprinter tied on. */
export const tiesBraid = (p: PlanSource, braid: string): boolean => rowOf(p, braid) || (p.sprinters ?? []).some((s) => s.braid === braid);

/** The plan that runs a braid (a row first, then a sprinter); `running`: only a plan neither done nor stopped. */
export function planOfBraid<P extends PlanSource>(braid: string, plans: readonly P[] | undefined, running = false): P | undefined {
  const ok = (p: P) => !running || planRuns(p.plan);
  return (plans ?? []).find((p) => ok(p) && rowOf(p, braid)) ?? (plans ?? []).find((p) => ok(p) && tiesBraid(p, braid));
}

/** The sprinter braids tied to a plan. */
export const sprinterBraids = (p: PlanSource): string[] => (p.sprinters ?? []).map((s) => s.braid);

/** Whether a braid is Done by its stored status in the working tree at `root` (`braids/<number>-<slug>/brief.md`); unreadable: not Done. */
export function storedDone(root: string): (braid: string) => boolean {
  const tree = fsTree(root);
  return (braid) => {
    try {
      const dir = tree.list("braids").find((e) => e.isDir && BRAID_FOLDER.exec(e.name)?.[1] === braid);
      return dir !== undefined && loadItem(tree, `braids/${dir.name}`, braid).brief.status === "Done";
    } catch {
      return false;
    }
  };
}
