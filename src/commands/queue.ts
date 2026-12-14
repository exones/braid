// `braid queue` (0145): a coordinator records that its braid waits on purpose for the PM's go, so the board shows it Queued
// instead of Working; `--lift` (or `braid launch`) closes it, and with no number it lists the queued braids for the PM's digest.
// The record is a request on `braid-requests` (src/braids/requests.ts, `isQueued`).
import { age, isQueued, liftQueue, loadRequests, openRequest, QUEUE_OPEN, type Request, type Who } from "../braids/requests.js";
import { threadShort } from "../braids/logs.js";
import { UsageError } from "./usage-error.js";
import { parse, readText, str } from "./edit.js";
import { etaAt, hostThread, itemId, pmOfBraid, threadOf, type RequestOptions } from "./requests.js";
import { localPrefixes, scrub } from "../braids/cleanup-request.js";

const USAGE = 'usage: braid queue <number> "<what it waits for>" --for pm [--until <iso|16:30|2h>] --thread <id> | braid queue <number> --lift [--by pm|coordinator] | braid queue';

/** `2026-12-08 18:00Z`. */
const stamp = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;

const warned = (warning: string | null): string => (warning === null ? "" : `warning: ${warning}\n`);

/** The open queued records, oldest first: one line each for the PM's digest and `braid status`. */
export function queueList(requests: readonly Request[], now: Date): string {
  const open = requests.filter((r) => r.state === "open" && isQueued(r)).sort((a, b) => a.at.localeCompare(b.at));
  if (open.length === 0) {
    return "No braid is queued.\n";
  }
  const rows = open.map((r) => {
    const until = isQueued(r) && r.queue.until !== null ? `${stamp(r.queue.until)}${now.getTime() >= Date.parse(r.queue.until) ? " (passed)" : ""}` : "-";
    return [r.id.slice(0, 4), "PM's go", `${stamp(r.at)} (${age(r.at, now)})`, until, r.thread === null ? "-" : (threadShort(r.thread) ?? r.thread), r.text];
  });
  const head = ["Braid", "Reason", "Since", "Until", "Thread", "Waits for"];
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => (row[i] ?? "").length)));
  const line = (cells: readonly string[]): string => cells.map((cell, i) => (i === cells.length - 1 ? cell : cell.padEnd(widths[i] ?? 0))).join("  ").trimEnd();
  return `${[line(head), ...rows.map(line)].join("\n")}\n${open.length} queued for the PM's go.\n`;
}

/** Who lifts a queue: `--by pm|coordinator`, the coordinator when not given. */
function liftedBy(values: Parameters<typeof str>[0]): Who {
  const by = str(values, "by") ?? "coordinator";
  if (by !== "pm" && by !== "coordinator") {
    throw new UsageError(`--by is pm or coordinator; got: ${by}`);
  }
  return by;
}

export function queueCommand(root: string, args: readonly string[], opts: RequestOptions = {}): string {
  const { positionals, values } = parse("braid queue", args, { for: { type: "string" }, until: { type: "string" }, thread: { type: "string" }, lift: { type: "boolean" }, by: { type: "string" }, file: { type: "string" } });
  const now = (opts.now ?? (() => new Date()))();
  if (positionals.length === 0 && values["lift"] !== true) {
    if (Object.keys(values).length > 0) {
      throw new UsageError(USAGE);
    }
    return queueList(loadRequests(root), now);
  }
  const number = itemId(root, positionals[0], "braid queue");
  if (number.includes("/")) {
    throw new UsageError(`braid queue takes a braid number, not a strand (${number}): the braid waits, its strands with it; nothing changed`);
  }
  if (values["lift"] === true) {
    if (positionals.length !== 1 || str(values, "for") !== undefined || str(values, "until") !== undefined) {
      throw new UsageError(USAGE);
    }
    const by = liftedBy(values);
    const out = liftQueue(root, number, by, `lifted by the ${by === "pm" ? "PM" : "coordinator"}`, now);
    return out.lifted.length === 0 ? `${number} has no open queue; nothing changed\n` : `Lifted the queue of ${number} (by the ${by === "pm" ? "PM" : "coordinator"}): ${out.lifted.join(", ")}.\n${warned(out.warning)}`;
  }
  if (str(values, "by") !== undefined) {
    throw new UsageError("--by goes with --lift; a queue is the coordinator's");
  }
  const file = str(values, "file");
  if (positionals.length !== (file === undefined ? 2 : 1)) {
    throw new UsageError(USAGE);
  }
  const text = (file === undefined ? (positionals[1] ?? "") : readText({ file })).replace(/\s+/g, " ").trim();
  if (text === "") {
    throw new UsageError("braid queue: say what the braid waits for; nothing opened");
  }
  if (str(values, "for") !== "pm") {
    throw new UsageError(`braid queue: --for pm (the PM's go) is the one reason a coordinator records; got: ${str(values, "for") ?? "nothing"}; nothing opened`);
  }
  const raw = str(values, "until");
  const until = raw === undefined ? null : etaAt(raw, now);
  if (raw !== undefined && until === null) {
    throw new UsageError(`--until is a time still to come: an ISO time (2026-12-12T09:00), a time today or tomorrow (16:30) or a duration (2h, 1d); got: ${raw}; nothing opened`);
  }
  const thread = threadOf(values) ?? hostThread(opts);
  if (thread === null) {
    throw new UsageError("braid queue needs --thread <your thread id> (the coordinator's): the PM's go and the board's reminder name it; nothing opened");
  }
  const pm = pmOfBraid(root, number);
  const opened = openRequest(root, { id: number, kind: "question", text: scrub(text, localPrefixes(root, [])), at: now.toISOString(), thread, to: "self", doneWhen: until === null ? QUEUE_OPEN : `time:${until}`, queue: { for: "pm", until }, ...(pm === null ? {} : { pm }) });
  const replaced = opened.replaced.length === 0 ? "" : `Replaced ${opened.replaced.join(", ")}.\n`;
  const noPm = pm === null ? "warning: the brief names no PM (PM-run (thread <id>)), so a passed until time reminds the programme's PM, if any\n" : "";
  return `Queued ${number} for the PM's go${until === null ? "" : ` until ${stamp(until)}`} (${opened.handle}).\n${replaced}${noPm}${warned(opened.warning)}`;
}
