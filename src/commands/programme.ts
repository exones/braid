// `braid programme close <slug>` (0086/G): records that the user closed a finished programme, as src/braids/close.ts describes. The board's
// Close button records the same. The PM's own branch is never written: the record lives on `braid-records`.
import { CLOSE_KEY, closeProgramme, closeProgrammeAsync } from "../braids/close.js";
import type { BoardData } from "../board/model.js";
import { fetchBranch, fetchBranchAsync } from "../braids/gitbranch.js";
import { REQUESTS } from "../braids/requests.js";
import { readPlans, readPlansSync } from "../board/plans.js";
import { availablePresets, baseTree, DEFAULT_PRESET, parsePreset, projectDefault } from "../braids/autonomy.js";
import { SHIPPED_PRESETS } from "../braids/presets.js";
import { mainBranch } from "./start.js";
import { autonomyText, effectiveAutonomy, effectiveText, type PlanAutonomy, type PlanRow } from "../braids/plan.js";
import { sameThread } from "../braids/logs.js";
import { autonomyOnOrigin, behindNote, editAutonomy, editAutonomyAsync, planBranch } from "../braids/planqueue.js";
import { markNoChange } from "../trace/nochange.js";
import { recordStatuses } from "./braids.js";
import { etaAt } from "./requests.js";
import { UsageError } from "./usage-error.js";
import { parse, str } from "./args.js";

const USAGE =
  "usage: braid programme close <slug> [--by user|pm] [--thread <id>]  (records that the programme is closed: who and when, on the request record; answers the PM's open close question when there is one)\n" +
  "   or: braid programme autonomy <slug> [<preset>|none [--until <iso|16:30|2h> [--then <preset>]] [--by user|pm]]  (prints, or sets with one commit on pm/<slug>, the programme's autonomy)\n" +
  "   or: braid programme take|add-braid|start-next|limit|log  (the PM's commands: braid programme take --help)";

/** `braid programme close <slug>` and `braid programme autonomy <slug> …`. */
export function programmeCommand(root: string, args: readonly string[], now: Date = new Date(), env: NodeJS.ProcessEnv = process.env): string {
  const { positionals, values } = parse("braid programme", args, { by: { type: "string" }, thread: { type: "string" }, until: { type: "string" }, then: { type: "string" } });
  if (positionals[0] === "autonomy") {
    return autonomyCommand(root, positionals.slice(1), values, now, env);
  }
  if (positionals[0] !== "close" || positionals.length !== 2 || values["until"] !== undefined || values["then"] !== undefined) {
    throw new UsageError(USAGE);
  }
  const slug = (positionals[1] ?? "").replace(/^pm\//, "");
  const by = str(values, "by") ?? "user";
  if (by !== "user" && by !== "pm") {
    throw new UsageError(`--by is user or pm; got: ${by}`);
  }
  const read = readPlansSync(root).find((p) => p.slug === slug);
  if (read === undefined) {
    throw new UsageError(`no programme ${slug}: no pm/${slug} branch with a plan; nothing changed`);
  }
  fetchBranch(root, REQUESTS);
  const unfinished = unfinishedRows(root, read.plan?.rows ?? []);
  try {
    const closed = closeProgramme(root, slug, by, now, str(values, "thread") ?? read.plan?.thread ?? null);
    return `${slug} closed by ${by} at ${now.toISOString()} (${closed.opened ? "recorded" : "answered the PM's close question"} ${closed.code})
${closed.warning === null ? "" : `warning: ${closed.warning}
`}${unfinished}`;
  } catch (e) {
    throw new UsageError(e instanceof Error ? e.message : String(e));
  }
}

/**
 * The lines closing an unfinished programme prints (xqn5): closing stays the user's act (D0086.8), so it only warns. A `dropped` row, or one
 * whose braid reads Done or Dropped from the record, is finished. A row the plan marks `done` whose braid the record says otherwise is named
 * apart, with what the record says. No GitHub read: a braid done only by a merged PR the record lacks is named too, so the words say
 * "recorded" and "the record says".
 */
function unfinishedRows(root: string, rows: readonly PlanRow[]): string {
  try {
    const statuses = recordStatuses(root);
    const name = (r: PlanRow) => `${r.row} ${r.braid === null ? "" : `${r.braid} `}${r.title}`;
    const open: PlanRow[] = [];
    let marked = "";
    for (const r of rows) {
      const status = r.braid === null ? undefined : statuses.get(r.braid);
      if (r.state === "dropped" || status === "Done" || status === "Dropped") {
        continue;
      }
      if (r.state !== "done") {
        open.push(r);
      } else if (status !== undefined) {
        marked += `warning: ${name(r)}: the plan marks it done, but the record says ${status}\n`;
      }
    }
    return `${open.length === 0 ? "" : `warning: ${open.length} row${open.length === 1 ? " isn't" : "s aren't"} recorded done: ${open.map(name).join("; ")}\n`}${marked}`;
  } catch (e) {
    return `warning: whether every row is done couldn't be read: ${e instanceof Error ? e.message : String(e)}\n`;
  }
}

/** `2026-12-19T18:00:00+01:00`: the moment in this machine's time zone, with its offset, as the plan writes an until-time. */
export function isoWithOffset(at: Date): string {
  const off = -at.getTimezoneOffset();
  const local = new Date(at.getTime() + off * 60_000).toISOString().slice(0, 19);
  const abs = Math.abs(off);
  return `${local}${off >= 0 ? "+" : "-"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** The preset a programme falls back on: BRAID.md's `autonomy`, else the built-in default. */
export const programmeDefault = (root: string): string => projectDefault(root) ?? DEFAULT_PRESET;

/** The lines `braid programme autonomy <slug>` prints: the stored value, the preset now and when it changes. */
export function autonomyLines(slug: string, a: PlanAutonomy | null, now: Date, fallback: string): string {
  const e = effectiveAutonomy(a, now, fallback);
  return `pm/${slug} autonomy: ${a === null ? `none (the project default, ${fallback})` : autonomyText(a)}\nNow: ${effectiveText(e)}\n`;
}

/**
 * `braid programme autonomy <slug>` without a preset: the two lines, then the text of the preset in force now (0173/C), so the PM
 * reads its table. The preset files and the project default come from `origin/<main>` as last fetched, as `accept --programme`
 * reads them (the checkout's without that ref); a project file replaces a shipped preset of its name, as in `braid autonomy`.
 */
function printed(root: string, slug: string, a: PlanAutonomy | null, now: Date): string {
  const { ref, tree } = baseTree(root, mainBranch(root));
  const fallback = projectDefault(root, tree) ?? DEFAULT_PRESET;
  const name = effectiveAutonomy(a, now, fallback).name;
  const source = availablePresets(root, tree).get(name);
  const head = autonomyLines(slug, a, now, fallback);
  if (source === undefined) {
    throw new UsageError(`${head}autonomy preset ${name} does not exist${ref === null ? "" : ` on ${ref}`}; available: ${[...availablePresets(root, tree).keys()].join(", ")}`);
  }
  // A broken project file fails here as it fails braid check and braid autonomy: with its file and line.
  parsePreset(source.text, source.from === "shipped" ? `shipped preset ${source.name}` : source.from, source.name);
  const from = source.from === "shipped" ? "shipped with braid" : SHIPPED_PRESETS.has(source.name) ? `${source.from} (replaces the shipped one)` : source.from;
  return `${head}Text from: ${from}\n${ref === null ? "" : `Base: ${ref}\n`}\n${source.text.replace(/\r\n?/g, "\n").trimEnd()}\n`;
}
/** The value `preset [until [then]]` sets, checked: presets that exist, a then only with an until-time still to come; `none` removes it. */
export function nextAutonomy(root: string, preset: string, until: string | undefined, then: string | undefined, now: Date): PlanAutonomy | null {
  if (then !== undefined && until === undefined) {
    throw new UsageError("--then goes with --until: the then-preset starts at the until-time; nothing changed");
  }
  if (preset === "none") {
    if (until !== undefined) {
      throw new UsageError("none removes the programme's autonomy (the project default runs); it takes no --until or --then; nothing changed");
    }
    return null;
  }
  const available = availablePresets(root);
  for (const name of [preset, ...(then === undefined ? [] : [then])]) {
    if (!available.has(name)) {
      throw new UsageError(`autonomy preset ${name} does not exist; available: ${[...available.keys()].join(", ")}; nothing changed`);
    }
  }
  let at: string | null = null;
  if (until !== undefined) {
    const iso = etaAt(until, now);
    if (iso === null) {
      throw new UsageError(`--until is a time still to come: an ISO time (2026-12-19T18:00+01:00), a time today or tomorrow (16:30) or a duration (2h, 1d); got: ${until}; nothing changed`);
    }
    at = isoWithOffset(new Date(iso));
  }
  return { preset, until: at, then: then ?? null };
}

function autonomyCommand(root: string, positionals: readonly string[], values: ReturnType<typeof parse>["values"], now: Date, env: NodeJS.ProcessEnv): string {
  const [given, preset, ...extra] = positionals;
  if (given === undefined || extra.length > 0) {
    throw new UsageError(USAGE);
  }
  const slug = given.replace(/^pm\//, "");
  const until = str(values, "until");
  const then = str(values, "then");
  const by = str(values, "by") ?? "user";
  if (by !== "user" && by !== "pm") {
    throw new UsageError(`--by is user or pm; got: ${by}`);
  }
  // The plan as origin has it now: a change the board or another checkout made is read, not overwritten.
  fetchBranch(root, planBranch(slug));
  const read = readPlansSync(root).find((p) => p.slug === slug);
  if (read === undefined || read.plan === null) {
    throw new UsageError(read === undefined ? `no programme ${slug}: no pm/${slug} branch with a plan; nothing changed` : `pm/${slug}: the plan can't be read (${read.error ?? ""}); nothing changed`);
  }
  const fallback = programmeDefault(root);
  if (preset === undefined) {
    if (until !== undefined || then !== undefined || values["by"] !== undefined) {
      throw new UsageError(`--until, --then and --by go with a preset: braid programme autonomy ${slug} <preset> [--until <time> [--then <preset>]]`);
    }
    return printed(root, slug, read.plan.autonomy, now);
  }
  const next = nextAutonomy(root, preset, until, then, now);
  try {
    const w = editAutonomy(root, slug, next, by, now, sameThread(env["T3CODE_THREAD_ID"], read.plan.thread));
    if (w.commit === null) {
      markNoChange();
      return `pm/${slug} autonomy is already ${next === null ? "none" : autonomyText(next)}; nothing changed\n${autonomyLines(slug, next, now, fallback)}`;
    }
    return `pm/${slug} autonomy: ${w.before === null ? "none" : autonomyText(w.before)} → ${next === null ? "none" : autonomyText(next)}, by ${by === "pm" ? "the PM" : "the user"} (${w.commit.slice(0, 7)})\nNow: ${effectiveText(effectiveAutonomy(next, now, fallback))}\n${behindNote(w, slug)}`;
  } catch (e) {
    throw new UsageError(e instanceof Error ? e.message : String(e));
  }
}

/**
 * The board's `close` action (0086/G): the Close button on a programme card that says "Finished? Close it" (every counted row done), or
 * on a close question the PM asked. It records the close as the user's, through `closeProgrammeAsync`. `{ programme }`: the slug.
 */
export function closeAction(root: string, now: () => Date = () => new Date()): (body: unknown, board?: () => Promise<BoardData | null>) => Promise<unknown> {
  return async (body, board) => {
    const slug = typeof body === "object" && body !== null ? (body as Record<string, unknown>)["programme"] : undefined;
    if (typeof slug !== "string" || slug === "") {
      throw new UsageError("Close needs { programme }: the slug of the programme to close");
    }
    const data = board === undefined ? null : await board();
    const p = data?.programmes.find((x) => x.slug === slug);
    if (data !== null && p === undefined) {
      throw new UsageError(`Close: no programme ${slug}`);
    }
    if (p !== undefined && !p.closable && p.closed === null && p.section !== "finished" && p.asks.every((a) => a.key !== CLOSE_KEY)) {
      throw new UsageError(`Close: ${slug} still has rows that aren't done; nothing changed`);
    }
    try {
      const out = await closeProgrammeAsync(root, slug, "user", now(), p?.thread ?? null);
      return { ok: true, programme: slug, code: out.code, warning: out.warning };
    } catch (e) {
      throw new UsageError(e instanceof Error ? e.message : String(e));
    }
  };
}

/**
 * The board's `autonomy` action (0173/B): `{ programme, preset, until?, then? }`, the programme card's control. It is recorded as the
 * user's, through the CLI's checks and write; `preset: "none"` goes back to the project default.
 */
export function autonomyAction(root: string, now: () => Date = () => new Date()): (body: unknown) => Promise<unknown> {
  return async (body) => {
    const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const text = (key: string): string | undefined => (typeof b[key] === "string" && b[key] !== "" ? (b[key] as string) : undefined);
    const slug = text("programme");
    const preset = text("preset");
    if (slug === undefined || preset === undefined) {
      throw new UsageError("autonomy needs { programme, preset, until?, then? }");
    }
    const at = now();
    const next = nextAutonomy(root, preset, text("until"), text("then"), at);
    await fetchBranchAsync(root, planBranch(slug));
    const read = (await readPlans(root)).find((p) => p.slug === slug);
    if (read?.plan == null) {
      throw new UsageError(`Autonomy: no programme ${slug} with a readable plan; nothing changed`);
    }
    try {
      const w = await editAutonomyAsync(root, slug, next, "user", at);
      // Nothing to write can still mean an unpushed local commit that origin, which `accept --programme` reads, doesn't have.
      if (w.commit === null && (await autonomyOnOrigin(root, slug)) !== (next === null ? "none" : autonomyText(next))) {
        throw new UsageError(`Autonomy: the local pm/${slug} has this value but origin doesn't; push pm/${slug} first. Nothing was changed.`);
      }
      return { ok: true, programme: slug, commit: w.commit, warning: w.warning };
    } catch (e) {
      throw new UsageError(e instanceof Error ? e.message : String(e));
    }
  };
}
