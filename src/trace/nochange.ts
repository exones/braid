// A command that ran fine but changed nothing says so here (0132/K), so that the event wrapper writes no row for it. An explicit
// signal, never a guess from the command's output: a successful command may echo text that holds any words.
let none = false;

/** Called by a command that is about to report that it changed nothing. */
export function markNoChange(): void {
  none = true;
}

/** Whether the command that ran marked itself a no-op. */
export const changedNothing = (): boolean => none;

/** Clears the mark (a test running several commands in one process). */
export function clearNoChange(): void {
  none = false;
}
