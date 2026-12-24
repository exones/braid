// The planned controller, braid 0135 "Decided at planning" 1 to 5 as written (2026-12-22), as pure functions. Throwaway
// spike code, not product code. Options mark where the spike tests a change (`resetFix`, `decay`).
export const BANDS = { under: 5, over: -5, considerablyOver: -15, wildlyUnder: 20 };
export const PERIOD_MS = 15 * 60000;
export const STALE_MS = 10 * 60000;

/**
 * One window's gap in points at `now`: elapsed share minus budget used (used / threshold), both in percent. `null` when the
 * window has no pace (no reset or no length). As written: once resetsAt is past, used reads 0 (limits.ts) and elapsed is
 * clamped to 1, so the gap reads +100 until T3 refreshes; `resetFix` reads elapsed 0 there instead (a new window).
 */
export function gapOf(w, now, { resetFix = false } = {}) {
  if (w.resetsAt == null || !w.mins) return null;
  const past = w.resetsAt <= now;
  const used = past ? 0 : w.used;
  let elapsed = 1 - (w.resetsAt - now) / (w.mins * 60000);
  if (past && resetFix) elapsed = 0;
  elapsed = Math.min(1, Math.max(0, elapsed));
  return 100 * elapsed - (100 * used) / w.threshold;
}

export function band(gap) {
  if (gap == null) return "unknown";
  if (gap > BANDS.wildlyUnder) return "wildly-under";
  if (gap > BANDS.under) return "under";
  if (gap < BANDS.considerablyOver) return "considerably-over";
  if (gap < BANDS.over) return "over";
  return "on";
}

/** The provider's gap: the lowest among the windows that have one (the tighter window wins); null when none has. */
export function providerGap(windows, now, opts) {
  const gaps = windows.map((w) => gapOf(w, now, opts)).filter((g) => g != null);
  return gaps.length ? Math.min(...gaps) : null;
}

/**
 * One controller step. state = { slots, lastMove }. Unknown gap or unknown in-use: no move. +1 under, +2 wildly under, -1 over,
 * to 1 considerably over, unchanged on pace; floor 1; a rise never goes past in use + 1 (the one-spare rule as written caps
 * rises only, so slots earned while agents ran stay after they end); at most one move per period. Starts at max(1, inUse).
 * `decay` (a spike variant): on or under pace, slots above in use + 1 come down to in use + 1.
 */
export function step(state, gap, inUse, now, { decay = false } = {}) {
  const slots = state.slots ?? Math.max(1, inUse ?? 0);
  const out = { slots, lastMove: state.lastMove ?? -Infinity, move: 0 };
  if (gap == null || inUse == null || now - out.lastMove < PERIOD_MS) return out;
  const b = band(gap);
  let next = slots;
  if (b === "wildly-under") next = Math.max(slots, Math.min(slots + 2, inUse + 1));
  else if (b === "under") next = Math.max(slots, Math.min(slots + 1, inUse + 1));
  else if (b === "over") next = slots - 1;
  else if (b === "considerably-over") next = 1;
  if (decay && (b === "on" || b === "under" || b === "wildly-under") && next > inUse + 1) next = inUse + 1;
  next = Math.max(1, next);
  if (next !== slots) {
    out.move = next - slots;
    out.slots = next;
    out.lastMove = now;
  }
  return out;
}
