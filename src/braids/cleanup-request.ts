// The project's one cleanup request (0085/C): when `braid clean --yes` can't remove a worktree of a finished item, the user is asked to act.
// One `action` request per project, key `cleanup`, to the user, listing each folder with why it stays (and its size, only when `braid clean --sizes` measured it). Each run brings it up to date
// through the record's own calls: it opens one when none is open, opens a new one and withdraws the old one when the list changed, leaves it
// when the list is the same, and withdraws it when the list is empty. The record is the only state.
import { lstatSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fetchBranch } from "./gitbranch.js";
import { fetchBranchCached } from "../board/fetchcache.js";
import { CONTEXT_MAX, closeRequest, loadRequests, openRequest, REQUESTS, setContext, type Request } from "./requests.js";
import { BUSY } from "./remove-worktree.js";
import { handleOf } from "./words.js";

/** A folder clean kept for a reason only the user can settle. */
export interface Need {
  readonly path: string;
  readonly why: string;
  /** The finished item the folder belonged to, when known. */
  readonly item?: string | null;
  /** The folder's size in bytes when `braid clean --sizes` measured it; otherwise none, and the request shows no size. */
  readonly size?: number;
}

/** The folder's own name, without its local parent: the request is pushed to the public record branch, which holds no local path, user or host name. */
export const folderName = (path: string): string => path.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1) ?? path;

/** The local prefixes a reason may quote, which the public record must not carry: the home folder, the repository and its parent, the folders' parents. */
export const localPrefixes = (root: string, paths: readonly string[]): string[] => [homedir(), root, dirname(root), ...paths.map((p) => dirname(p)), ...paths.map((p) => dirname(dirname(p)))].filter((p) => p.length > 3);

// Whether a path is local can't be told from its text, so it is scrubbed by shape and by the roots that name a machine or a person (0158):
// drive paths, UNC, `~`, and POSIX paths under the roots below. Any other `/a/b` (a route, a slash command, a URL's path) is left alone.
const DRIVE = String.raw`(?<!\w)[A-Za-z]:[\\/]`;
const UNC = String.raw`\\\\[^\s\\/'"\x60]|(?<![\w.:~/-])//(?=[\w.$-]+/)`;
const PRIVATE_ROOTS = "home|Users|root|mnt|media|Volumes|tmp|private|cygdrive|var/folders|var/home|var/tmp|run/user|[c-z]";
const POSIX = String.raw`(?:(?<![\w.~/-])|(?<=file://))/(?:${PRIVATE_ROOTS})/(?=[^\s/'"\x60])`;
const ROOT = String.raw`(?:${DRIVE}|${UNC}|(?<![\w.~])~[\\/]|${POSIX})`;
/** A host in front of a path names the machine; it goes: of a `file://` URL, `user@host:`, or a bare `host:` before a private path (0159/C). */
const FILE_HOST = /(?<=file:\/\/)(?![A-Za-z]:)[^\s/'"\x60]+(?=\/)/gi;
const HOSTS = new RegExp(`(?:[\\w.-]+@[\\w.-]+|(?<![\\w.@\\\\-]|(?<!/)/)(?!file:)[\\w.-]{2,})(?=:(?:~[\\\\/]|/(?:${PRIVATE_ROOTS})/))`, "g");
/** A drive or a share. */
const WINDOWS = new RegExp(`^(?:${DRIVE}|${UNC})`);
/** A known prefix starts only here, never inside a longer path such as the route `/api/home/x` (0159/C). */
const LEFT = String.raw`(?:(?<![\w.~/\\-])|(?<=file://)|(?<=file:///))`;
const SEP = /[\\/]/;

/** What stands in for a path: its last folder name when the path is deep, holds no space and is no home folder itself (a name there is a user's), else a fixed word. */
const shown = (path: string): string => {
  const segments = path.split(SEP).filter((x) => x !== "" && !/^[A-Za-z]:$/.test(x) && x !== "~");
  const above = segments.at(-2) ?? "";
  return segments.length >= 3 && !/\s/.test(path) && !/^(?:homes?|users|profiles)$/i.test(above) ? folderName(path) : "<path>";
};

/** A word an unquoted path never runs on into: it starts the message's own words. */
const MESSAGE_WORD = /^(?:is|are|was|were|has|have|had|not|cannot|can't|could|couldn't|does|doesn't|did|didn't|now|failed|fails|already|busy|locked|exists|because|but|then|when|while|before|after|since|again|yet|still|isn't|see|if|folder|directory|file)$/i;
/** A word a folder name may hold ("Research and Development"): it ends the path unless a later word goes on with it. */
const JOINING_WORD = /^(?:and|or|and\/or|of|the|for|in|on|to|at|by|with|from|this|that|it|no)$/i;
/** A route, a slash command, a quoted or `~` path, a flag or a drive, also in brackets: never more of the path before it. */
const OWN_START = /^(?:[([{]*[\\/~'"\x60-]|[A-Za-z]:|and\/or)/;
/** A word whose first separator follows a name (`Smith\x`); not one of `OWN_START`, a URL or a `key=/route`. */
const goesOn = (word: string): boolean => !word.includes("://") && !OWN_START.test(word) && /^[^\\/=]*[\p{L}\p{N}_.)\]'][\\/]/u.test(word);
/** The path's last name is a user's: it sits right under a folder of home folders. */
const atUserName = (path: string): boolean => /(?:^|[\\/])(?:homes?|users|profiles)[\\/][^\\/]*$/i.test(path);

/**
 * Whether an unquoted path goes on past the space after `path`, into `rest`. A folder or user name may hold spaces, so a word belongs to
 * the path unless it is clearly the message's own: in doubt it is scrubbed. A route, a slash command or a URL is never taken.
 */
function continues(path: string, rest: string): boolean {
  const next = /^\S+/.exec(rest)?.[0];
  if (next === undefined || next.includes("://") || /^[^\\/]*=[\\/]/.test(next) || (OWN_START.test(next) && next !== "-") || !/^(?:[\p{L}\p{N}([{_@#$]|&(?!&)|-$|\.\w)/u.test(next)) {
    return false;
  }
  const word = next.replace(/^[([{]+|[)\]}.,;:!?'"]+$/g, "");
  const punctuation = /[.,;!]$/.exec(path)?.[0];
  if (punctuation !== undefined) {
    // "J. Smith\x", "Smith, John\x"; a name at the end ("Users\Smith, John") only where a user's name stands.
    return goesOn(next) || (/[.,]/.test(punctuation) && atUserName(path) && !MESSAGE_WORD.test(word) && !JOINING_WORD.test(word));
  }
  if (goesOn(next)) {
    return true;
  }
  if (MESSAGE_WORD.test(word)) {
    return false;
  }
  return !JOINING_WORD.test(word) || (rest.split(/[\r\n"<>|*]|[.,;:!?](?=\s|$)/)[0] ?? "").split(/[ \t]+/).some(goesOn);
}

/**
 * The end of an unquoted path, the same for a drive, share, POSIX or `~` one: it takes the words after a space while `continues` says they
 * may be part of it, and ends at a line end, a character no Windows name holds, a closing quote, a closing bracket it didn't open, or a colon
 * or question mark before white space.
 */
function pathEnd(text: string, start: number): number {
  let depth = 0;
  let end = start;
  for (;;) {
    for (; end < text.length; end += 1) {
      const c = text.charAt(end);
      if (/\s/.test(c) || (c === ")" && depth === 0) || /^(?:["<>|*]|['\x60](?!\w)|[:?](?=\s|$))/.test(text.slice(end, end + 2))) {
        break;
      }
      depth += c === "(" ? 1 : c === ")" ? -1 : 0;
    }
    const gap = /^[ \t]+/.exec(text.slice(end))?.[0];
    if (gap === undefined || !continues(text.slice(start, end), text.slice(end + gap.length))) {
      break;
    }
    end += gap.length;
  }
  // Punctuation the text ends with is not part of the path.
  return start + text.slice(start, end).replace(/[.,;!\s]+$/, "").length;
}

/** A folder that holds home folders: what follows it starts with a user name, so it is never just cut off. */
function holdsHomes(prefix: string): boolean {
  const parts = (p: string): string[] => p.split(SEP).filter((x) => x !== "").map((x) => x.toLowerCase());
  const own = parts(prefix);
  const home = parts(homedir());
  return /^(?:homes?|users|profiles)$/.test(own.at(-1) ?? "") || (own.length < home.length && own.every((x, i) => x === home[i]));
}

/** The pattern of a known prefix, either slash. */
const patternOf = (prefix: string): string => prefix.replace(/[\\/]+$/, "").split(/[\\/]+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\\\/]+");

/**
 * A reason without any local path in it (a git message may quote one). In order: host names go (`HOSTS`); a quoted path goes
 * whole, whatever it holds; the known local prefixes go (case-insensitive, either slash), only at a left boundary (`LEFT`) and where the prefix ends a folder name, but never
 * a folder of home folders (that would leave the name behind); any path left that `ROOT` knows by its shape, or that starts with such a folder,
 * goes (`pathEnd`). A deep path without a space shows its last name, others `<path>`. Nothing is looked up on disk.
 */
export function scrub(why: string, prefixes: readonly string[] = []): string {
  const known = [...new Set(prefixes)].sort((a, b) => b.length - a.length);
  const holders = known.filter(holdsHomes).map((p) => `${LEFT}${patternOf(p)}(?=[\\\\/])`);
  const anyRoot = `(?:${[ROOT, ...holders].join("|")})`;
  let out = why.replace(FILE_HOST, "").replace(HOSTS, "<host>");
  out = out.replace(new RegExp(`(["'\x60])(${anyRoot}[^\\n]*?)\\1(?!\\w)`, "g"), (_m, q: string, p: string) => `${q}${shown(p)}${q}`);
  for (const p of known.filter((x) => !holdsHomes(x))) {
    // After a drive or share only a colon ends a name: a comma or bracket may go on it.
    const after = WINDOWS.test(p) ? ":(?:\\s|$)" : "[:,;.!?]+(?:\\s|$)|[()]";
    out = out.replace(new RegExp(`${LEFT}${patternOf(p)}(?:[\\\\/]+|(?=["'\x60](?!\\w)|$|${after}))`, "gi"), (match) => (/[\\/]$/.test(match) || match === "" ? "" : "<path>"));
  }
  const root = new RegExp(anyRoot, "g");
  let result = "";
  let at = 0;
  for (let m = root.exec(out); m !== null; m = root.exec(out)) {
    if (m.index < at) {
      continue;
    }
    const end = pathEnd(out, m.index);
    result += out.slice(at, m.index) + shown(out.slice(m.index, end));
    at = end;
    root.lastIndex = end;
  }
  return result + out.slice(at);
}

export const CLEANUP_KEY = "cleanup";
const TEXT = "Clean up worktrees that `braid clean` can't remove";

/** Reasons that are no user's to settle: the checkout clean runs in, and the main checkout. */
export const userCanAct = (why: string): boolean => why !== "it is this checkout" && why !== "it is the main checkout" && !why.startsWith(BUSY);

/** The disk use of a folder in bytes, links not followed; an unreadable entry counts 0. */
export function folderSize(dir: string): number {
  let total = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const d = stack.pop() as string;
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) {
        stack.push(p);
      } else if (!e.isSymbolicLink()) {
        try {
          total += lstatSync(p).size;
        } catch {
          // gone meanwhile
        }
      }
    }
  }
  return total;
}

/** `1.2 GB`, `340 MB`, `12 KB`, `0 B`. */
export function human(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${i === 0 || v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

const isCleanup = (r: Request): boolean => r.kind === "action" && r.key === CLEANUP_KEY && r.by === undefined && r.to === undefined;

/** The open cleanup request of the project, newest first; clean only ever keeps one open. */
function openOnes(root: string): Request[] {
  return loadRequests(root).filter((r) => r.state === "open" && isCleanup(r)).sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * What a list says: per listed folder its name, item and reason, in order, and how many more the cut left out. Sizes don't count (they change as
 * the user works, and only `--sizes` runs have them), nor does the lead text.
 */
const listKey = (context: string): string[] => [...context.matchAll(/^- (?:(.+?)(?: \[[^\]]*\])?: (.*)|(… and \d+ more).*)$/gm)].map((m) => m[3] ?? `${m[1]}: ${m[2]}`);

/** The request's context: one line per folder, with its size when it was measured, cut to the record's limit. */
export function contextOf(needs: readonly Need[], prefixes: readonly string[] = []): string {
  const measured = needs.length > 0 && needs.every((n) => n.size !== undefined);
  const total = needs.reduce((n, x) => n + (x.size ?? 0), 0);
  const lead = `Clean removed what it could and kept these ${needs.length} worktrees${measured ? ` (${human(total)} in all)` : ""}. Each holds work or is a folder git won't remove, so only you can decide: push or commit the work, or delete the folder yourself. Then run \`braid clean --yes\` again; this request closes when none is left.\n\n`;
  const lines: string[] = [];
  let used = lead.length;
  for (const [i, n] of needs.entries()) {
    const line = `- ${folderName(n.path)}${n.item == null ? "" : ` (${n.item})`}${n.size === undefined ? "" : ` [${human(n.size)}]`}: ${scrub(n.why, prefixes)}`;
    if (used + line.length + 40 > CONTEXT_MAX) {
      lines.push(`- … and ${needs.length - i} more (run \`braid clean\` to list them)`);
      break;
    }
    lines.push(line);
    used += line.length + 1;
  }
  return `${lead}${lines.join("\n")}`;
}

export type Synced = { readonly did: "none" | "no braid" } | { readonly did: "opened" | "updated" | "moved" | "kept" | "closed"; readonly handle: string; readonly warning: string | null };

let betweenReadAndWrite: (() => void) | undefined;

/** Sets or clears a test hook run after the open request was read and before its list is written, to close it in between. */
export function raceForTest(hook: (() => void) | undefined): void {
  betweenReadAndWrite = hook;
}

/**
 * Brings the project's cleanup request up to date with `needs` (a `size` on a need is shown; none is measured here). `id` is the item it opens
 * on, unless one is open already: an open request stays on its item, so its handle doesn't move between runs, except one on a braid of `running`
 * (not Done) that holds none of the folders, which moves to `id` (0159/C). Nothing opened and none open: `none`. A list, none open and no `id`
 * (no braid to put it on): `no braid`.
 * With `dry`, nothing is written: the same answer, saying what a real run would do.
 */
export function syncCleanupRequest(root: string, needs: readonly Need[], id: string, dry: boolean, now: Date = new Date(), fetchAgeMs?: number, running: ReadonlySet<string> = new Set()): Synced {
  // A dry run may use a fetch of the record up to `fetchAgeMs` old (0152/F); a real run fetches now.
  if (dry && fetchAgeMs !== undefined) {
    fetchBranchCached(root, REQUESTS, fetchAgeMs);
  } else {
    fetchBranch(root, REQUESTS);
  }
  const open = openOnes(root);
  const [current, ...older] = open;
  if (needs.length === 0) {
    if (current === undefined) {
      return { did: "none" };
    }
    if (dry) {
      return { did: "closed", handle: handleOf(current), warning: null };
    }
    // Every open cleanup request goes, one a crashed run left on another item too.
    let warning: string | null = null;
    for (const o of open) {
      warning ??= closeRequest(root, o.id, undefined, { state: "withdrawn", who: "board", text: "nothing left to clean" }, (r) => !isCleanup(r)).warning;
    }
    return { did: "closed", handle: handleOf(current), warning };
  }
  if (current === undefined && id === "") {
    return { did: "no braid" };
  }
  const context = contextOf(needs, localPrefixes(root, needs.map((n) => n.path)));
  const number = current?.id.slice(0, 4) ?? "";
  // An older build opened it on a running braid, or its folders there are settled: it would show that braid as needing the user for nothing.
  const move = current !== undefined && id !== "" && running.has(number) && !needs.some((n) => n.item?.slice(0, 4) === number);
  const same = !move && current !== undefined && older.length === 0 && JSON.stringify(listKey(current.context ?? "")) === JSON.stringify(listKey(context));
  if (same) {
    return { did: "kept", handle: handleOf(current), warning: null };
  }
  const did = current === undefined ? "opened" : move ? "moved" : "updated";
  if (dry) {
    return { did, handle: current === undefined ? "" : handleOf(current), warning: null };
  }
  let warning: string | null = null;
  const withdraw = (o: Request, by: string): void => {
    warning ??= closeRequest(root, o.id, undefined, { state: "withdrawn", who: "board", text: `replaced by ${by}` }, (r) => !isCleanup(r) || r.code !== o.code).warning;
  };
  if (current !== undefined && !move) {
    // The open request stays, with its handle: only its list is brought up to date. Any further open one (a crashed or concurrent run's) is withdrawn.
    betweenReadAndWrite?.();
    const set = setContext(root, current.code, context);
    warning = set.warning;
    // Nothing written can also mean it says this already; only a request closed since the read is lost, and a new one is opened then.
    if (set.found || openOnes(root).some((o) => o.code === current.code)) {
      for (const o of older) {
        withdraw(o, handleOf(current));
      }
      return { did: "updated", handle: handleOf(current), warning };
    }
  }
  const opened = openRequest(root, { id, kind: "action", text: TEXT, context, key: CLEANUP_KEY, at: now.toISOString(), thread: null });
  warning ??= opened.warning;
  // The ones read above are replaced; two runs at once may each have opened one (each saw none): keep only the newest, the same on both sides.
  const read = new Set(open.map((o) => o.code));
  for (const o of openOnes(root)) {
    if (o.code !== opened.code && (read.has(o.code) || o.at < now.toISOString() || (o.at === now.toISOString() && o.code < opened.code))) {
      withdraw(o, opened.handle);
    }
  }
  return { did: move ? "moved" : "opened", handle: opened.handle, warning };
}
