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
import { BUSY, IN_USE, STORE_SAYS } from "./remove-worktree.js";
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
const HOSTS = new RegExp(`(?:[\\w.-]+@[\\w.-]+|(?<![\\w.@\\\\-]|(?<!/)/)(?!file:)[\\w.-]{2,})(?=:(?:~[\\\\/]|/(?:${PRIVATE_ROOTS})/|[A-Za-z]:[\\\\/]))`, "g");
/** A path that names a person or a machine by its shape. */
const PRIVATE = new RegExp(`^${ROOT}`);
/**
 * A known prefix is left alone only inside a route or an http(s) URL (`/api/home/x`): after a `/segment` or `segment/` that starts a word.
 * After `//host`, `:`, `=` or a glued option (`-I/home/x`) it still goes (0159/C).
 */
const LEFT = String.raw`(?<!(?<![^\s([{"'\x60=,])(?:/|(?=[A-Za-z]))[\w.%{}~-]+(?:/[\w.%{}~-]+)*|https?://[^\s"'\x60]*)`;
const SEP = /[\\/]/;

/** What stands in for a path: its last folder name when the path is deep, holds no space and is no home folder itself (a name there is a user's), else a fixed word. */
const shown = (path: string): string => {
  const segments = path.split(SEP).filter((x) => x !== "" && !/^[A-Za-z]:$/.test(x) && x !== "~");
  const above = segments.at(-2) ?? "";
  return segments.length >= 3 && !/\s/.test(path) && !/^(?:homes?|users|profiles)$/i.test(above) ? folderName(path) : "<path>";
};

/** A route, a slash command, a `key=/…` or a URL after a space: no name holds a `/` there, so the path before it ends. */
const NEW_PATH = /^[ \t]+(?:[([{'\x60]*\/[\w.~%{-]|[\w.-]+=\/|[a-z][a-z0-9+.-]*:\/\/)/i;

/** What follows a path up to the next route, slash command or URL on its line (`NEW_PATH`), for the check that lets a bare route pass (0197). */
export const beforeNewPath = (rest: string): string => {
  const line = rest.split(/\r?\n/, 1)[0] ?? "";
  const next = [...line.matchAll(/[ \t]+/g)].find((m) => NEW_PATH.test(line.slice(m.index)));
  return line.slice(0, next?.index);
};

/**
 * The end of an unquoted path. A folder or user name may hold spaces, commas, dashes or any word, so nothing in the text tells where a name
 * ends: the path goes to the line end, a character no Windows name holds, a closing bracket it didn't open, a colon or question mark before
 * white space, or a route, slash command or URL (`NEW_PATH`). Words after a path are lost rather than a part of a name published.
 */
function pathEnd(text: string, start: number): number {
  let depth = 0;
  let end = start;
  for (; end < text.length; end += 1) {
    const c = text.charAt(end);
    const ahead = text.slice(end, end + 64);
    if ((c === ")" && depth === 0) || /^(?:["<>|*\r\n]|[:?](?=\s|$))/.test(ahead) || NEW_PATH.test(ahead)) {
      break;
    }
    depth += c === "(" ? 1 : c === ")" ? -1 : 0;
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

/** A known prefix that holds no home folders, where it ends a folder name and isn't inside a route (`LEFT`). */
function knownPrefix(p: string): RegExp {
  // In a private path only a colon ends a name: a comma or bracket may go on it (`pathEnd` then takes it whole).
  const after = PRIVATE.test(`${p}/x`) ? ":(?:\\s|$)" : "[:,;.!?]+(?:\\s|$)|[()]";
  return new RegExp(`${LEFT}${patternOf(p)}(?:[\\\\/]+|(?=["'\x60](?!\\w)|$|${after}))`, "gi");
}

/**
 * A reason without any local path in it (a git message may quote one). In order: host names go (`HOSTS`); a quoted path goes
 * whole, whatever it holds; the known local prefixes go (case-insensitive, either slash), not inside a route (`LEFT`) and only where the prefix ends a folder name, but never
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
    out = out.replace(knownPrefix(p), (match) => (/[\\/]$/.test(match) || match === "" ? "" : "<path>"));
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

/** The word or path that starts at `at`: up to the closing quote when a quote stands before it, else to a space or a character no path holds, without closing punctuation. */
function wordAt(text: string, at: number, least: number): string {
  const quote = text.charAt(at - 1);
  const line = text.slice(at).split("\n", 1)[0] ?? "";
  const close = /["'\x60]/.test(quote) ? line.search(new RegExp(`${quote}(?!\\w)`)) : -1;
  const word = close > 0 ? line.slice(0, close) : (/^[^\s"'\x60<>|*]*/.exec(line)?.[0] ?? "").replace(/[.,;:!?)\]}]+$/, "");
  return word.length >= least ? word : text.slice(at, at + least);
}

/**
 * The local paths of a text and where each starts (0093/B), for the check that refuses a text (src/braids/private-text.ts): what `scrub`
 * would take out, except a path that starts with `~`, which names neither a person nor a machine. A name with a space in it shows up to the space, unless quoted.
 */
export function pathsIn(text: string, prefixes: readonly string[] = []): { readonly path: string; readonly at: number }[] {
  const known = [...new Set(prefixes)];
  const holders = known.filter(holdsHomes).map((p) => `${LEFT}${patternOf(p)}(?=[\\\\/])`);
  const patterns = [FILE_HOST, HOSTS, new RegExp([ROOT, ...holders].join("|"), "g"), ...known.filter((x) => !holdsHomes(x)).map(knownPrefix)];
  const starts = patterns
    .flatMap((re) => [...text.matchAll(re)].map((m) => ({ at: m.index, least: m[0].length })))
    .filter((m) => text.charAt(m.at) !== "~")
    .sort((a, b) => a.at - b.at || b.least - a.least);
  const out: { path: string; at: number }[] = [];
  let end = 0;
  for (const { at, least } of starts) {
    if (at >= end) {
      const path = wordAt(text, at, least);
      out.push({ path, at });
      end = at + path.length;
    }
  }
  return out;
}

export const CLEANUP_KEY = "cleanup";
const TEXT = "Clean up worktrees that `braid clean` can't remove";

/** Reasons that are no user's to settle: the checkout clean runs in, the main checkout, a folder still held, and a T3 thread's folder (0088/K). */
export const userCanAct = (why: string): boolean => why !== "it is this checkout" && why !== "it is the main checkout" && !why.startsWith(BUSY) && !why.startsWith(IN_USE) && !why.startsWith(STORE_SAYS);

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
  // Closed during the write with no braid to put a new one on: none is opened on an empty item.
  if (id === "") {
    return { did: "no braid" };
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
