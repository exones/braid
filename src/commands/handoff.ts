// `braid handoff <number>`: the newest hand-off of a braid, from the record branch or the braid's own files, whichever is newer, so a fresh
// coordinator session on the main checkout finds it from the number alone. With `--file` it writes one (.agents/skills/braid/references/handoff.md).
import { fetchBranch } from "../braids/gitbranch.js";
import { checkMoment, fetchBraid, orKeep, readHandoffs, sendHandoff, type Handoff } from "../braids/handoffs.js";
import { now, threadShort } from "../braids/logs.js";
import { checkPublicText, checkThreadText } from "../braids/private-text.js";
import { HANDOFFS_FOLDER, REQUESTS, REQUESTS_BRANCH } from "../braids/requests.js";
import { parse, str, type Options } from "./args.js";
import { input, LOG_OPTIONS, textFile } from "./logs.js";
import { UsageError, normaliseId } from "./usage-error.js";

const OPTIONS: Options = { file: { type: "string" }, moment: { type: "string" }, thread: { type: "string" } };
const USAGE = "usage: braid handoff <number>, or braid handoff <number> --file <path>|- [--moment <word>] [--thread <id>] to write one  (a braid number like 0008)";

function numberOf(raw: string): string {
  const id = normaliseId(raw);
  if (id.includes("/")) {
    throw new UsageError("braid handoff takes a braid number like 0008, not a strand");
  }
  return id;
}

const passes = (check: () => void): boolean => {
  try {
    check();
    return true;
  } catch {
    return false;
  }
};

function checkBraid(root: string, number: string): void {
  if (readHandoffs(root, number).braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
}

function checkWriter(root: string, thread: string): void {
  if (threadShort(thread) === null) {
    throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${thread}`);
  }
  checkThreadText("handoff", ["--thread", thread], root);
}

/** The command that sends a kept text again, without what was refused, so it works as printed; `<number>` where no such braid is known. */
function resend(root: string, raw: string, moment: string | undefined, thread: string | undefined): string {
  const number = /^(\d{1,4})(?:\/[A-Za-z]{1,2})?$/.exec(raw)?.[1]?.padStart(4, "0") ?? "";
  const words = ["braid handoff", number !== "" && passes(() => checkBraid(root, number)) ? number : "<number>"];
  if (moment !== undefined && passes(() => checkPublicText(root, REQUESTS_BRANCH, [["--moment", checkMoment(moment)]]))) {
    words.push("--moment", moment);
  }
  if (thread !== undefined && passes(() => checkWriter(root, thread))) {
    words.push("--thread", thread);
  }
  return words.join(" ");
}

export function handoffCommand(root: string, args: readonly string[], cwd: string = root, env: NodeJS.ProcessEnv = process.env): string {
  const { positionals, values } = parse("braid handoff", args, OPTIONS);
  const [raw] = positionals;
  if (positionals.length !== 1 || raw === undefined) {
    throw new UsageError(USAGE);
  }
  const moment = str(values, "moment");
  const given = str(values, "thread");
  if (str(values, "file") === undefined) {
    if (moment !== undefined || given !== undefined) {
      throw new UsageError(`--moment and --thread go with --file; ${USAGE}`);
    }
    return printNewest(root, numberOf(raw));
  }
  const text = input("braid handoff", values, cwd, undefined);
  return orKeep(root, text, textFile(values, cwd, undefined), () => resend(root, raw, moment, given), () => {
    const number = numberOf(raw);
    checkBraid(root, number);
    if (given !== undefined) {
      checkWriter(root, given);
    }
    // Without --thread it is the caller's own: the thread T3 runs this command in.
    return sendHandoff(root, { number, moment: checkMoment(moment ?? "hand-off"), thread: given ?? (env["T3CODE_THREAD_ID"] || null), text, at: now() });
  });
}

/**
 * Keeps the text of a `braid handoff` or `braid log --checkpoint` whose `--thread` was refused before the command ran: a piped text would
 * be lost. The error then also says where it is and the command that sends it, without that thread.
 */
export function keepRefused(root: string, command: string, args: readonly string[], cwd: string, refused: Error): void {
  try {
    const log = command === "log";
    const { positionals, values } = parse(`braid ${command}`, args, log ? LOG_OPTIONS : OPTIONS);
    const [raw = ""] = positionals;
    if (log ? values["checkpoint"] !== true : str(values, "file") === undefined) {
      return;
    }
    const given = log ? positionals[1] : undefined;
    const text = input(`braid ${command}`, values, cwd, given);
    orKeep(root, text, textFile(values, cwd, given), () => (log ? `braid log ${raw} --checkpoint${values["commit"] === true ? " --commit" : ""}` : resend(root, raw, str(values, "moment"), undefined)), () => {
      throw refused;
    });
  } catch {
    // `refused` stands, with where the text is when there was one to keep.
  }
}

const shown = (h: Handoff): string => {
  const text = h.text();
  return `Read from: ${h.from}  ${h.path}\n\n${text.endsWith("\n") ? text : `${text}\n`}`;
};

/** The newest hand-off, then each item's newest checkpoint on the record, Done or not; first a note when what is here may not be the newest. */
function printNewest(root: string, number: string): string {
  // One written on another machine counts too; offline, what is here.
  const fetched = fetchBranch(root, REQUESTS);
  // Without a remote there is nothing newer to miss; when origin can't be reached it isn't tried twice.
  const offline = fetched.state === "offline" && !fetched.why.startsWith("no remote") ? fetched.why : null;
  const unfetched = fetched.state === "offline" ? offline : fetchBraid(root, number);
  const { braid, newest, checkpoints, unread } = readHandoffs(root, number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  const own = `${braid.folder}/handoffs/ on ${braid.source?.branch ?? "the working tree"}`;
  const last = unfetched === null ? "" : " as last fetched";
  let note = "";
  if (unread !== null) {
    note = `note: ${REQUESTS_BRANCH} can't be read (${unread}); only ${own}${last} was read, and a newer hand-off may exist\n`;
  } else if (offline !== null) {
    note = `note: ${REQUESTS_BRANCH} couldn't be fetched (${offline}); read from its copy here and ${own}${last}, and a newer hand-off may exist\n`;
  } else if (unfetched !== null) {
    note = `note: the branches of braid ${number} couldn't be fetched (${unfetched}); ${own} was read${last}, and a newer hand-off may exist\n`;
  }
  const all = [...(newest === null ? [] : [newest]), ...checkpoints()];
  if (all.length === 0) {
    throw new UsageError(`${note}braid ${number} has no hand-off (${HANDOFFS_FOLDER}/${number}/ on ${REQUESTS_BRANCH}, or ${own})`);
  }
  return `${note}${all.map(shown).join("\n")}`;
}
