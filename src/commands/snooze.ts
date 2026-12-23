// `braid snooze` and the board's `snooze` action (0183/C, docs/cli.md "Snooze", docs/board.md "Snooze"): the user puts off one
// question, or a whole programme, until a time, or brings it back. A snooze is the user's alone: an agent records one only when the
// user said so. Recorded on `braid-requests` (src/braids/snoozes.ts); the board tells the askers once (src/board/snoozetell.ts).
import { fetchBranch, fetchBranchAsync } from "../braids/gitbranch.js";
import { handleOf, isWait, loadRecord, loadRecordAsync, programmeOf, REQUESTS, type Request } from "../braids/requests.js";
import { parseUntil, untilProblem, untilWords } from "../braids/snooze.js";
import { snoozeOffThread, writeSnooze } from "../braids/snoozes.js";
import type { Action } from "./board.js";
import { boardCode, namedCode, programmeBranch } from "./requests.js";
import { parse, str } from "./edit.js";
import { UsageError } from "./usage-error.js";

export const SNOOZE_USAGE = "usage: braid snooze <name|code>|pm/<slug> --until <tomorrow|next-week|<n>d|<n>h|<date>|<date> <hh:mm>|<iso>> | --lift  (the user's: record one only when the user said so; tomorrow, <n>d, next-week and a date mean 09:00 local time)";

const fail = (message: string): never => {
  throw new UsageError(message);
};

/** What a snooze is of: a request (its code and handle) or a programme. */
type Target = { readonly code: string; readonly handle: string } | { readonly slug: string };

/** A request a snooze may name: open, and not a wait (which asks nobody). */
function checked(r: Request | undefined, raw: string, command: string): Target {
  if (r === undefined) {
    return fail(`${command}: no request ${raw} in this project; nothing changed`);
  }
  if (r.state !== "open") {
    return fail(`${command}: ${handleOf(r)} (${r.id}) is already ${r.state}; nothing changed`);
  }
  if (isWait(r)) {
    return fail(`${command}: ${handleOf(r)} (${r.id}) is a wait that asks nobody; nothing changed`);
  }
  return { code: r.code, handle: handleOf(r) };
}

/** The end a `--until` names, checked: not in the past, not over a year away. */
export function untilFrom(raw: string, now: Date, command: string): string {
  const at = parseUntil(raw, now) ?? fail(`${command}: --until ${raw} is no time; give tomorrow, next-week, 3d, 5h, 2026-12-28, "2026-12-28 14:30" or an ISO time; nothing changed`);
  const problem = untilProblem(at, now);
  return problem === null ? at.toISOString() : fail(`${command}: --until ${raw} can't be a snooze's end: ${problem}; nothing changed`);
}

/** The line a snooze or bring-back prints. */
function said(t: Target, until: string | null, warning: string | null): string {
  const what = "slug" in t ? `pm/${t.slug}` : t.handle;
  const line = until === null
    ? `${what} brought back: it shows again at once; nobody is sent anything`
    : `${what} snoozed until ${untilWords(until)} (${until}): ${"slug" in t ? "its questions, and any opened until then, stay" : "it stays"} out of the board's list, counts and pushes; the board tells ${"slug" in t ? "its PM and each asking thread" : "its asker"} once`;
  return `${line}\n${warning === null ? "" : `warning: ${warning}\n`}`;
}

/** `braid snooze <name|code>|pm/<slug> --until <when> | --lift`. */
export function snoozeCommand(root: string, args: readonly string[], opts: { readonly now?: () => Date } = {}): string {
  const { positionals, values } = parse("braid snooze", args, { until: { type: "string" }, lift: { type: "boolean" } });
  const lift = values["lift"] === true;
  const raw = str(values, "until");
  if (positionals.length !== 1 || lift === (raw !== undefined)) {
    throw new UsageError(SNOOZE_USAGE);
  }
  const name = positionals[0] ?? "";
  const now = (opts.now ?? (() => new Date()))();
  const until = raw === undefined ? null : untilFrom(raw, now, "braid snooze");
  fetchBranch(root, REQUESTS);
  const slug = programmeOf(name);
  let target: Target;
  if (slug !== null) {
    if (!programmeBranch(root, slug)) {
      throw new UsageError(`braid snooze: pm/${slug} is not a programme of this project; nothing changed`);
    }
    target = { slug };
  } else {
    const code = namedCode(root, name, "braid snooze");
    target = checked(loadRecord(root).requests.find((r) => r.code === code), name, "braid snooze");
  }
  const w = writeSnooze(root, "slug" in target ? `pm/${target.slug}` : target.code, until, now.toISOString(), "cli");
  return said(target, until, w.warning);
}

/**
 * The board's `snooze` action (0183/C): `{ handle, until }` or `{ programme, until }` snoozes a question or a programme until an ISO
 * time the page computed in the user's local time; `{ handle, lift: true }` or `{ programme, lift: true }` brings it back. A request no
 * longer open, a wait, an unknown programme, a past time or one over a year away is refused with the reason.
 */
export function snoozeAction(root: string, now: () => Date = () => new Date()): Action {
  return async (body) => {
    const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const handle = typeof b["handle"] === "string" && b["handle"].trim() !== "" ? b["handle"] : null;
    const slug = typeof b["programme"] === "string" && /^[a-z0-9][a-z0-9-]*$/.test(b["programme"]) ? b["programme"] : null;
    const lift = b["lift"] === true;
    if ((handle === null) === (slug === null) || (lift === (typeof b["until"] === "string"))) {
      throw new UsageError("snooze needs { handle | programme, until: <iso> } or { handle | programme, lift: true }");
    }
    const at = now();
    let until: string | null = null;
    if (!lift) {
      const when = new Date(b["until"] as string);
      const problem = untilProblem(when, at);
      if (problem !== null) {
        throw new UsageError(`Snooze: ${problem}; nothing changed`);
      }
      until = when.toISOString();
    }
    let target: Target;
    if (slug !== null) {
      if (!programmeBranch(root, slug)) {
        throw new UsageError(`Snooze: pm/${slug} is not a programme of this project; nothing changed`);
      }
      target = { slug };
    } else {
      await fetchBranchAsync(root, REQUESTS);
      const code = await boardCode(root, handle ?? "", "Snooze");
      target = checked((await loadRecordAsync(root)).requests.find((r) => r.code === code), handle ?? "", "Snooze");
    }
    const w = await snoozeOffThread({ told: false, args: [root, "slug" in target ? `pm/${target.slug}` : target.code, until, at.toISOString(), "board"] });
    return { ok: true, of: "slug" in target ? `pm/${target.slug}` : target.handle, until, warning: w.warning };
  };
}
