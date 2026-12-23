// What identifies the trace database's content for the board's in-process caches (0141): its file and write-ahead log (modification time
// and size) and the row ids of its first and last calls (a collect adds at the end, a prune takes the oldest). The same string means nothing
// was written since, so what was computed from it is still right; a collect that wrote changes it. Cheap: a stat of two files and two ends of
// an index. It never counts the calls: that reads the whole table and held the board's event loop for seconds on a busy machine (0097/D).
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
    const rows = db.prepare("SELECT (SELECT MIN(rowid) FROM calls) AS first, (SELECT MAX(rowid) FROM calls) AS last").get() as { first: number | null; last: number | null } | undefined;
    return `${file}|${part(file)}|${part(`${file}-wal`)}|${rows?.first ?? 0}:${rows?.last ?? 0}`;
  } catch {
    return null;
  }
}
