// The hand-offs of a braid's coordinators, and the checkpoints of an item whose PR waits for its merge (0193/A): `handoffs/<number>/<UTC
// time>-<moment>.md` on the record branch, written through the record's one writer, lock and fetch (src/braids/gitbranch.ts), so writing
// one never moves a PR's head. Hand-offs written before are files in `braids/<number>-<slug>/handoffs/` where the braid lives and are
// still read. A checkpoint is a worker's as often as the coordinator's, so it never counts as the newest hand-off: the size valve would
// start the coordinator from it.
import { closeSync, mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { UsageError } from "../commands/usage-error.js";
import { BRAID_BRANCH, braidBranches, loadKnownBraids, STRAND_BRANCH, treeOf } from "./branches.js";
import { currentFiles, fetchBranch, readBlobs, reasonLine, REMOTE, writeBranch } from "./gitbranch.js";
import { gitSync } from "./gitio.js";
import { doneOn, loadLifecycle } from "./lifecycle.js";
import { checkPublicText, checkThreadText } from "./private-text.js";
import { handleOf, HANDOFFS_FOLDER, loadRequests, REQUESTS, REQUESTS_BRANCH } from "./requests.js";
import { ensureStateDir, mainCheckout } from "./state.js";
import type { Braid } from "./store.js";

/** The moment of an item's checkpoint (`braid log --checkpoint`); a hand-off can't take it. */
export const CHECKPOINT = "checkpoint";
const isCheckpoint = (name: string): boolean => name.endsWith(`Z-${CHECKPOINT}.md`);

/** The UTC time a hand-off's name starts with (`2026-12-03T1015Z-after-A.md`, `2026-12-24T022544Z-limit.md`), in ms; null when it doesn't. */
export function handoffTime(name: string): number | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):?(\d{2})(?::?(\d{2}))?Z/.exec(name);
  if (m === null) {
    return null;
  }
  const t = Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4] ?? "00"}Z`);
  return Number.isNaN(t) ? null : t;
}

/** Oldest first by the names' time (they have minutes or seconds, so the name alone doesn't sort), a name without one before all. */
const byTime = (a: string, b: string): number => (handoffTime(a) ?? 0) - (handoffTime(b) ?? 0) || (a < b ? -1 : a > b ? 1 : 0);

/** A hand-off on record, its text read only when asked for. */
export interface Handoff {
  readonly name: string;
  readonly path: string;
  /** The branch it was read from; `working tree`. */
  readonly from: string;
  readonly text: () => string;
}

/** The thread that wrote a hand-off, from its opening lines; null when they don't say. */
export function handoffThread(h: Handoff): string | null {
  const thread = /^[ \t]*[-*]?[ \t]*Thread(?: id)?:[ \t]*`?([^\s`]+)/im.exec(h.text().split("\n").slice(0, 20).join("\n"))?.[1];
  return thread === undefined || thread === "unknown" ? null : thread;
}

/** The folder of a braid's hand-offs on the record branch, with its last slash. */
const folderOf = (number: string): string => `${HANDOFFS_FOLDER}/${number}/`;

/** Every hand-off and checkpoint of the braid on the record branch, oldest first, from the local refs; `unread`: why the record can't be read, and then there are none. */
function recorded(root: string, number: string): { readonly all: Handoff[]; readonly unread: string | null } {
  const folder = folderOf(number);
  try {
    const all = [...currentFiles(root, REQUESTS)]
      .filter(([path]) => path.startsWith(folder) && path.endsWith(".md"))
      .map(([path, blob]) => ({ name: path.slice(folder.length), path, from: REQUESTS_BRANCH, text: () => readBlobs(root, [blob])[0] ?? "(this file can't be read)\n" }))
      .sort((a, b) => byTime(a.name, b.name));
    return { all, unread: null };
  } catch (error) {
    return { all: [], unread: error instanceof Error ? error.message : String(error) };
  }
}

const braidOf = (root: string, number: string): Braid | undefined => loadKnownBraids(root, number).find((b) => b.number === number);

/** The newest hand-off among the braid's own files, where the braid lives (written before 0193/A). */
function onBranch(root: string, braid: Braid | undefined): Handoff | null {
  if (braid === undefined) {
    return null;
  }
  const tree = treeOf(root, braid);
  const folder = `${braid.folder}/handoffs`;
  const name = tree.list(folder).filter((e) => !e.isDir && e.name.endsWith(".md")).map((e) => e.name).sort(byTime).at(-1);
  return name === undefined ? null : { name, path: `${folder}/${name}`, from: braid.source?.branch ?? "working tree", text: () => tree.read(`${folder}/${name}`) ?? "" };
}

/**
 * The items a checkpoint's file is of: the heading on its first line and, where two offline machines took one name, the other part's, which
 * has the opening lines with the time in this file's name. A checkpoint quoted in a text is older than the file, so its time never fits.
 */
function itemsOf(h: Handoff): string[] {
  const text = h.text();
  const first = /^# Checkpoint (\d{4}(?:\/[A-Z]{1,2})?)\n/.exec(text)?.[1];
  const joined = [...text.matchAll(/\n\n# Checkpoint (\d{4}(?:\/[A-Z]{1,2})?)\n\n- Time: (\S+)Z\n- Moment: checkpoint\n- Thread: .*\n- Previous hand-off: .*\n/g)]
    .filter((m) => `${stampOf(m[2] ?? "")}-${CHECKPOINT}.md` === h.name)
    .map((m) => m[1] ?? "");
  return [...(first === undefined ? [] : [first]), ...joined];
}

/** Each item's newest checkpoint on the record, oldest first, whatever hand-off came later and also when the item is Done (a Done strand's is the braid's own work while its final PR waits): what `braid log` saves here is printed. */
function checkpointsIn(all: readonly Handoff[]): Handoff[] {
  const seen = new Set<string>();
  return all
    .filter((h) => isCheckpoint(h.name))
    .reverse()
    .filter((h) => {
      const items = itemsOf(h);
      const fresh = items.some((id) => !seen.has(id));
      items.forEach((id) => seen.add(id));
      return fresh;
    })
    .reverse();
}

/** The newest hand-off of both places and each item's newest checkpoint; `braid` undefined: not known here; `unread`: why the record can't be read, so only the braid's own files were. */
export function readHandoffs(root: string, number: string): { readonly braid: Braid | undefined; readonly newest: Handoff | null; readonly checkpoints: () => readonly Handoff[]; readonly unread: string | null } {
  const braid = braidOf(root, number);
  const { all, unread } = recorded(root, number);
  const old = onBranch(root, braid);
  const newest = [...(old === null ? [] : [old]), ...all.filter((h) => !isCheckpoint(h.name))].sort((a, b) => byTime(a.name, b.name)).at(-1) ?? null;
  return { braid, newest, checkpoints: () => checkpointsIn(all), unread };
}

/** The braid's newest hand-off, as `braid handoff` finds it, checkpoints left out; null when it has none. `handoffThread` says who wrote it. */
export const newestHandoff = (root: string, number: string): Handoff | null => readHandoffs(root, number).newest;

/** What a hand-off or checkpoint is written from; the opening lines and the name come from the write. */
export interface NewHandoff {
  readonly number: string;
  /** The item a checkpoint is of (`0193/A`). */
  readonly item?: string;
  readonly moment: string;
  readonly thread: string | null;
  readonly text: string;
  readonly at: Date;
}

const stampOf = (iso: string): string => `${iso.slice(0, 19).replace(/:/g, "")}Z`;

/** Refuses a text the public record may not hold (D0093.2), then writes it as a new file and pushes it (offline: kept on the local record branch, and the next write pushes it). Returns what to print. */
export function sendHandoff(root: string, h: NewHandoff): string {
  if (h.thread !== null) {
    checkThreadText("handoff", ["--thread", h.thread], root);
  }
  checkPublicText(root, REQUESTS_BRANCH, [["the text", h.text], ["--moment", h.moment]]);
  const old = onBranch(root, braidOf(root, h.number))?.name;
  const folder = folderOf(h.number);
  let name = "";
  // Inside the write, and again after a refused push: the name and the previous hand-off come from the branch as it is then.
  const written = writeBranch(root, REQUESTS, (view) => {
    const before = [...view.paths().filter((p) => p.startsWith(folder)).map((p) => p.slice(folder.length)), ...(old === undefined ? [] : [old])].sort(byTime);
    // At least a second after every one there: no file is overwritten, and the one written last is the newest, whatever this clock says.
    const at = new Date(Math.max(h.at.getTime(), (handoffTime(before.at(-1) ?? "") ?? 0) + 1000)).toISOString();
    name = `${stampOf(at)}-${h.moment}.md`;
    const lines = [
      `# ${h.item === undefined ? `Hand-off ${h.number}` : `Checkpoint ${h.item}`}`,
      "",
      `- Time: ${at.slice(0, 19)}Z`,
      `- Moment: ${h.moment}`,
      `- Thread: ${h.thread ?? "unknown"}`,
      `- Previous hand-off: ${before.findLast((n) => !isCheckpoint(n)) ?? "none"}`,
      "",
      h.text,
      "",
    ];
    return { files: new Map([[`${folder}${name}`, lines.join("\n")]]), message: `docs(record): ${h.item ?? h.number} ${h.item === undefined ? "hand-off" : CHECKPOINT}` };
  });
  const what = h.item === undefined ? `Hand-off of ${h.number}` : `Checkpoint of ${h.item}`;
  return `${what}: ${name} (${folder} on ${REQUESTS_BRANCH}, ${written.pushed ? "pushed" : "not pushed"})\n${written.warning === null ? "" : `warning: ${written.warning}\n`}`;
}

/** The folder in the main checkout's `.braid/` where a text that wasn't sent is kept. */
const unsentDir = (root: string): string => join(mainCheckout(root), ".braid", "unsent");

/** Keeps the text in a new local file and returns its path; a text that came from such a file (`file`) stays there. */
function keepText(root: string, text: string, file: string | undefined): string {
  const dir = unsentDir(root);
  if (file !== undefined && dirname(file) === dir) {
    return file;
  }
  ensureStateDir(dirname(dir));
  mkdirSync(dir, { recursive: true });
  for (let n = 1; ; n++) {
    const path = join(dir, `handoff-${stampOf(new Date().toISOString())}${n === 1 ? "" : `-${n}`}.md`);
    let fd: number;
    try {
      fd = openSync(path, "wx");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") {
        continue;
      }
      throw error;
    }
    try {
      try {
        writeFileSync(fd, `${text}\n`);
      } finally {
        closeSync(fd);
      }
      return path;
    } catch (error) {
      try {
        rmSync(path, { force: true });
      } catch {
        // the reason the text couldn't be kept is the one to tell
      }
      throw error;
    }
  }
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Keeps the text in a local file, runs `send`, then removes the file: the agent that wrote the text may have no room left to write it
 * twice, and the process may end at any moment. When `send` is refused or fails, the error also says where the text is, with the command
 * that sends it again (`again`, without its `--file`). `send` calls `saved` once the text is safe elsewhere: a later error then needs no
 * copy. `file`: the absolute path the text was read from, if any; one of the kept files isn't copied, and is removed like a copy.
 */
export function orKeep(root: string, text: string, file: string | undefined, again: () => string, send: (saved: () => void) => string): string {
  let path: string | null = null;
  let unkept = "";
  try {
    path = keepText(root, text, file);
  } catch (error) {
    unkept = reasonOf(error);
  }
  let safe = false;
  let warning = "";
  const saved = (): void => {
    if (!safe && path !== null) {
      try {
        rmSync(path, { force: true });
      } catch (error) {
        warning = `warning: the text is saved, but its copy ${path} can't be removed (${reasonOf(error)})\n`;
      }
    }
    safe = true;
  };
  let said: string;
  try {
    said = send(saved);
  } catch (error) {
    if (!safe && error instanceof Error) {
      const kept = path === null ? `The text could not be kept in a local file either (${unkept})` : `The text is kept in ${path}; fix it there and send it with: ${again()} --file "${path}"`;
      error.message = `${error.message.replace(/\.$/, "")}. ${kept}`;
    }
    throw error;
  }
  saved();
  return `${said}${warning}`;
}

/** The item whose branch is checked out here: a commit would land on it; null on any other branch. */
function itemHere(root: string): string | null {
  const branch = (gitSync(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout ?? "").trim();
  const strand = STRAND_BRANCH.exec(branch);
  return strand !== null ? `${strand[1]}/${strand[2]}` : (BRAID_BRANCH.exec(branch)?.[1] ?? null);
}

/** Why nothing may be committed for an item now. */
export interface Waiting {
  readonly why: string;
  /** Git's reason when origin couldn't be fetched: whether the PR still has the reviewed head can't be told, so it is taken to. */
  readonly unfetched: string | null;
}

/** Fetches the braid's own branches, its strands' too; null when that worked, else Git's reason. */
export function fetchBraid(root: string, number: string): string | null {
  const f = gitSync(root, ["fetch", "--quiet", "--no-tags", REMOTE, `+refs/heads/braid/${number}*:refs/remotes/${REMOTE}/braid/${number}*`]);
  return f.status === 0 ? null : reasonLine(f.stderr || String(f.error ?? "")) || "git fetch failed";
}

/** `waitsForMerge` of one item, from the record as it is here. `offline`: why the record couldn't be fetched; `remote`: there is one. */
function waits(root: string, id: string, remote: boolean, offline: string | null): Waiting | null {
  const reviews = loadRequests(root).filter((r) => r.kind === "review" && r.id === id);
  const life = loadLifecycle(root).get(id);
  const accepted = life === undefined || doneOn(life) ? [] : life.events.flatMap((e) => (e.kind === "accepted" && e.head !== "" ? [e.head.toLowerCase()] : []));
  if (reviews.length === 0 && accepted.length === 0) {
    return null;
  }
  const [number = "", letter = null] = id.split("/");
  // The PR's head is origin's branch: a fix pushed from another clone moved it.
  const unfetched = remote && offline === null ? fetchBraid(root, number) : offline;
  const waiting = (why: string): Waiting => ({ why: unfetched === null ? why : `${why}, as far as can be told: ${REMOTE} couldn't be fetched (${unfetched})`, unfetched });
  const refs = braidBranches(root, number).filter((b) => b.letter === letter);
  const pushed = refs.filter((b) => b.branch.startsWith(`${REMOTE}/`));
  const tips = (pushed.length > 0 ? pushed : refs).map((b) => b.commit);
  // A handover whose head the branch has left is void, though the board may not have ended it yet: a fix round commits as ever.
  const review = reviews.find((r) => unfetched !== null || r.head === undefined || tips.length === 0 || tips.includes(r.head));
  if (review !== undefined) {
    return waiting(`${id}'s PR${review.pr === undefined ? "" : ` #${review.pr}`} is handed over (${handleOf(review)})`);
  }
  const head = accepted.findLast((h) => unfetched !== null || tips.some((t) => t.startsWith(h)));
  return head === undefined ? null : waiting(`${id} is accepted at ${head.slice(0, 7)} and waits for its merge`);
}

/**
 * Why nothing may be committed for the item now: its PR, or the PR of the branch checked out here (a strand's log on the braid branch
 * lands in the braid's final PR), waits for its merge, so a commit would void the review and the handover. Judged from the record
 * and Git only, both fetched: an open review request, or an `accepted` event while the record doesn't say Done, at the head the item's
 * branch still has; when origin can't be fetched, one on the record is taken to stand. Null: no such PR, or the record can't be read.
 */
export function waitsForMerge(root: string, id: string): Waiting | null {
  try {
    const fetched = fetchBranch(root, REQUESTS);
    const remote = !(fetched.state === "offline" && fetched.why.startsWith("no remote"));
    const offline = remote && fetched.state === "offline" ? fetched.why : null;
    const here = itemHere(root);
    return waits(root, id, remote, offline) ?? (here === null || here === id ? null : waits(root, here, remote, offline));
  } catch {
    return null;
  }
}

/** A moment as it goes into the file's name: `after-A`, `daily`, `limit`, `wait`. */
export function checkMoment(moment: string): string {
  if (!/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(moment) || moment.length > 60) {
    throw new UsageError(`--moment is a short word like daily, limit or after-A (letters, digits and single dashes); got: ${moment}`);
  }
  if (moment.toLowerCase() === CHECKPOINT) {
    throw new UsageError(`the moment ${CHECKPOINT} is for braid log <id> --checkpoint; give the hand-off another --moment`);
  }
  return moment;
}
