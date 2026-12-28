// The refusal every command throws for a wrong argument, and the id normaliser most of them start with, in a module that
// loads nothing: a command that only needs these must not load the braid listing and its GitHub and trace code (0152/B).

export class UsageError extends Error {
  override name = "UsageError";
  /** `logged`: the words the board's log gets instead, for a message that quotes an answer, which only the page may show (0204/A). */
  constructor(message?: string, readonly logged?: string) {
    super(message);
  }
}

/** Said in the words of a refusal, but only of this moment: the network, a lock, GitHub or T3 didn't answer. The same again can work, so the board tries a click again (0204/C). */
export class NotNow extends UsageError {}

/** An error's words as a `UsageError`: a refusal stays one, a fault becomes `NotNow`. */
export const saidAs = (error: unknown, words: string): UsageError => (error instanceof UsageError && !(error instanceof NotNow) && !/ \(as of the last fetch: /.test(error.message) ? new UsageError(words) : new NotNow(words));

/** Accepts `2`, `0002`, `0002/A` and `2/a`; returns `0002` or `0002/A`. */
export function normaliseId(raw: string): string {
  const match = /^(\d{1,4})(?:\/([A-Za-z]{1,2}))?$/.exec(raw);
  if (!match) {
    throw new UsageError(`not a braid or strand id: ${raw} (expected like 0002 or 0002/A)`);
  }
  const number = (match[1] ?? "").padStart(4, "0");
  return match[2] === undefined ? number : `${number}/${match[2].toUpperCase()}`;
}
