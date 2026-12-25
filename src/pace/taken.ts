// What takes a place (0135/C), from one project's snapshot. Pure.
//
// A place is taken by a story or strand from its first worker's launch until its PR is merged, closed or waits only for the user;
// its reviews, fix rounds and CI use the same place, so a worker and its reviewer never count as two. Coordinators, PMs, researchers
// and checkers take none, nor does an item on hold, dropped or back in its programme's line.
import type { Good } from "../board/feed.js";
import type { BraidCard, StrandCard } from "../board/model.js";
import { roleLines, type ModelLine } from "../braids/limits.js";
import type { TakenPlace } from "./places.js";

/** What the count reads of a project's snapshot. */
export type PlaceSource = Pick<Good, "braids" | "github" | "t3" | "board">;

/** Why a snapshot can't be counted; null when it can: agents come from T3, a merged or waiting PR from GitHub. */
export function uncountable(good: Pick<Good, "github" | "t3">): string | null {
  if (good.t3.status.state !== "ok") {
    return "T3 can't be read";
  }
  return good.github.status.state === "ok" || good.github.status.absent === true ? null : "GitHub can't be read";
}

/** Whether the item's open PR waits only for the user: nobody works on it, no check runs, and what is asked is asked of the user. */
const onlyTheUser = (c: BraidCard | StrandCard): boolean =>
  c.pr?.state === "open" && !c.running && c.activity === null && c.lane === "Waiting" && c.need !== null && c.need.verb === "asked" && c.need.kind !== "look";

/**
 * The items of one project that take a place, with the provider their worker runs on. `launched` holds the items with a recorded worker
 * (`braid launch --child`); `lines` are the project's model lines, for a worker T3 gives no provider for.
 */
export function takenIn(project: string, good: PlaceSource, launched: ReadonlySet<string>, lines: readonly ModelLine[]): (TakenPlace & { readonly provider: string | null })[] {
  const labels = new Map(good.braids.flatMap((b) => [[b.number, b.brief.labels] as const, ...b.strands.map((s) => [`${b.number}/${s.letter}`, s.brief.labels] as const)]));
  return good.board.braids.flatMap((b) => {
    // A limit pause (`pause` without `hold`) stops the agents for a while; the work keeps its place.
    if (b.lane === "Done" || b.lane === "Queued" || b.pause?.hold !== undefined || b.heldWith !== undefined || (b.lane === "Held" && (b.pause === null || b.heldFrom === "Queued"))) {
      return [];
    }
    const items: readonly (BraidCard | StrandCard)[] = b.strands.length > 0 ? b.strands : [b];
    return items.flatMap((c) => {
      const worker = (good.t3.threads.get(c.id) ?? []).find((t) => t.role === "worker");
      const idle = (good.t3.idle?.get(c.id) ?? []).find((t) => t.role === "worker");
      const started = worker !== undefined || c.pr?.state === "open" || (c.status === "Working" && (idle !== undefined || launched.has(c.id)));
      const over = c.lane === "Done" || c.pr?.state === "merged" || (c.pr?.state === "closed" && worker === undefined);
      return !started || over || onlyTheUser(c) ? [] : [{ project, id: c.id, provider: worker?.provider ?? idle?.provider ?? workerProvider(lines, labels.get(c.id) ?? []) }];
    });
  });
}

/** The provider `BRAID.md` gives a worker of these labels; the first worker line when none fits; null without one. */
function workerProvider(lines: readonly ModelLine[], labels: readonly string[]): string | null {
  const label = (key: string): string | null => labels.find((l) => l.startsWith(`${key}:`))?.slice(key.length + 1) ?? null;
  const any = lines.find(isWorker)?.instanceId ?? null;
  try {
    return roleLines(lines, "worker", label("tier"), label("kind"))[0]?.instanceId ?? any;
  } catch {
    return any;
  }
}

export const isWorker = (l: Pick<ModelLine, "role">): boolean => l.role === "worker" || l.role.startsWith("worker.");
