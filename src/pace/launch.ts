// The pace at `braid launch` (0135, decisions 5, 8 and 15, S6): for a worker or a reviewer, after the limits check and every
// refusal, what the scheduler would decide. In `shadow` (the default) it only says so in one line and logs it; it never makes a
// launch wait or fail (the gate is 0135/C). A grant records a reservation under the lock, so two launches at once can't both
// take the last slot. No acting board for the provider, an unreadable `pace.json`, or an in-use count older than two board
// ticks: it grants and says so. `--child` ties the newest open reservation of the item and role to its thread.
import { IN_USE_STALE_MS } from "./count.js";
import { join } from "node:path";
import { ACTING_STALE_MS, actingDir, live, providerKey, readLease } from "../board/acting.js";
import { braidHome } from "../notify/config.js";
import { logPace, type PaceRow } from "./log.js";
import { PaceFileError, providerState, readPace, updatePace, type Reservation } from "./state.js";

/** An in-use count older than this (two of the board's 30 s refreshes, with room for a slow T3 list) is unknown (S6). */

export interface PaceAsk {
  readonly provider: string;
  readonly role: "worker" | "reviewer";
  /** The item launched (`0135/A`). */
  readonly item: string;
  /** The asking thread (`--thread`); null when none was given. */
  readonly thread: string | null;
  /** The project's name for the log. */
  readonly project: string | null;
  readonly now: Date;
  readonly home?: string;
  /** Whether a lease holder's pid runs (tests). */
  readonly alive?: (pid: number) => boolean;
}

const leaseOf = (home: string, provider: string) => readLease(join(actingDir(home), `${providerKey(provider)}.json`));

const split = (item: string): { braid: string; strand: string | null } => {
  const [braid = item, strand = null] = item.split("/");
  return { braid, strand };
};

/** The line `braid launch` prints on standard error (empty with the pace off), after writing the reservation and the log row. */
export function askPace(ask: PaceAsk): string {
  const home = ask.home ?? braidHome();
  const now = ask.now.getTime();
  const { braid, strand } = split(ask.item);
  const row = (kind: PaceRow["kind"], extra: Partial<PaceRow> = {}): PaceRow => ({ at: now, provider: ask.provider, kind, project: ask.project, braid, strand, role: ask.role, thread: ask.thread, ...extra });
  let mode;
  try {
    mode = readPace(home).mode;
  } catch (error) {
    logPace([row("unreadable")], home);
    return `pace: grants: ${error instanceof Error ? error.message : String(error)} (the launch goes ahead)\n`;
  }
  if (mode === "off") {
    return "";
  }
  if (!live(leaseOf(home, ask.provider), ask.now, ACTING_STALE_MS, ask.alive)) {
    logPace([row("no-board")], home);
    return `pace: grants: no board acts for ${ask.provider}, so nothing paces it (the launch goes ahead)\n`;
  }
  try {
    return updatePace((pace) => {
      const p = providerState(pace, ask.provider);
      const fresh = p.inUse !== null && p.inUseAt !== null && now - Date.parse(p.inUseAt) <= IN_USE_STALE_MS;
      const open = p.reservations.filter((r) => now - Date.parse(r.at) < pace.settings.reservationMs);
      const reserve = (rs: readonly Reservation[]) => ({ ...pace, providers: { ...pace.providers, [ask.provider]: { ...p, reservations: [...rs, { item: ask.item, role: ask.role, thread: ask.thread, at: ask.now.toISOString(), child: null, childAt: null }] } } });
      if (!fresh || p.slots === null) {
        logPace([row("in-use-unknown", { slotsBefore: p.slots, slotsAfter: p.slots, inUse: p.inUse })], home);
        return { pace: reserve(open), result: `pace: would grant: in use unknown (the board's count is ${p.inUseAt === null ? "missing" : "old"})\n` };
      }
      const taken = (p.inUse ?? 0) + open.length;
      const base = { window: p.window, gap: p.gap, band: p.band, slotsBefore: p.slots, slotsAfter: p.slots, inUse: p.inUse };
      if (taken >= p.slots) {
        logPace([row("would-queue", base)], home);
        return { pace: null, result: `pace: would queue: ${taken} of ${p.slots} slots in use on ${ask.provider}${pace.mode === "shadow" ? " (shadow: the launch goes ahead)" : ""}\n` };
      }
      logPace([row("granted", base)], home);
      return { pace: reserve(open), result: `pace: would grant: ${taken + 1} of ${p.slots} slots in use on ${ask.provider}\n` };
    }, home);
  } catch (error) {
    if (error instanceof PaceFileError) {
      return `pace: grants: ${error.message} (the launch goes ahead)\n`;
    }
    return `pace: grants: the pace state couldn't be written (${error instanceof Error ? error.message : String(error)}; the launch goes ahead)\n`;
  }
}

/** `braid launch --child`: ties the newest open reservation of the item and role to the child thread; logs `child-recorded`. */
export function recordPaceChild(item: string, role: "worker" | "reviewer", child: string, now: Date, home: string = braidHome()): void {
  const open = (r: Reservation): boolean => r.item === item && r.role === role && r.child === null;
  try {
    // Read first: the lock is taken only when a reservation waits for this child.
    const seen = readPace(home);
    if (seen.mode === "off" || !Object.values(seen.providers).some((p) => p.reservations.some(open))) {
      return;
    }
  } catch {
    return;
  }
  try {
    const rows: PaceRow[] = [];
    updatePace((pace) => {
      for (const [provider, p] of Object.entries(pace.providers)) {
        const i = p.reservations.map((r, n) => ({ r, n })).filter(({ r }) => open(r)).at(-1)?.n;
        if (i !== undefined) {
          const r = p.reservations[i] as Reservation;
          const reservations = p.reservations.map((x, n) => (n === i ? { ...x, child, childAt: now.toISOString() } : x));
          const { braid, strand } = split(item);
          rows.push({ at: now.getTime(), provider, kind: "child-recorded", braid, strand, role, thread: child, waitMs: now.getTime() - Date.parse(r.at) });
          return { pace: { ...pace, providers: { ...pace.providers, [provider]: { ...p, reservations } } }, result: undefined };
        }
      }
      return { pace: null, result: undefined };
    }, home);
    logPace(rows, home);
  } catch {
    // the record never fails the launch
  }
}
