import { finished, STATUSES, type Brief } from "../braids/brief.js";
import type { Said } from "./inbox.js";
import { INBOX_SPEC, openCounts } from "../inbox/branch.js";
import { prefetchTips } from "../braids/gitbranch.js";
import { REQUESTS } from "../braids/requests.js";
import { ROLES, threadTitle, titleRepoName, type TitleRole } from "../braids/title.js";
import { programmeOf, recordThread } from "../trace/record.js";
import { traceRole } from "../trace/threads.js";
import { loadKnownBraids } from "../braids/branches.js";
import { lastMove, loadLifecycle, withStatuses } from "../braids/lifecycle.js";
import { statusWord } from "../braids/brief.js";
import { fetchRemotes } from "../braids/numbers.js";
import { assertReadable, loadBraidsStrict, type Braid, type Item, type Strand } from "../braids/store.js";
import { readCacheMs } from "../board/ghcache.js";
import { keptMerges, lifeOf, withAcceptedPrs } from "../board/accepted-prs.js";
import { readPrStates, runGh, type GhRunner, type Github } from "../board/github.js";
import { requireAnswered } from "../board/ghfailure.js";
import type { T3, T3Runner } from "../board/t3.js";
import type { SignIn } from "../t3/live.js";

import { isStale, lastActivity } from "../braids/stale.js";

import { normaliseId, UsageError } from "./usage-error.js";

export { normaliseId, UsageError };

const STATUS_WIDTH = Math.max(...STATUSES.map((s) => s.length));

function strandLine(strand: Strand, withDeps = false): string {
  const order = strand.brief.order === null ? "-" : String(strand.brief.order);
  const deps = withDeps && strand.brief.dependencies.length > 0 ? `  (needs ${strand.brief.dependencies.join(", ")})` : "";
  return `  ${strand.brief.id.padEnd(6)}  ${(strand.unreadable === undefined ? strand.brief.status : "unreadable").padEnd(STATUS_WIDTH)}  ${order.padStart(2)}  ${strand.brief.title}${deps}`;
}

/**
 * Each item's status as every reader sees it (src/braids/lifecycle.ts `statusOf`): the record's events, the PRs
 * when GitHub can be read, and the stored status. Without GitHub, a merged item shows its stored status.
 * For printing only: what GitHub didn't answer is said on standard error. A command that decides takes `liveDeciding`.
 */
export function live(root: string, braids: readonly Braid[], gh: GhRunner = runGh, cacheMs?: number, bounded = false): Braid[] {
  const read = liveRead(root, braids, gh, cacheMs, bounded);
  sayUnread(read.github);
  return read.braids;
}

/** `live` for a command that decides from it: refused when GitHub didn't answer for one of the items (`requireAnswered`). */
export function liveDeciding(root: string, braids: readonly Braid[], gh: GhRunner = runGh): Braid[] {
  const read = liveRead(root, braids, gh);
  requireAnswered(read.github);
  return read.braids;
}

/** How long a hold waits for GitHub, all of its calls together. */
export const HOLD_LIMIT_MS = 5_000;

/**
 * `gh` for one hold: its calls share `HOLD_LIMIT_MS` from the first one, and past that none is made. A hold is the user's stop,
 * so it never waits long.
 */
export function holdGh(gh: GhRunner = runGh): GhRunner {
  let until: number | undefined;
  return (root, args) => {
    until ??= Date.now() + HOLD_LIMIT_MS;
    const left = until - Date.now();
    return left > 0 ? gh(root, args, left) : { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync gh ETIMEDOUT"), { code: "ETIMEDOUT" }) };
  };
}

/**
 * The braids as a hold reads them; it never refuses. A braid GitHub didn't answer for counts as open: neither a stored Done nor
 * an old answer makes it done, only the record or a merge GitHub already confirmed. `unanswered` are those, to be named.
 * `gh` is a `holdGh`.
 */
export function liveHolding(root: string, braids: readonly Braid[], gh: GhRunner): { readonly braids: Braid[]; readonly unanswered: readonly string[]; readonly github: Github } {
  const read = liveRead(root, braids, gh);
  const { status, unread } = read.github;
  const all = status.state === "unavailable" && status.absent !== true;
  const ids = new Set(unread?.ids.map((id) => id.slice(0, 4)));
  if (!all && ids.size === 0) {
    return { braids: read.braids, unanswered: [], github: read.github };
  }
  const confirmed = new Map([...keptMerges(root, read.life), ...(read.github.status.state === "ok" ? read.github.prs : [])]);
  const unstamped = <T extends { readonly brief: Braid["brief"] }>(item: T): T => (statusWord(item.brief.status) === "Done" ? { ...item, brief: { ...item.brief, status: "Planned" as const } } : item);
  const unanswered: string[] = [];
  const out = braids.map((braid, i) => {
    if (!all && !ids.has(braid.number)) {
      return read.braids[i] as Braid;
    }
    const sure = withStatuses({ ...unstamped(braid), strands: braid.strands.map(unstamped) }, read.life, confirmed);
    const stored = withStatuses(braid, read.life, confirmed);
    const is = finished(sure.brief.status) || finished(stored.brief.status) ? sure : stored;
    if (!finished(is.brief.status)) {
      unanswered.push(braid.number);
    }
    return is;
  });
  return { braids: out, unanswered: unanswered.sort(), github: read.github };
}

/** What a hold's reply says of the braids it holds that GitHub didn't answer for; null when it answered for all of them. */
export function heldAsOpen(braids: readonly string[]): string | null {
  const named = [...braids].sort();
  const more = named.length > 10 ? ` and ${named.length - 10} more` : "";
  return named.length === 0 ? null : `GitHub didn't answer for ${named.slice(0, 10).join(", ")}${more}: held as if open`;
}

/** A printing command's note when GitHub didn't answer; the lookups that got none name themselves (`withAcceptedPrs`). */
function sayUnread(github: Github): void {
  if (github.status.state === "unavailable" && github.status.absent !== true) {
    process.stderr.write(`note: GitHub could not be read (${github.status.reason}); statuses are as stored\n`);
  }
}

/**
 * `live`, with the record and the GitHub read it used. PRs outside the list are looked up only for `braids` (`lifeOf`);
 * `bounded`, for a list of the whole project that only prints, stops after a fixed number of them.
 */
function liveRead(root: string, braids: readonly Braid[], gh: GhRunner, cacheMs?: number, bounded = false): { braids: Braid[]; life: ReturnType<typeof loadLifecycle>; github: Github } {
  const life = loadLifecycle(root);
  const github = withAcceptedPrs(root, readPrStates(root, gh, cacheMs), lifeOf(life, braids), gh, { bounded, braids });
  const prs = github.status.state === "ok" ? github.prs : new Map();
  return { braids: braids.map((b) => withStatuses(b, life, prs)), life, github };
}

/** The age of a GitHub answer a read command may use: the short cache for the real `gh`, never for a test's. */
const readAge = (gh: GhRunner): number | undefined => (gh === runGh ? readCacheMs() : undefined);

/**
 * Each braid's status from the record and the stored status (`statusOf` with no PR), wherever the braid lives: what
 * `braid check --plan` compares a row with (0174/A, eybz). Offline: `braid check` reads no GitHub (CI runs it on every
 * braids-only PR), so a braid Done only by a merged PR the record lacks reads its stored status here.
 */
export function recordStatuses(root: string): Map<string, Brief["status"]> {
  const life = loadLifecycle(root);
  return new Map(loadKnownBraids(root).map((b) => withStatuses(b, life, new Map())).map((b) => [b.number, b.brief.status]));
}

export function listBraids(root: string, gh: GhRunner = runGh): string {
  // The requests record and the inbox are both read below: one process names the tips of both (0152/J).
  prefetchTips(root, [REQUESTS, INBOX_SPEC]);
  const braids = live(root, loadBraidsStrict(root), gh, readAge(gh), true);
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
  const lines = live(root, loadKnownBraids(root), gh, readAge(gh), true).flatMap((b) => [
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

/**
 * `braid list --open`: every braid that is not Done, wherever it lives, with the start of its goal; a Working braid
 * nothing is moving is marked `stale` (0174/B). T3 is read only when a braid would be.
 */
export async function listOpen(root: string, fetch: boolean, gh: GhRunner = runGh, t3?: T3Runner, now: Date = new Date(), signIn?: SignIn | null): Promise<Said> {
  let stderr = "";
  if (fetch) {
    try {
      fetchRemotes(root);
    } catch (error) {
      stderr = `warning: ${error instanceof Error ? error.message : String(error)}; going on with what is local\n`;
    }
  }
  const read = liveRead(root, loadKnownBraids(root), gh, readAge(gh), true);
  const braids = read.braids.filter((b) => !finished(b.brief.status));
  const stale = new Set<string>();
  const marked = (threads: T3): Braid[] => braids.filter((b) => isStale(b, b.brief.status, read.github, threads, () => lastActivity(root, b, read.life), now));
  if (marked({ status: { state: "ok" }, threads: new Map() }).length > 0) {
    const { readThreads } = await import("./coordinate.js");
    const { notAskedWords } = await import("../board/t3.js");
    const threads = await readThreads(root, read.github, t3, signIn);
    if (threads.status.state === "ok") {
      // A braid with a thread T3 wasn't asked about is never called stale (0097/P).
      marked(threads).filter((b) => threads.unasked?.has(b.number) !== true).forEach((b) => stale.add(b.number));
      if (threads.notAsked !== undefined) {
        stderr += `note: ${notAskedWords(threads.notAsked.length)}; their braids are not marked stale\n`;
      }
    } else {
      stderr += `note: T3 could not be read (${threads.status.reason}); no braid is marked stale\n`;
    }
  }
  if (braids.length === 0) {
    return { stdout: "No open braids.\n", stderr };
  }
  const blocks = braids.map((braid) => {
    const lines = [`${braid.brief.id}  ${braid.unreadable === undefined ? braid.brief.status : "unreadable"}${stale.has(braid.number) ? "  stale" : ""}  ${braid.brief.title}`, `  read from: ${braid.source?.branch ?? "main"}`];
    if (braid.unreadable !== undefined) {
      lines.push(`  can't be read: ${braid.unreadable.reason} (run braid check)`);
    }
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
  const from = live(root, loadKnownBraids(root), gh, readAge(gh), true).filter(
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
