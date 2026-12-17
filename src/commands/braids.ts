import { finished, STATUSES, type Brief } from "../braids/brief.js";
import type { Said } from "./inbox.js";
import { INBOX_SPEC, openCounts } from "../inbox/branch.js";
import { prefetchTips } from "../braids/gitbranch.js";
import { REQUESTS } from "../braids/requests.js";
import { ROLES, threadTitle, titleRepoName, type TitleRole } from "../braids/title.js";
import { programmeOf, recordThread } from "../trace/record.js";
import { traceRole } from "../trace/threads.js";
import { loadKnownBraids, loadOpenBraids } from "../braids/branches.js";
import { lastMove, loadLifecycle, withStatuses } from "../braids/lifecycle.js";
import { fetchRemotes } from "../braids/numbers.js";
import { assertReadable, loadBraidsStrict, type Braid, type Item, type Strand } from "../braids/store.js";
import { readCacheMs } from "../board/ghcache.js";
import { withAcceptedPrs } from "../board/accepted-prs.js";
import { readPrStates, runGh, type GhRunner, type Github } from "../board/github.js";

import { normaliseId, UsageError } from "./usage-error.js";

export { normaliseId, UsageError };

const STATUS_WIDTH = Math.max(...STATUSES.map((s) => s.length));

function strandLine(strand: Strand, withDeps = false): string {
  const order = strand.brief.order === null ? "-" : String(strand.brief.order);
  const deps = withDeps && strand.brief.dependencies.length > 0 ? `  (needs ${strand.brief.dependencies.join(", ")})` : "";
  return `  ${strand.brief.id.padEnd(6)}  ${strand.brief.status.padEnd(STATUS_WIDTH)}  ${order.padStart(2)}  ${strand.brief.title}${deps}`;
}

/** The items' PRs as `live` reads them: the PR listing, and each accepted item's PR the listing missed. */
export function livePrs(root: string, gh: GhRunner = runGh, cacheMs?: number): Github {
  return withAcceptedPrs(root, readPrStates(root, gh, cacheMs), loadLifecycle(root), gh);
}

/**
 * Each item's status as every reader sees it (src/braids/lifecycle.ts `statusOf`): the record's events, the PRs
 * when GitHub can be read, and the stored status. Without GitHub, a merged item shows its stored status.
 */
export function live(root: string, braids: readonly Braid[], gh: GhRunner = runGh, cacheMs?: number): Braid[] {
  const life = loadLifecycle(root);
  const github = livePrs(root, gh, cacheMs);
  const prs = github.status.state === "ok" ? github.prs : new Map();
  return braids.map((b) => withStatuses(b, life, prs));
}

/** The age of a GitHub answer a read command may use: the short cache for the real `gh`, never for a test's. */
const readAge = (gh: GhRunner): number | undefined => (gh === runGh ? readCacheMs() : undefined);

/**
 * Each braid's status as `braid status` and `braid list` read it (`live`: the record, the PRs, the stored status), wherever
 * the braid lives: what `braid check --plan` compares a row with (0174/A, eybz).
 */
export function liveStatuses(root: string, gh: GhRunner = runGh): Map<string, Brief["status"]> {
  // `live` reads GitHub with the read commands' short cache.
  return new Map(live(root, loadKnownBraids(root), gh, readAge(gh)).map((b) => [b.number, b.brief.status]));
}

export function listBraids(root: string, gh: GhRunner = runGh): string {
  // The requests record and the inbox are both read below: one process names the tips of both (0152/J).
  prefetchTips(root, [REQUESTS, INBOX_SPEC]);
  const braids = live(root, loadBraidsStrict(root), gh, readAge(gh));
  const lines: string[] = [];
  if (braids.length === 0) {
    lines.push("No braids.");
  }
  // A dropped item is left out (0162/A): `braid list --dropped` lists those.
  for (const braid of braids.filter((b) => b.brief.status !== "Dropped")) {
    lines.push(`${braid.brief.id}  ${braid.brief.status.padEnd(STATUS_WIDTH)}  ${braid.brief.title}`);
    for (const strand of braid.strands.filter((s) => s.brief.status !== "Dropped")) {
      lines.push(strandLine(strand));
    }
  }
  const dropped = braids.flatMap((b) => [b, ...b.strands]).filter((i) => i.brief.status === "Dropped").length;
  if (dropped > 0) {
    lines.push("", `Dropped: ${dropped} (braid list --dropped)`);
  }
  const inbox = openCounts(root);
  lines.push("", `Inbox: ${inbox.leftovers} leftovers, ${inbox.ideas} ideas`);
  return `${lines.join("\n")}\n`;
}

/**
 * `braid list --dropped`: every dropped braid and strand, wherever it lives, with the why its drop recorded
 * (`braid drop --why`); an item dropped in its brief alone shows "no reason recorded".
 */
export function listDropped(root: string, gh: GhRunner = runGh): string {
  const life = loadLifecycle(root);
  const why = (id: string): string => {
    const move = lastMove(life.get(id));
    return move?.kind === "dropped" && move.why !== "" ? move.why : "no reason recorded";
  };
  const lines = live(root, loadKnownBraids(root), gh, readAge(gh)).flatMap((b) => [
    ...(b.brief.status === "Dropped" ? [`${b.brief.id}  ${b.brief.title}`, `  why: ${why(b.number)}`] : []),
    ...b.strands.filter((s) => s.brief.status === "Dropped").map((s) => [`${s.brief.id}  ${s.brief.title}`, `  why: ${why(s.brief.id)}`]).flat(),
  ]);
  return lines.length === 0 ? "No dropped items.\n" : `${lines.join("\n")}\n`;
}

const GOAL_LIMIT = 300;

/** The first paragraph of the `## Goal` section, cut at about `GOAL_LIMIT` characters at a word. */
function goalParagraph(braid: Braid): string {
  const goal = braid.brief.sections.find((s) => s.title === "Goal")?.text ?? "";
  const text = (goal.split(/\n\s*\n/)[0] ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= GOAL_LIMIT) {
    return text;
  }
  const cut = text.slice(0, GOAL_LIMIT);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), GOAL_LIMIT / 2))}...`;
}

/** `braid list --open`: every braid that is not Done, wherever it lives, with the start of its goal. */
export function listOpen(root: string, fetch: boolean, gh: GhRunner = runGh): Said {
  let stderr = "";
  if (fetch) {
    try {
      fetchRemotes(root);
    } catch (error) {
      stderr = `warning: ${error instanceof Error ? error.message : String(error)}; going on with what is local\n`;
    }
  }
  const braids = live(root, loadKnownBraids(root), gh, readAge(gh)).filter((b) => !finished(b.brief.status));
  if (braids.length === 0) {
    return { stdout: "No open braids.\n", stderr };
  }
  const blocks = braids.map((braid) => {
    const lines = [`${braid.brief.id}  ${braid.brief.status}  ${braid.brief.title}`, `  read from: ${braid.source?.branch ?? "main"}`];
    if (braid.brief.related.length > 0) {
      lines.push(`  related: ${braid.brief.related.join(", ")}`);
    }
    const goal = goalParagraph(braid);
    if (goal !== "") {
      lines.push("", `  ${goal}`);
    }
    if (braid.strands.length > 0) {
      lines.push("", ...braid.strands.map((s) => strandLine(s)));
    }
    return lines.join("\n");
  });
  return { stdout: `${blocks.join("\n\n")}\n`, stderr };
}

/** `Open braids: <n> (braid list --open)`, the last line of `braid new`. */
export function openBraidsLine(root: string, gh: GhRunner = runGh): string {
  return `Open braids: ${loadOpenBraids(root, (b) => live(root, b, gh)).length} (braid list --open)\n`;
}

function fields(brief: Brief): string[] {
  const none = (values: readonly string[]) => (values.length === 0 ? "none" : values.join(", "));
  const lines = [
    `Status: ${brief.status}`,
    `Labels: ${none(brief.labels)}`,
    `Dependencies: ${none(brief.dependencies)}`,
    `Order: ${brief.order === null ? "none" : String(brief.order)}`,
  ];
  if (brief.delivery !== null) {
    lines.push(`Delivery: ${brief.delivery}`);
  }
  if (brief.autonomy !== null) {
    lines.push(`Autonomy: ${brief.autonomy}`);
  }
  return lines;
}

function files(item: Item): string[] {
  return [
    `Folder: ${item.folder}`,
    `Report: ${item.hasReport ? "report.md" : "none"}`,
    `Logs: ${item.logs.length === 0 ? "none" : ""}`,
    ...item.logs.map((log) => `  ${log}`),
  ].map((line) => line.trimEnd());
}

function render(item: Item, extra: string[]): string {
  const brief = item.brief;
  const body = brief.body.trim();
  const from = item.source === null ? [] : [`Read from: ${item.source.branch}`];
  const lines = [`${brief.id}  ${brief.title}`, "", ...fields(brief), ...from, ...files(item), ...extra];
  if (body !== "") {
    lines.push("", body);
  }
  return `${lines.join("\n")}\n`;
}

/** `braid title <id> --role <role>`: the full thread title of an item; its name is the brief's title, exactly. */
export function titleCommand(root: string, args: readonly string[], home?: string): string {
  const at = args.indexOf("--role");
  const role = at === -1 ? undefined : args[at + 1];
  const th = args.indexOf("--thread");
  const thread = th === -1 ? undefined : args[th + 1];
  const rest = args.filter((_, i) => i !== at && i !== at + 1 && (th === -1 || (i !== th && i !== th + 1)));
  if (rest.length !== 1 || role === undefined || !Object.hasOwn(ROLES, role) || (th !== -1 && (thread === undefined || thread === "" || thread.startsWith("-")))) {
    throw new UsageError(`usage: braid title <id> --role ${Object.keys(ROLES).join("|")} [--thread <thread id>]`);
  }
  const id = normaliseId(rest[0] ?? "");
  const [number, letter] = id.split("/");
  // As `braid view` reads: a braid that exists only on its braid branch (or a plan branch) has a title too.
  const braid = loadKnownBraids(root, number).find((b) => b.number === number);
  const item = letter === undefined ? braid : braid?.strands.find((s) => s.letter === letter);
  if (item === undefined) {
    throw new UsageError(`no item ${id}`);
  }
  assertReadable(item);
  const repo = titleRepoName(root);
  const title = threadTitle(repo, id, role as TitleRole, item.brief.title);
  // With tracing on, the thread is tied by its id, else by this title (the collector matches the session's title).
  recordThread(
    () => ({ thread: thread ?? `title:${title}`, project: repo, programme: programmeOf(root, number ?? ""), braid: number ?? null, strand: letter ?? null, role: traceRole(role), title, tied: "title", at: Date.now() }),
    home,
  );
  return `${title}
`;
}

/**
 * `Linked from:` for `braid view --links`: the open braids whose `related` names this braid, with
 * titles, read from every source `braid list --open` reads, since a link is stored one way only.
 */
function linkedFrom(root: string, braid: Braid, gh: GhRunner): string[] {
  const from = live(root, loadKnownBraids(root), gh, readAge(gh)).filter(
    (b) => !finished(b.brief.status) && b.number !== braid.number && b.brief.related.includes(braid.number),
  );
  return from.length === 0 ? ["Linked from: none"] : ["Linked from:", ...from.map((b) => `  ${b.number}  ${b.brief.title}`)];
}

/** `braid view <id>`: the item's live copy, read from that braid number's branches and the working tree. */
export function viewItem(root: string, raw: string | undefined, links = false, gh: GhRunner = runGh): string {
  if (raw === undefined) {
    throw new UsageError("braid view needs an id, like 0002 or 0002/A");
  }
  const id = normaliseId(raw);
  const [number, letter] = id.split("/");
  // The live copy, as `braid list --open` shows it: a newer one on a branch wins over the working tree's.
  const braid: Braid | undefined = live(root, loadKnownBraids(root, number), gh, readAge(gh)).find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  if (letter === undefined) {
    const strands =
      braid.strands.length === 0 ? ["Strands: none"] : ["Strands:", ...braid.strands.map((s) => strandLine(s, true))];
    const related = `Related: ${braid.brief.related.length === 0 ? "none" : braid.brief.related.join(", ")}`;
    return render(braid, [related, ...(links ? linkedFrom(root, braid, gh) : []), ...strands]);
  }
  if (links) {
    throw new UsageError("--links shows the braids that link to a braid; give a braid id like 0002, not a strand");
  }
  const strand = braid.strands.find((s) => s.letter === letter);
  if (strand === undefined) {
    throw new UsageError(`no strand ${id}`);
  }
  assertReadable(strand);
  return render(strand, [`Braid: ${braid.brief.id}  ${braid.brief.title}`]);
}
