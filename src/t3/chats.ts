// Which Claude chat is which of braid's helpers (0088/X), from T3's database: a provider thread's native id is the name of the chat's folder in
// Claude's temporary folder. Each question is about one thread or one chat and goes through an index; without the index it names, nothing is read.
// The rule is keep: only a chat the database ties to one thread, a subagent of this project with a title braid gives its helpers, is a helper's.
import { parseThreadTitle } from "../braids/title.js";
import { normPath } from "../braids/worktrees.js";
import { CHECKER } from "./reported.js";
import { readT3Store, t3StorePath, type Select } from "./store.js";
import type { StoredThread } from "./thread-folders.js";

const PROVIDER_THREADS = "orchestration_v2_projection_provider_threads";
const RUNS = "orchestration_v2_projection_runs";
const TABLES = {
  [PROVIDER_THREADS]: ["thread_id", "driver", "provider_instance_id", "payload_json"],
  [RUNS]: ["thread_id", "status", "completed_at"],
};
/** T3's index of the chats: by driver, instance, then this expression, where it isn't null. */
const CHATS = `${PROVIDER_THREADS} INDEXED BY orchestration_v2_projection_provider_threads_native_id_idx`;
const NATIVE = "CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.nativeThreadRef.nativeId') END";
const CLAUDE = "claudeAgent";

/** A chat's id as Claude names its folder. */
export const CHAT_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** A helper of braid's, by its thread. */
export interface Helper {
  readonly thread: string;
  /** `worker`, `review`, `research`, `sprinter` or `check`. */
  readonly role: string;
  /** `0012` or `0012/A`. */
  readonly item: string;
}

/** The helper a thread is by its title, when it is a subagent of the project at `root`; else null. A coordinator is none: the user goes back to it. */
export function helperOf(thread: Pick<StoredThread, "id" | "title" | "parent" | "project">, root: string, norm: (path: string) => string = normPath): Helper | null {
  const checked = CHECKER.exec(thread.title)?.[1];
  const t = checked === undefined ? parseThreadTitle(thread.title) : { role: "check", id: checked };
  // The title first: `norm` asks the file system, and most threads have another one.
  if (t === null || t.role === "coordinator" || thread.parent === null || thread.project === null || norm(thread.project) !== norm(root)) {
    return null;
  }
  return { thread: thread.id, role: t.role, item: t.id };
}

export interface HelperChat extends Helper {
  /** When its last run ended (ms), or why that isn't known. */
  readonly ended: number | { readonly why: string };
}

const time = (v: unknown): number => (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : Number.NaN);

/** The values of a column of the chats' index, in steps of one lookup each: null always, as a row without one may tie a chat too. */
function steps(select: Select, column: string, where: string, ...params: string[]): (string | null)[] {
  const found: string[] = [];
  for (;;) {
    const last = found.at(-1);
    const [row] = select(`SELECT ${column} AS v FROM ${CHATS} WHERE ${where} ${column} ${last === undefined ? ">=" : ">"} ? AND ${NATIVE} IS NOT NULL ORDER BY ${column} LIMIT 1`, ...params, last ?? "");
    if (typeof row?.["v"] !== "string") {
      return [null, ...found];
    }
    found.push(row["v"]);
  }
}

/** The chats of `helpers` by id, but for those tied to another thread too; or why T3's database can't tell. */
export function helperChats(helpers: readonly Helper[], path: string = t3StorePath()): ReadonlyMap<string, HelperChat> | { readonly why: string } {
  const read = readT3Store(path, TABLES, (select) => {
    const is = (column: string, value: string | null): string => (value === null ? `${column} IS NULL` : `${column} = ?`);
    const given = (...values: (string | null)[]): string[] => values.filter((v) => v !== null);
    const kinds = helpers.length === 0 ? [] : steps(select, "driver", "").flatMap((driver) =>
      steps(select, "provider_instance_id", `${is("driver", driver)} AND`, ...given(driver)).map((instance) => ({ driver, instance })));
    const out = new Map<string, HelperChat>();
    for (const h of helpers) {
      const chats = select(`SELECT ${NATIVE} AS chat FROM ${PROVIDER_THREADS} WHERE thread_id = ? AND driver = '${CLAUDE}'`, h.thread).flatMap((r) => (typeof r["chat"] === "string" && CHAT_ID.test(r["chat"]) ? [r["chat"]] : []));
      const own = chats.filter((chat) => kinds.every(({ driver, instance }) =>
        select(`SELECT thread_id AS id FROM ${CHATS} WHERE ${is("driver", driver)} AND ${is("provider_instance_id", instance)} AND ${NATIVE} = ?`, ...given(driver, instance), chat).every((r) => r["id"] === h.thread)));
      if (own.length === 0) {
        continue;
      }
      const runs = select(`SELECT completed_at AS ended FROM ${RUNS} WHERE thread_id = ?`, h.thread).map((r) => time(r["ended"]));
      const ended = runs.length === 0 ? { why: "it has not run" } : runs.some(Number.isNaN) ? { why: "T3's database doesn't say when each of its runs ended" } : Math.max(...runs);
      own.forEach((chat) => out.set(chat, { ...h, ended }));
    }
    return out;
  });
  return "unavailable" in read ? { why: read.unavailable } : read.value;
}
