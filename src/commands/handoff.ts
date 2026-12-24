// `braid handoff <number>`: the newest hand-off of a braid, from the record branch or the braid's own files, whichever is newer, so a fresh
// coordinator session on the main checkout finds it from the number alone. With `--file` it writes one (.agents/skills/braid/references/handoff.md).
import { resolve } from "node:path";
import { fetchBranch } from "../braids/gitbranch.js";
import { checkMoment, orKeep, readHandoffs, sendHandoff, type Handoff } from "../braids/handoffs.js";
import { now, threadShort } from "../braids/logs.js";
import { HANDOFFS_FOLDER, REQUESTS, REQUESTS_BRANCH } from "../braids/requests.js";
import { parse, str } from "./args.js";
import { input } from "./logs.js";
import { UsageError, normaliseId } from "./usage-error.js";

const USAGE = "usage: braid handoff <number>, or braid handoff <number> --file <path>|- [--moment <word>] [--thread <id>] to write one  (a braid number like 0008)";

function numberOf(raw: string): string {
  const id = normaliseId(raw);
  if (id.includes("/")) {
    throw new UsageError("braid handoff takes a braid number like 0008, not a strand");
  }
  return id;
}

export function handoffCommand(root: string, args: readonly string[], cwd: string = root, env: NodeJS.ProcessEnv = process.env): string {
  const { positionals, values } = parse("braid handoff", args, { file: { type: "string" }, moment: { type: "string" }, thread: { type: "string" } });
  const [raw] = positionals;
  if (positionals.length !== 1 || raw === undefined) {
    throw new UsageError(USAGE);
  }
  const file = str(values, "file");
  const moment = str(values, "moment");
  const given = str(values, "thread");
  if (file === undefined) {
    if (moment !== undefined || given !== undefined) {
      throw new UsageError(`--moment and --thread go with --file; ${USAGE}`);
    }
    return printNewest(root, numberOf(raw));
  }
  const text = input("braid handoff", values, cwd, undefined);
  const again = ["braid handoff", raw, ...(moment === undefined ? [] : ["--moment", moment]), ...(given === undefined ? [] : ["--thread", given])].join(" ");
  return orKeep(root, text, file === "-" ? undefined : resolve(cwd, file), again, () => {
    const number = numberOf(raw);
    if (readHandoffs(root, number).braid === undefined) {
      throw new UsageError(`no braid ${number}`);
    }
    if (given !== undefined && threadShort(given) === null) {
      throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${given}`);
    }
    // Without --thread it is the caller's own: the thread T3 runs this command in.
    return sendHandoff(root, { number, moment: checkMoment(moment ?? "hand-off"), thread: given ?? (env["T3CODE_THREAD_ID"] || null), text, at: now() });
  });
}

const shown = (h: Handoff): string => {
  const text = h.text();
  return `Read from: ${h.from}  ${h.path}\n\n${text.endsWith("\n") ? text : `${text}\n`}`;
};

/** The newest hand-off, then each checkpoint a paused item left on the record after it. */
function printNewest(root: string, number: string): string {
  // One written on another machine counts too; offline, what is here.
  fetchBranch(root, REQUESTS);
  const { braid, newest, checkpoints } = readHandoffs(root, number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  const all = [...(newest === null ? [] : [newest]), ...checkpoints];
  if (all.length === 0) {
    throw new UsageError(`braid ${number} has no hand-off (${HANDOFFS_FOLDER}/${number}/ on ${REQUESTS_BRANCH}, or ${braid.folder}/handoffs/ on ${braid.source?.branch ?? "the working tree"})`);
  }
  return all.map(shown).join("\n");
}
