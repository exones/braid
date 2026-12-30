// What each alarm is and who can act on it (0205/B): the pieces the derivation (src/board/model.ts, programme.ts) hands to the climb
// (src/board/climb.ts). Pure.
import { planRuns } from "../braids/sprinters.js";
import { cardLine, type Agent, type Fault } from "./climb.js";
import type { Signals } from "./model.js";
import type { T3 } from "./t3.js";
import { pmThreadOf } from "./waits.js";

/** The clock's keys beside a stall's first-seen time: when its coordinator (a programme's: its PM) was nudged, and when the PM was told it went on. */
export const nudgedKey = (id: string): string => `${id} stalled nudged`;
export const escalatedKey = (id: string): string => `${id} stalled escalated`;

/** `0123-A-checks`: the alarm of `what` on an item or programme, the same until that fault ends. */
export const alarmName = (who: string, what: string): string => `${who.replaceAll("/", "-")}-${what}`;

/** Whether a thread can be told: null for one that is archived, or whose last run failed on a usage limit (only the resume reaches it). */
export const reachable = (thread: string | undefined, t3: T3, sig: Pick<Signals, "failures">): string | null =>
  thread === undefined || t3.states?.get(thread) === "archived" || sig.failures?.get(thread)?.kind === "limit" ? null : thread;

/** The agents of a braid in the order they hear of a fault; undefined while T3 can't say which threads there are. */
export function agentsOf(number: string, sig: Signals, t3: T3): readonly Agent[] | undefined {
  if (t3.status.state !== "ok" || t3.unasked?.has(number) === true) {
    return undefined;
  }
  const coordinator = t3.coordinators?.get(number) ?? t3.idleCoordinators?.get(number);
  const pm = pmThreadOf(number, sig.plans);
  return [
    { role: "coordinator", thread: reachable(coordinator?.id, t3, sig) },
    ...(pm === null ? [] : [{ role: "pm" as const, thread: reachable(t3.states?.has(pm) === true ? pm : undefined, t3, sig) }]),
  ];
}

/** Whether a running programme's line lost braid `number` to `braid unqueue`, with no go since: it waits for the PM, not for its coordinator. */
export const takenOut = (number: string, sig: Pick<Signals, "plans">): boolean => (sig.plans ?? []).some((p) => planRuns(p.plan) && p.unqueued?.includes(number) === true);

/** The card's line of an alarm; nothing while the clock can't say how far it has come. */
export function toldLine(sig: Signals, fault: Fault | undefined): { readonly told?: string } {
  const at = fault === undefined ? null : (sig.climb?.(fault) ?? null);
  const line = fault === undefined || at === null ? undefined : cardLine(fault, at, sig.now);
  return line === undefined ? {} : { told: line };
}
