// Whether a request is snoozed now, for every reader of the board (0183/C): the cards, the programmes, the Questions panel, the
// pushes and the reminders all ask here, so none of them can disagree. The rule itself is `snoozeOf` (src/braids/snooze.ts); this
// adds the request's programme, read from the plans as the board reads it, and the clock of the read.
import { programmeOf, type Request } from "../braids/requests.js";
import { backOf, snoozeOf, type Snooze } from "../braids/snooze.js";
import { planOfBraid } from "../braids/sprinters.js";
import type { Signals } from "./model.js";

/** The programme a request is under: its own (`pm/<slug>`), else the programme whose plan runs its braid (a running one first). */
export function programmeOfRequest(r: Pick<Request, "id">, plans: Signals["plans"]): string | null {
  const own = programmeOf(r.id);
  if (own !== null) {
    return own;
  }
  const braid = r.id.slice(0, 4);
  return (planOfBraid(braid, plans, true) ?? planOfBraid(braid, plans))?.slug ?? null;
}

/** The snooze of request `r` now (its own or its programme's, the later winning); null when it isn't snoozed. */
export const snoozedNow = (r: Pick<Request, "id" | "code" | "at">, sig: Pick<Signals, "snoozes" | "plans" | "now">): Snooze | null =>
  sig.snoozes === undefined || sig.snoozes.size === 0 ? null : snoozeOf(r, programmeOfRequest(r, sig.plans), sig.snoozes, sig.now);

/** When request `r` came back from a snooze that ended by its time (ISO); null otherwise. */
export const backNow = (r: Pick<Request, "id" | "code" | "at">, sig: Pick<Signals, "snoozes" | "plans" | "now">): string | null =>
  sig.snoozes === undefined || sig.snoozes.size === 0 ? null : backOf(r, programmeOfRequest(r, sig.plans), sig.snoozes, sig.now);

/** A programme's own snooze now: until when (ISO), or null. */
export function programmeSnooze(slug: string, sig: Pick<Signals, "snoozes" | "now">): { readonly until: string; readonly at: string } | null {
  const e = sig.snoozes?.get(`pm/${slug}`);
  return e === undefined || e.until === null || Date.parse(e.until) <= sig.now.getTime() ? null : { until: e.until, at: e.at };
}
