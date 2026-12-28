// A project on its first read (0097/E): `/api/all` answers at once, so the page says which projects it has nothing of yet. Pure,
// for test/board-first-read.test.ts.

/** The part of a project's entry that tells how its reads went (`ProjectInfo`). */
export interface Read {
  readonly name: string;
  readonly readAt: string | null;
  readonly failure: string | null;
}

/** Being read for the first time: nothing is read yet and no read failed. */
const reading = (i: Read): boolean => i.readAt === null && i.failure === null;

/** Whether the page still says "Loading…": a project shown is on its first read and none shown has been read. */
export const stillLoading = (shown: readonly Read[]): boolean => shown.some(reading) && shown.every((i) => i.readAt === null);

const list = (names: readonly string[]): string => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`);

/** The one line that names the projects shown that are still on their first read; null when none is, or while the page says "Loading…". */
export function readingLine(shown: readonly Read[]): { readonly head: string; readonly rest: string } | null {
  const names = shown.filter(reading).map((i) => i.name);
  if (names.length === 0 || stillLoading(shown)) {
    return null;
  }
  return { head: `Reading ${list(names)} for the first time.`, rest: `${names.length === 1 ? "Its" : "Their"} braids and questions aren't shown yet.` };
}

/** Whether every project served is on its first read: the page then has nothing to say of any. */
export const nothingRead = (infos: readonly Read[]): boolean => infos.length > 0 && infos.every(reading);
