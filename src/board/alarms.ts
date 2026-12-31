// What each alarm is and who can act on it (0205/B): the pieces the derivation (src/board/model.ts, programme.ts) hands to the climb
// (src/board/climb.ts). Pure.
import { brokeMark, cardLine, type Agent, type BrokeMark, type Fault } from "./climb.js";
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
  // A PM T3 was asked about and gave no word on isn't gone: nobody is told until it has.
  if (pm !== null && t3.unanswered?.includes(pm) === true) {
    return undefined;
  }
  return [
    { role: "coordinator", thread: reachable(coordinator?.id, t3, sig) },
    ...(pm === null ? [] : [{ role: "pm" as const, thread: reachable(t3.states?.has(pm) === true ? pm : undefined, t3, sig) }]),
  ];
}

/**
 * Whether the alarm `what` of a braid sends nothing and says nothing of who was told: the braid is held or its programme snoozed
 * (`all`), paused for a limit (`paused`), where only the pause's own alarms go on, or a question of it is snoozed or it isn't
 * active (`soft`), where only its merge goes on (0205/F).
 */
export const hushed = (sig: Pick<Signals, "hush">, what: string): boolean => sig.hush !== undefined && !(sig.hush === "paused" && (what === "pause" || what === "resume")) && !(sig.hush === "soft" && what === "merge");

/** The card's line of an alarm and its mark; nothing while the clock can't say how far it has come. */
export function toldLine(sig: Signals, fault: Fault | undefined): { readonly told?: string; readonly alarm?: BrokeMark } {
  const at = fault === undefined || hushed(sig, fault.key.slice(fault.key.lastIndexOf(" ") + 1)) ? null : (sig.climb?.(fault) ?? null);
  const line = fault === undefined || at === null ? undefined : cardLine(fault, at, sig.now);
  return fault === undefined || at === null || line === undefined ? {} : { told: line, alarm: brokeMark(fault, at, sig.now, sig.leftAt?.(fault) ?? null) };
}

/**
 * The shape of `Alarm.state`: it holds cards' lanes, so a change of what a lane means bumps it (2: what a card needs no longer moves it, 0205/D). A stored
 * state of an older shape is taken over as it is now, so an update alone nudges nobody again.
 */
export const STATE_VERSION = "2:";
