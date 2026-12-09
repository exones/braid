// What identifies the trace database's content for the board's in-process caches (0141): its file and write-ahead log (modification time
// and size) and the number of calls with the newest call's row id. The same string means nothing was written since, so what was computed
// from it is still right; a collect that wrote changes it. Cheap (a stat of two files and one index scan), so each request may ask.
import { statSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";

/** The fingerprint of an open database, or null when it can't be told (an in-memory database): then nothing is kept. */
export function dataFingerprint(db: DatabaseSync): string | null {
  try {
    const file = db.location();
    if (file === null || file === undefined || file === "") {
      return null;
    }
    const part = (f: string): string => {
      try {
        const st = statSync(f);
        return `${st.mtimeMs}:${st.size}`;
      } catch {
        return "-";
      }
    };
    const rows = db.prepare("SELECT COUNT(*) AS n, MAX(rowid) AS last FROM calls").get() as { n: number; last: number | null } | undefined;
    return `${file}|${part(file)}|${part(`${file}-wal`)}|${rows?.n ?? 0}:${rows?.last ?? 0}`;
  } catch {
    return null;
  }
}
