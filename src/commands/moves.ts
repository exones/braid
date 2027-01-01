// `braid backlog <id>`, `braid drop <id> --why "<reason>"` and `braid drop <id> --undo` (0162/A): the moves that change
// where an item stands from any checkout. Each is an event on the record branch `braid-records` (src/braids/lifecycle.ts),
// which wins over the brief's older stored status at once; the brief catches up at the next commit on its own branch
// (`braid edit <id> --status <new>`), and `braid check` names a brief that is behind. No code branch is written.
import { checkPublicText } from "../braids/private-text.js";
import type { Status } from "../braids/brief.js";
import { loadKnownBraids } from "../braids/branches.js";
import { fetchBranch } from "../braids/gitbranch.js";
import { recordEvent, type LifeEvent } from "../braids/lifecycle.js";
import { REQUESTS, REQUESTS_BRANCH } from "../braids/requests.js";
import { loadReviews } from "../braids/reviews.js";
import { assertReadable, type Braid, type Item } from "../braids/store.js";
import { gitSync } from "../braids/gitio.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { keyOfBranch, runGh, type GhRunner } from "../board/github.js";
import { inScope, itemAt, notAskedWords, t3Note, threadsNamed } from "../board/t3.js";
import { read, type Sources } from "./coordinate.js";
import { parse, str, type Parsed } from "./args.js";
import { live, liveDeciding } from "./braids.js";
import { editItem, homeOf } from "./edit.js";
import type { Said } from "./inbox.js";
import { normaliseId, UsageError } from "./usage-error.js";

/** The longest why a drop keeps: a sentence or two, as the card and `braid list --dropped` show it. */
export const WHY_LIMIT = 300;

interface Found {
  readonly id: string;
  readonly item: Item;
  readonly status: Status;
}

/** The item as every reader sees it (`live`: the record, the PRs, the stored status), read from wherever it lives. */
/** `statuses`: a move that has its own answer for an unread GitHub (`braid drop`, `underWay`) reads with `live`. */
function findItem(root: string, raw: string | undefined, usage: string, gh: GhRunner, statuses: typeof live = liveDeciding): Found {
  if (raw === undefined) {
    throw new UsageError(usage);
  }
  const id = normaliseId(raw);
  const [number, letter] = id.split("/");
  // The record is read as the remote has it: a move made elsewhere counts before this one is refused or made.
  fetchBranch(root, REQUESTS);
  const braid: Braid | undefined = statuses(root, loadKnownBraids(root, number), gh).find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  const item = letter === undefined ? braid : braid.strands.find((s) => s.letter === letter);
  if (item === undefined) {
    throw new UsageError(`no strand ${id}`);
  }
  assertReadable(item);
  return { id, item, status: item.brief.status };
}

/** The record's write and the line that tells the brief to catch up. */
function recorded(root: string, f: Found, event: LifeEvent, to: Status): Said {
  const r = recordEvent(root, f.id, event);
  const warning = r.warning === null ? "" : `warning: ${r.warning}\n`;
  return {
    stdout: `${f.id}: ${f.status} → ${to}, recorded on ${REQUESTS_BRANCH}. The brief catches up at the next commit on its branch: braid edit ${f.id} --status ${to}\n`,
    stderr: warning,
  };
}

/**
 * As `recorded`, and run in the folder that holds the item's brief (on its own branch, or for a strand not started its braid's), the brief
 * there gets the status too. The board moves items from the user's checkout, which is never written.
 */
function recordedHere(root: string, f: Found, event: LifeEvent, to: Status, gh: GhRunner): Said {
  const said = recorded(root, f, event, to);
  const head = gitSync(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout.trim();
  if (head === "" || !homeOf(root, f.id).branches.includes(head)) {
    return said;
  }
  try {
    const edited = editItem(root, [f.id, "--status", to], gh);
    return { stdout: `${f.id}: ${f.status} → ${to}, recorded on ${REQUESTS_BRANCH} and in its brief here: commit it\n`, stderr: `${said.stderr}${edited.stderr}` };
  } catch {
    return said; // the move is recorded; its line names the edit that is left
  }
}

const threadOf = (values: Parsed["values"]): string | null => {
  const t = str(values, "thread");
  if (t === "" || t?.startsWith("-") === true) {
    throw new UsageError("--thread needs a thread id");
  }
  return t ?? null;
};

const BACKLOG_USAGE = "usage: braid backlog <id> [--thread <id>]  (Planned → Backlog, or any held braid: released, out of the line, in the backlog; a braid like 0002 or a strand like 0002/A)";

/**
 * The backlog event of a held braid (0170/D): a started one too, since a held braid starts nothing and its branch and strands stay.
 * Refused for a Done or Dropped braid; nothing to record for one already in the backlog.
 */
export function recordHeldBacklog(root: string, number: string, thread: string | null, gh: GhRunner = runGh): void {
  const f = findItem(root, number, BACKLOG_USAGE, gh);
  if (f.status === "Done" || f.status === "Dropped") {
    throw new UsageError(`${f.id} can't move to Backlog: it is ${f.status}; nothing changed`);
  }
  if (f.status !== "Backlog") {
    recorded(root, f, { kind: "backlog", at: new Date().toISOString(), thread }, "Backlog");
  }
}

/** `braid backlog <id>`: a Planned item goes back to the backlog. */
export function backlogCommand(root: string, args: readonly string[], src: Sources = {}): Said {
  const gh: GhRunner = src.gh ?? runGh;
  const { positionals, values } = parse("braid backlog", args, { thread: { type: "string" } });
  if (positionals.length !== 1) {
    throw new UsageError(BACKLOG_USAGE);
  }
  const thread = threadOf(values);
  const f = findItem(root, positionals[0], BACKLOG_USAGE, gh);
  const why: Partial<Record<Status, string>> = {
    Backlog: "it is already in the backlog",
    Working: "it has started: a started item doesn't go back to the backlog (drop it with braid drop <id> --why, or let it finish); a held braid does go back",
    Done: "it is Done",
    Dropped: `it is Dropped: braid drop ${f.id} --undo moves it back to the backlog`,
  };
  const refusal = why[f.status];
  if (refusal !== undefined) {
    throw new UsageError(`${f.id} can't move to Backlog: ${refusal.replace("<id>", f.id)}; nothing was recorded`);
  }
  return recorded(root, f, { kind: "backlog", at: new Date().toISOString(), thread }, "Backlog");
}

const DROP_USAGE = 'usage: braid drop <id> --why "<reason>" [--force] [--thread <id>] | braid drop <id> --undo [--thread <id>]';

/**
 * What still works on the item, as `braid start` and the board read it: a running agent of it (a worker, reviewer or
 * sprinter), a running coordinator of a braid, an open PR (for a braid, its strands' too). A drop over these would leave
 * an agent pushing to an item the board shows in Done, so `braid drop` refuses them without `--force`. `busy` is what is
 * known to be under way, `unread` each source that couldn't be read and the threads T3 gave no answer for: what they hide is not
 * "nothing under way". `note` names the unread threads of other items, which don't hold the drop.
 */
async function underWay(root: string, id: string, src: Sources): Promise<{ readonly busy: string[]; readonly unread: string[]; readonly note: string; readonly limited: boolean }> {
  const number = id.slice(0, 4);
  const w = await read(root, number, "drop", { ...src, braidOf: number });
  const strand = id.includes("/");
  const cards = strand ? w.card.strands.filter((s) => s.id === id) : [w.card, ...w.card.strands];
  const unread: string[] = [];
  if (w.github.status.state !== "ok") {
    unread.push(`GitHub could not be read (${w.github.status.reason})`);
  }
  if (w.github.unread !== undefined) {
    unread.push(`GitHub could not be read for ${w.github.unread.ids.join(", ")} (${w.github.unread.reason})`);
  }
  if (w.t3.status.state !== "ok") {
    unread.push(`T3 could not be read (${w.t3.status.reason})`);
  }
  // A thread T3 gave no answer for is unread too (0097/J), unless every sign of where it belongs names other items only: that one is just a note.
  const own = (key: string): boolean => (strand ? key === id : inScope({ braid: number }, key));
  // The signs: every record of it (its item, folder and branch) and, for a running thread in T3's list, its row's title, folder and branch.
  const agents = agentsDir(root);
  const records = loadReviews(root);
  const at = (folder: string | null | undefined, branch: string | null | undefined): (string | null)[] => [itemAt(agents, folder ?? null)?.key ?? null, branch == null ? null : keyOfBranch(branch)];
  const elsewhere = (thread: string): boolean => {
    const rows = (w.t3.occupied ?? []).filter((o) => o.id === thread);
    // A row that names no folder: T3's answer could have placed the thread in the item's checkout.
    if (rows.some((o) => o.folder === null)) {
      return false;
    }
    const signs = [
      ...rows.flatMap((o) => [o.titled ?? null, ...at(o.folder, o.branch)]),
      ...records.filter((r) => r.thread === thread).flatMap((r) => [r.id, ...at(r.folder ?? r.kept?.folder, r.branch)]),
    ].filter((key) => key !== null);
    return signs.length > 0 && !signs.some(own);
  };
  const silent = w.t3.unanswered ?? [];
  const mine = silent.filter((thread) => !elsewhere(thread));
  // Those the limit on `t3` processes left unasked (0097/P) are counted apart: asking again doesn't help while the sign-in fails.
  const left = new Set(w.t3.notAsked);
  const failed = mine.filter((thread) => !left.has(thread));
  if (failed.length > 0) {
    unread.push(`T3 could not read ${threadsNamed(failed)}`);
  }
  if (mine.length > failed.length) {
    unread.push(notAskedWords(mine.length - failed.length));
  }
  const busy: string[] = [];
  if (!strand && w.t3.coordinators?.has(number) === true) {
    busy.push(`the coordinator of ${number} is running`);
  }
  for (const c of cards) {
    if (c.running) {
      busy.push(`a ${c.threadRole ?? "agent"} of ${c.id} is running`);
    }
    if (c.pr?.state === "open") {
      busy.push(`PR #${c.pr.number} of ${c.id} is open`);
    }
  }
  return { busy, unread, note: t3Note({ ...w.t3, unanswered: silent.filter(elsewhere) }), limited: mine.length > failed.length };
}

/** The why of a drop, refused when it is empty, long, more than one line, or names a private detail (`checkPublicText`). */
export function dropWhy(root: string, raw: string): string {
  const why = raw.trim();
  if (why === "") {
    throw new UsageError("--why must say why the item is dropped; nothing was recorded");
  }
  if (/[\r\n]/.test(why)) {
    throw new UsageError("--why must be one line; nothing was recorded");
  }
  if (why.length > WHY_LIMIT) {
    throw new UsageError(`--why is ${why.length} characters; keep it under ${WHY_LIMIT}; nothing was recorded`);
  }
  checkPublicText(root, REQUESTS_BRANCH, [["--why", why]]);
  return why;
}

/** `braid drop <id> --why "<reason>"`: any item not Done is dropped; `--undo` moves a dropped one back to the backlog. `here`: its brief too, when this is its folder. */
export async function dropCommand(root: string, args: readonly string[], src: Sources = {}, here = false): Promise<Said> {
  const gh: GhRunner = src.gh ?? runGh;
  const { positionals, values } = parse("braid drop", args, { why: { type: "string" }, undo: { type: "boolean" }, force: { type: "boolean" }, thread: { type: "string" } });
  const why = str(values, "why");
  const undo = values["undo"] === true;
  const force = values["force"] === true;
  if (positionals.length !== 1 || undo === (why !== undefined) || (undo && force)) {
    throw new UsageError(DROP_USAGE);
  }
  const thread = threadOf(values);
  const f = findItem(root, positionals[0], DROP_USAGE, gh, live);
  const at = new Date().toISOString();
  const record = (event: LifeEvent, to: Status): Said => (here ? recordedHere(root, f, event, to, gh) : recorded(root, f, event, to));
  if (undo) {
    if (f.status !== "Dropped") {
      throw new UsageError(`${f.id} is ${f.status}, not Dropped: there is no drop to undo; nothing was recorded`);
    }
    return record({ kind: "backlog", at, thread }, "Backlog");
  }
  const reason = dropWhy(root, why ?? "");
  if (f.status === "Done") {
    throw new UsageError(`${f.id} is Done: a finished item isn't dropped; nothing was recorded`);
  }
  if (f.status === "Dropped") {
    throw new UsageError(`${f.id} is already Dropped (braid list --dropped); nothing was recorded`);
  }
  let note = "";
  if (!force) {
    const { busy, unread, note: said, limited } = await underWay(root, f.id, src);
    note = said;
    if (busy.length > 0) {
      throw new UsageError(`${f.id} has work under way: ${[...busy, ...unread].join("; ")}. Stop it first, or drop it anyway with --force; nothing was recorded`);
    }
    if (unread.length > 0) {
      throw new UsageError(`${f.id} can't be checked for work under way: ${unread.join("; ")}; try again${limited ? " once the T3 sign-in answers again" : ""}, or drop it anyway with --force; nothing was recorded`);
    }
  }
  const said = record({ kind: "dropped", at, why: reason, thread }, "Dropped");
  return { ...said, stderr: `${said.stderr}${note}` };
}
