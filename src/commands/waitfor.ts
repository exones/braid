// `braid wait` (0162/B, 0171): the mid-way wait, one verb for its three cases. `--for pm` (the PM's go, a slot) puts the braid in its
// programme's line (0171, decision 6): it leaves Working and takes no slot. `--for <braid>` (another braid: what `braid ask <n> --to
// <braid> --done-when braid:<braid>` writes) and `--until <time>` (a time: what `braid ask <n> --to self --done-when time:<iso>` writes)
// are real waits: the braid stays Working, takes its slot, and the board's card says what on; each is one record on `braid-requests`.
// `braid wait <n> --lift` ends a wait for the PM's go recorded before 0171; `braid wait` alone lists the open waits.
// `braid wait <n>` with none of these flags is the braid-branch CI wait, now `braid ci <n>` (src/commands/wait.ts).
import { loadRequests } from "../braids/requests.js";
import { UsageError } from "./usage-error.js";
import { parse, readText, str } from "./edit.js";
import { askCommand, etaAt, hostThread, threadOf, type RequestOptions } from "./requests.js";
import { pmWaitCommand, waitList } from "./queue.js";

const USAGE =
  'usage: braid wait <number> ["<what>"] --for pm [--at <place>] (into its programme\'s line) | braid wait <id> ["<what it waits for>"] --for <braid number> | --until <iso|16:30|2h> --thread <id> | braid wait <number> --lift [--by pm|coordinator] | braid wait  (lists the open waits; the braid-branch CI wait is braid ci <number>)';

/** Whether `braid wait`'s arguments are the mid-way wait (or its listing), not the CI wait. */
export function isWaitVerb(args: readonly string[]): boolean {
  return args.length === 0 || args.some((a) => ["--for", "--until", "--lift"].some((f) => a === f || a.startsWith(`${f}=`)));
}

export function waitForCommand(root: string, args: readonly string[], opts: RequestOptions = {}): string {
  if (args.length === 0) {
    return waitList(loadRequests(root), (opts.now ?? (() => new Date()))());
  }
  const { positionals, values } = parse("braid wait", args, { for: { type: "string" }, until: { type: "string" }, thread: { type: "string" }, lift: { type: "boolean" }, by: { type: "string" }, file: { type: "string" }, at: { type: "string" } });
  const target = str(values, "for");
  if (values["lift"] === true || target === "pm") {
    return pmWaitCommand(root, args, opts);
  }
  if (str(values, "at") !== undefined) {
    throw new UsageError("--at goes with --for pm: a place in the programme's line");
  }
  if (str(values, "by") !== undefined) {
    throw new UsageError("--by goes with --lift");
  }
  const file = str(values, "file");
  if (positionals.length === 0 || positionals.length > (file === undefined ? 2 : 1)) {
    throw new UsageError(USAGE);
  }
  const now = (opts.now ?? (() => new Date()))();
  const thread = threadOf(values) ?? hostThread(opts);
  if (thread === null) {
    throw new UsageError("braid wait needs --thread <your thread id>: the board's wake reaches that thread when the wait ends; nothing opened");
  }
  const given = file === undefined ? positionals[1] : readText({ file });
  const id = positionals[0] ?? "";
  const raw = str(values, "until");
  if (target !== undefined) {
    if (!/^\d{1,4}$/.test(target)) {
      throw new UsageError(`--for is pm or a braid number; got: ${target}`);
    }
    if (raw !== undefined) {
      throw new UsageError("--until goes with --for pm, or alone (a timed wait); a wait on another braid ends when that braid is Done");
    }
    const braid = target.padStart(4, "0");
    return askCommand(root, [id, given ?? `braid ${braid} to be Done`, "--to", braid, "--done-when", `braid:${braid}`, "--thread", thread], opts);
  }
  if (raw === undefined) {
    throw new UsageError(USAGE);
  }
  const until = etaAt(raw, now);
  if (until === null) {
    throw new UsageError(`--until is a time still to come: an ISO time (2026-12-12T09:00), a time today or tomorrow (16:30) or a duration (2h, 1d); got: ${raw}; nothing opened`);
  }
  return askCommand(root, [id, given ?? `waits until ${until.slice(11, 16)}Z`, "--to", "self", "--done-when", `time:${until}`, "--thread", thread], opts);
}

/** The note an old wait form of `braid ask` prints on standard error, naming `braid wait`; null for any other ask. */
export function oldAskWait(args: readonly string[]): string | null {
  const to = args[args.indexOf("--to") + 1];
  if (!args.includes("--to") || to === undefined) {
    return null;
  }
  const n = args.find((a) => !a.startsWith("-")) ?? "<id>";
  // Only the forms `braid wait` writes: `--to self --done-when time:` and `--to <braid> --done-when braid:<that braid>`.
  const doneWhen = args.includes("--done-when") ? (args[args.indexOf("--done-when") + 1] ?? "") : "";
  if (to === "self") {
    return doneWhen.startsWith("time:") ? `note: a timed wait is now braid wait ${n} --until <time> --thread <id>` : null;
  }
  const braid = /^\d{1,4}$/.test(to) ? to.padStart(4, "0") : null;
  const waitsOn = /^braid:(\d{1,4})$/.exec(doneWhen)?.[1]?.padStart(4, "0");
  return braid !== null && waitsOn === braid ? `note: a wait on another braid is now braid wait ${n} --for ${braid} --thread <id>` : null;
}
