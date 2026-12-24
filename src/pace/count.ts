// The count of a provider's running agents (0135): one rule for `braid launch`, `braid pace` and the board. Pure.

/** A count older than this is unknown. */
export const IN_USE_STALE_MS = 2 * 60_000;

/** The count's age, and the count itself only while it is current; both null when nothing was counted. */
export function countOf(inUse: number | null, inUseAt: string | null, now: Date): { readonly running: number | null; readonly ageMs: number | null } {
  if (inUseAt === null) {
    return { running: null, ageMs: null };
  }
  const ageMs = now.getTime() - Date.parse(inUseAt);
  return { running: ageMs > IN_USE_STALE_MS ? null : inUse, ageMs };
}
