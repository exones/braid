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

// Also said by the command as a whole (0097/N): a fetch before a refusal or a "nothing to do" failed, so both are from the old copy.
const oldCopy = new Map<string, string>();

/** Called where an answer comes from `branch` as last fetched because it couldn't be fetched now; `why`: the fetch's failure. */
export function noteOldCopy(branch: string, why: string): void {
  oldCopy.set(branch, why);
}

/** A write of `branch` then reached origin: the copy it was built on was current, so there is nothing to warn of. */
export function forgetOldCopy(branch: string): void {
  oldCopy.delete(branch);
}

/** The line the command line ends with then; null when nothing was answered from an old copy (a project without a remote has none). */
export const oldCopyNote = (): string | null => {
  const why = [...oldCopy.values()].find((w) => !w.includes("no remote "));
  return why === undefined ? null : `note: origin couldn't be read, so what is said above is as of the last fetch: ${why}`;
};
