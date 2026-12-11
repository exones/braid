// `braid programme close <slug>` (0086/G): records that the user closed a finished programme, as src/braids/close.ts describes. The board's
// Close button records the same. The PM's own branch is never written: the record lives on `braid-requests`.
import { CLOSE_KEY, closeProgramme, closeProgrammeAsync } from "../braids/close.js";
import type { BoardData } from "../board/model.js";
import { fetchBranch } from "../braids/gitbranch.js";
import { REQUESTS } from "../braids/requests.js";
import { readPlansSync } from "../board/plans.js";
import { UsageError } from "./usage-error.js";
import { parse, str } from "./args.js";

const USAGE = "usage: braid programme close <slug> [--by user|pm] [--thread <id>]  (records that the programme is closed: who and when, on the request record; answers the PM's open close question when there is one)";

/** `braid programme close <slug>`. */
export function programmeCommand(root: string, args: readonly string[], now: Date = new Date()): string {
  const { positionals, values } = parse("braid programme", args, { by: { type: "string" }, thread: { type: "string" } });
  if (positionals[0] !== "close" || positionals.length !== 2) {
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
  try {
    const closed = closeProgramme(root, slug, by, now, str(values, "thread") ?? read.plan?.thread ?? null);
    return `${slug} closed by ${by} at ${now.toISOString()} (${closed.opened ? "recorded" : "answered the PM's close question"} ${closed.code})
${closed.warning === null ? "" : `warning: ${closed.warning}
`}`;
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
