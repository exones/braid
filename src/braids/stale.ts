// A Working braid that nothing is moving (0174/B, r2v7): no running thread of any role, the coordinator's included, no
// open PR, and no log entry, commit on its branches or record event for `STALE_MS`. Derived at each read by `braid list
// --open`, `braid status` and the board's card: a marker, not a status or a lane, and never stored.
import type { Github } from "../board/github.js";
import type { T3 } from "../board/t3.js";
import { treeOf } from "./branches.js";
import type { Status } from "./brief.js";
import type { Lifecycle } from "./lifecycle.js";
import type { Braid } from "./store.js";

export const STALE_MS = 24 * 60 * 60_000;

/**
 * When the braid last moved (ms): the newest commit on its branches (`Braid.committed`), log entry of it or a strand,
 * or event of theirs on the record (a braid just started has a branch at an old commit); null with none of them.
 */
export function lastActivity(root: string, braid: Braid, life: ReadonlyMap<string, Lifecycle>): number | null {
  const times = braid.committed === undefined ? [] : [braid.committed * 1000];
  for (const item of [braid, ...braid.strands]) {
    for (const event of life.get(item === braid ? braid.number : item.brief.id)?.events ?? []) {
      // A reserved number is no work on the braid (0191/A).
      if (event.kind !== "reserved") {
        times.push(Date.parse(event.at));
      }
    }
    const tree = treeOf(root, item);
    for (const log of item.logs) {
      for (const m of (tree.read(`${item.folder}/${log}`) ?? "").matchAll(/^## (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})Z/gm)) {
        times.push(Date.parse(`${m[1]}T${m[2]}:00Z`));
      }
    }
  }
  const known = times.filter((t) => !Number.isNaN(t));
  return known.length === 0 ? null : Math.max(...known);
}

/**
 * Whether the braid, reading `status`, is stale at `now`. With GitHub or T3 unread nothing is stale: a PR or a thread
 * can't be ruled out. `last` is read only when nothing else clears the mark.
 */
export function isStale(braid: { readonly number: string; readonly unreadable?: unknown }, status: Status, github: Github, t3: T3, last: () => number | null, now: Date): boolean {
  const n = braid.number;
  const own = (id: string): boolean => id === n || id.startsWith(`${n}/`);
  if (status !== "Working" || braid.unreadable !== undefined || github.status.state !== "ok" || t3.status.state !== "ok") {
    return false;
  }
  if (
    t3.coordinators?.has(n) === true ||
    [...t3.threads].some(([id, threads]) => own(id) && threads.length > 0) ||
    (t3.pmChecks ?? []).some((text) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(text)) ||
    [...github.prs].some(([id, pr]) => own(id) && pr.state === "open") ||
    github.planning?.has(n) === true
  ) {
    return false;
  }
  const at = last();
  return at === null || now.getTime() - at >= STALE_MS;
}
