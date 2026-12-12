// `braid long <id> <duration|time> ["<what>"] --thread <id>` (0086/J, docs/cli.md "Long runs"): a thread about to start a long
// job declares how long it expects to take, margin included. The board marks no Long turn for that turn before then.
import { clock } from "../board/pause.js";
import { runT3, showThread, type T3Runner } from "../board/t3.js";
import { recordLongRun } from "../braids/longruns.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { etaAt } from "./requests.js";

const USAGE = 'usage: braid long <id|pm/slug> <duration|time> ["<what runs>"] --thread <your thread id>  (a duration with its margin: 3h, 90m, 1h30m; or a time: 16:30)';

export async function longCommand(root: string, args: readonly string[], opts: { readonly t3?: T3Runner; readonly now?: () => Date } = {}): Promise<string> {
  const at = args.indexOf("--thread");
  const thread = at === -1 ? undefined : args[at + 1];
  const words = at === -1 ? [...args] : [...args.slice(0, at), ...args.slice(at + 2)];
  const [item, length, what = "", ...rest] = words;
  if (item === undefined || length === undefined || thread === undefined || rest.length > 0 || words.some((w) => w.startsWith("--"))) {
    throw new UsageError(USAGE);
  }
  const id = /^pm\/[a-z0-9-]+$/.test(item) ? item : normaliseId(item);
  const now = (opts.now ?? (() => new Date()))();
  const until = etaAt(length, now);
  if (until === null) {
    throw new UsageError(`braid long: ${length} is not a duration or a time to come (3h, 90m, 1h30m, 16:30 or 2026-11-24T09:00)`);
  }
  // The declaration is of the turn under way, and ends with it.
  const where = await showThread(opts.t3 ?? runT3, root, thread);
  if (where?.activeRun == null) {
    throw new UsageError(`braid long: T3 shows no turn under way for thread ${thread} (is it your full thread id, and is T3 running?); nothing recorded`);
  }
  const said = what.replace(/\s+/g, " ").trim().slice(0, 120);
  recordLongRun(root, { id, thread, run: where.activeRun, until, what: said, at: now.toISOString() });
  return `${id}: long run declared until ${clock(until, now)}; no Long turn mark for this turn before then\n`;
}
