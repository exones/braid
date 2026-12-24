// `braid news` (0196/C, docs/cli.md "News"): a coordinator leaves what needs no answer in its PM's worklist, without waking the PM;
// one open entry per braid, the newest. What needs an answer, a merge or a free slot stays a message or `braid ask`.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { newsLines, openNews, openWork, workText, worklistStore, type WorklistStore } from "../board/worklist.js";
import { CONTEXT_MAX } from "../braids/requests.js";
import { t3QueueSource, waitingIn, type QueueSource } from "../usage/t3queue.js";
import { parse } from "./args.js";
import { str } from "./edit.js";
import { hostThread, pmOfBraid } from "./requests.js";
import { programmeOfPm } from "./worklist.js";
import { normaliseId, UsageError } from "./usage-error.js";

const USAGE = "usage: braid news <braid> <text> | braid news <braid> --file <path>|-";

export interface NewsOptions {
  readonly home?: string;
  readonly store?: WorklistStore;
  readonly env?: NodeJS.ProcessEnv;
  readonly now?: () => Date;
  /** The waiting messages of T3's threads; read from its database when not given. */
  readonly queue?: QueueSource;
}

export function newsCommand(root: string, cwd: string, args: readonly string[], o: NewsOptions = {}): string {
  const { positionals, values } = parse("braid news", args, { file: { type: "string" } });
  const [id, ...words] = positionals;
  const file = str(values, "file");
  if (id === undefined || words.length > 1 || (file === undefined) === (words.length === 0)) {
    throw new UsageError(USAGE);
  }
  const braid = normaliseId(id).slice(0, 4);
  const text = (file === undefined ? (words[0] as string) : readFileSync(file === "-" ? 0 : resolve(cwd, file), "utf8")).replace(/^\uFEFF/, "").trim();
  if (text === "" || text.length > CONTEXT_MAX) {
    throw new UsageError(`braid news: give 1 to ${CONTEXT_MAX} characters; nothing changed`);
  }
  const pm = pmOfBraid(root, braid);
  if (pm === null) {
    throw new UsageError(`braid news: braid ${braid} names no PM (no "PM-run (thread <id>)" line in its brief and no sprinter launched under one); nothing changed`);
  }
  const store = o.store ?? worklistStore(o.home === undefined ? {} : { home: o.home });
  const now = (o.now ?? (() => new Date()))();
  const thread = hostThread(o.env === undefined ? {} : { env: o.env });
  const list = store.changeNow(pm, (had) => newsLines(had, { thread, braid, about: braid, text }, now));
  const view = (o.queue ?? t3QueueSource())();
  const work = openWork(list, waitingIn(view, pm), now);
  const untold = programmeOfPm(root, pm) === null ? " No running programme here names that thread as its PM, so the board may not tell it: it sees the news when it next runs braid worklist." : "";
  return `News of ${braid} left in the PM's worklist; nobody is woken. The PM has ${workText(work, now)}${view === null ? " (its queue couldn't be read)" : ""}, and ${openNews(list).length} news.${untold}\n`;
}
