// The one sentence the page and `braid stats` say about runs on another computer (0201/B). No imports: the page's bundle reads it.

/** Null when there are none. */
export const remoteNote = (runs: number): string | null => (runs === 0 ? null : `Not included: ${runs} ${runs === 1 ? "run of an agent" : "runs of agents"} on another computer`);
