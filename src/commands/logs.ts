// braid log and braid report: record a strand's life. `braid log` stages its file
// with git add; only with --commit does it commit that file with this thread's other staged log files, and push.
import { gitSync } from "../braids/gitio.js";
import { join, resolve } from "node:path";
import { CHECKPOINT, orKeep, sendHandoff, waitsForMerge } from "../braids/handoffs.js";
import { appendLog, now, threadShort, writeReport } from "../braids/logs.js";
import { REMOTE } from "../braids/gitbranch.js";
import { GitError } from "../braids/numbers.js";
import { loadBraids, type Item } from "../braids/store.js";
import type { Options } from "./args.js";
import { UsageError } from "./usage-error.js";
import { find, parse, readText, str } from "./edit.js";

/** The options of `braid log`. */
export const LOG_OPTIONS: Options = {
  thread: { type: "string" },
  checkpoint: { type: "boolean" },
  file: { type: "string" },
  text: { type: "string" },
  commit: { type: "boolean" },
};

/** The absolute path of the file `input` reads the text from; undefined for standard input or an argument. */
export function textFile(values: Parameters<typeof readText>[0], cwd: string, positional: string | undefined): string | undefined {
  const file = positional === "-" ? undefined : str(values, "file");
  return file === undefined || file === "-" ? undefined : resolve(cwd, file);
}

/** The text from `--file`, `--text` or, for braid log, the one positional. */
export function input(command: string, values: Parameters<typeof readText>[0], cwd: string, positional: string | undefined): string {
  if (positional === "-" && (str(values, "file") !== undefined || str(values, "text") !== undefined)) {
    throw new UsageError(`${command}: a lone - reads the text from standard input; don't give it with --text or --file`);
  }
  // A lone `-` as the text reads standard input, as `--file -` does.
  const stdin = positional === "-";
  const file = stdin ? "-" : str(values, "file");
  const text = stdin ? { ...values, file: "-" } : positional === undefined ? values : { ...values, text: positional };
  const given = file === undefined || file === "-" ? text : { ...text, file: resolve(cwd, file) };
  let result: string;
  try {
    result = readText(given);
  } catch (error) {
    if (error instanceof UsageError && error.message.startsWith("braid brief")) {
      throw new UsageError(error.message.replace("braid brief", command));
    }
    throw error;
  }
  if (result === "") {
    throw new UsageError(`${command} text must not be empty`);
  }
  return result;
}

export function logEntry(root: string, cwd: string, args: readonly string[], env: NodeJS.ProcessEnv = process.env): string {
  const { positionals, values } = parse("braid log", args, LOG_OPTIONS);
  if (positionals.length > 2) {
    throw new UsageError("braid log takes an id and one text (quote it)");
  }
  // Without --thread the log is the caller's own: the thread T3 runs this command in (`T3CODE_THREAD_ID`), else `user`.
  const host = env["T3CODE_THREAD_ID"];
  const thread = str(values, "thread") ?? (host === undefined || threadShort(host) === null ? undefined : host);
  const short = threadShort(thread);
  const checkpoint = values["checkpoint"] === true;
  const badThread = new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${thread ?? ""}`);
  if (short === null && !checkpoint) {
    throw badThread;
  }
  const locate = (): Item => find(loadBraids(root), positionals[0], "braid log").item;
  let text: string;
  try {
    text = input("braid log", values, cwd, positionals[1]);
  } catch (error) {
    locate(); // a wrong id is said first
    throw error;
  }
  const commit = values["commit"] === true;
  if (!checkpoint && short !== null) {
    return writeEntry(root, locate(), { thread, short, text, checkpoint, commit }, () => undefined);
  }
  // The text may be piped, and its writer without room to write it again: it is kept before anything else can fail or end the process.
  const given = short === null ? undefined : str(values, "thread");
  let id = "<id>";
  return orKeep(root, text, textFile(values, cwd, positionals[1]), () => `braid log ${id} --checkpoint${commit ? " --commit" : ""}${given === undefined ? "" : ` --thread ${given}`}`, (saved) => {
    const item = locate();
    id = item.brief.id;
    if (short === null) {
      throw badThread;
    }
    return writeEntry(root, item, { thread, short, text, checkpoint, commit }, saved);
  });
}

interface Entry {
  readonly thread: string | undefined;
  /** The thread as the log file's name has it. */
  readonly short: string;
  readonly text: string;
  readonly checkpoint: boolean;
  readonly commit: boolean;
}

/** Writes the entry to the item's log or, a checkpoint while its PR waits, to the record; `saved` is called once it is in the log. */
function writeEntry(root: string, item: Item, { thread, short, text, checkpoint, commit }: Entry, saved: () => void): string {
  const id = item.brief.id;
  // A commit on the branch of a PR that waits for its merge moves its head and voids the review, the acceptance and the handover (0193/A).
  const waits = checkpoint || commit ? waitsForMerge(root, id) : null;
  if (waits !== null && checkpoint) {
    const said = sendHandoff(root, { number: id.slice(0, 4), item: id, moment: CHECKPOINT, thread: thread ?? null, text, at: now() });
    return `${said}${waits.why}, so nothing was staged: commit nothing on its branch. braid handoff ${id.slice(0, 4)} prints it\n`;
  }
  if (waits !== null && waits.unfetched === null) {
    throw new UsageError(`--commit refused, nothing changed: ${waits.why}, and a commit on its branch would void the review and the handover; log a checkpoint with --checkpoint instead, which commits nothing there`);
  }
  const ownStaged: string[] = [];
  if (commit) {
    if (gitSync(root, ["symbolic-ref", "-q", "HEAD"]).status !== 0) {
      throw new GitError("--commit needs a branch; nothing changed");
    }
    // This thread's own log files, of any date, are what --commit commits together, so they aren't "other" changes.
    const own = (n: string) => n.startsWith(`${item.folder}/log-`) && n.endsWith(`-${short}.md`);
    const staged = gitSync(root, ["diff", "--cached", "--name-only"]);
    const all = staged.stdout.split("\n").filter((n) => n !== "");
    ownStaged.push(...all.filter(own));
    const names = all.filter((n) => !own(n));
    if (staged.status !== 0 || names.length > 0) {
      throw new GitError(`--commit refused, nothing changed: other changes are staged (${names.join(", ") || "git diff --cached failed"}); commit or unstage them first`);
    }
  }
  const name = appendLog(join(root, item.folder), short, text, checkpoint, now());
  saved();
  const path = `${item.folder}/${name}`;
  const add = gitSync(root, ["add", "--", path]);
  if (add.status !== 0) {
    throw new GitError(`wrote ${path} but git add failed: ${(add.stderr || String(add.error ?? "")).trim()}`);
  }
  if (waits !== null) {
    throw new GitError(`wrote and staged ${path}, but --commit refused: ${waits.why}. A commit could void the review and the handover: commit it once ${REMOTE} can be fetched, or log a checkpoint with --checkpoint`);
  }
  if (!commit) {
    return `Logged ${item.brief.id}: ${path} (staged, not committed)\n`;
  }
  const files = [path, ...ownStaged.filter((n) => n !== path)];
  const named = files.length > 1 ? `, with ${files.slice(1).join(", ")}` : "";
  const done = gitSync(root, ["commit", "-m", `docs(braids): log ${item.brief.id}`, "--", ...files]);
  if (done.status !== 0) {
    throw new GitError(`wrote and staged ${path} but git commit failed: ${(done.stderr || done.stdout || String(done.error ?? "")).trim()}`);
  }
  const push = gitSync(root, ["push", "-u", "origin", "HEAD"]);
  if (push.status !== 0) {
    throw new GitError(`committed ${path} locally, but the push failed: ${(push.stderr || String(push.error ?? "")).trim().replace(/\.$/, "")}. Push it with: git push -u origin HEAD`);
  }
  return `Logged ${item.brief.id}: ${path} (committed and pushed${named})\n`;
}

export function reportItem(root: string, cwd: string, args: readonly string[]): string {
  const { positionals, values } = parse("braid report", args, {
    file: { type: "string" },
    text: { type: "string" },
    append: { type: "boolean" },
  });
  if (positionals.length !== 1) {
    throw new UsageError("braid report takes one id, like: braid report 0002/A --file report.md [--append]");
  }
  const { item } = find(loadBraids(root), positionals[0], "braid report");
  const text = input("braid report", values, cwd, undefined);
  const done = writeReport(join(root, item.folder), text, values["append"] === true);
  return `Report ${done}: ${item.folder}/report.md\n`;
}
