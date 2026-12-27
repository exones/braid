// Agents on another computer (0201/B): T3 marks a child it ran there as remote, and its usage is in that computer's trace, not
// this one. Each such child becomes one `remote-child` event with its parent's project and programme and, from its title, the
// braid and strand, so the figures can say how many runs they are missing. No name, address or id of that computer is stored:
// the event's key is a hash of T3's local id of the child. Any surprise in T3's storage skips this with a reason.
import type { DatabaseSync } from "node:sqlite";
import { readT3RemoteChildren, t3DbPath } from "../usage/t3db.js";
import { threadsOf } from "./claims.js";
import { DAY_MS } from "./collect.js";
import { cleanReason } from "./collect-t3.js";
import type { TraceConfig } from "./config.js";
import { inTransaction } from "./db.js";
import { insertEvent, idOf } from "./events.js";
import { inferThread } from "./threads.js";

export const REMOTE_KIND = "remote-child";

export interface RemoteResult {
  readonly status: "ok" | "skipped";
  readonly reason?: string;
  readonly added: number;
}

/** Run after the threads have their projects and programmes (`tieProgrammes`): a child takes its parent's. */
export function collectRemote(db: DatabaseSync, config: TraceConfig, opts: { readonly t3Path?: string; readonly now?: Date } = {}): RemoteResult {
  const cutoff = (opts.now ?? new Date()).getTime() - config.keepDays * DAY_MS;
  const mark = db.prepare("INSERT INTO meta (key, value) VALUES ('remote_status', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  const read = readT3RemoteChildren(opts.t3Path ?? t3DbPath(), new Date(cutoff));
  if ("unavailable" in read) {
    const reason = cleanReason(read.unavailable);
    mark.run(`skipped: ${reason}`);
    return { status: "skipped", reason, added: 0 };
  }
  return inTransaction(db, () => {
    const threads = threadsOf(db);
    const fill = db.prepare("UPDATE events SET project = COALESCE(project, ?), programme = COALESCE(programme, ?), actor_thread = COALESCE(actor_thread, ?) WHERE id = ?");
    let added = 0;
    for (const child of read.children) {
      // The parent's row: by its T3 thread id, else by one of its provider sessions.
      const keys = [threads.keyOf(child.parentThread), ...child.parentSessions.map((s) => threads.keyOf(null, s))];
      const key = keys.find((k) => threads.threadOf(k) !== null) ?? null;
      const { braid, strand } = inferThread(child.title, null);
      const row = { at: child.at, project: threads.projectOf(key), programme: threads.programmeOf(key), braid, strand, kind: REMOTE_KIND, actorThread: threads.threadOf(key), key: `${REMOTE_KIND}:${child.id}` };
      if (insertEvent(db, row)) {
        added += 1;
      } else {
        // A parent that had no project or programme yet may have one now.
        fill.run(row.project, row.programme, row.actorThread, idOf(`event:${row.key}`));
      }
    }
    mark.run("ok");
    return { status: "ok" as const, added };
  });
}
