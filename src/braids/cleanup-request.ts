// The project's one cleanup request (0085/C): when `braid clean --yes` can't remove a worktree of a finished item, the user is asked to act.
// One `action` request per project, key `cleanup`, to the user, listing each folder with its size and why it stays. Each run brings it up to date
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
}

/** The folder's own name, without its local parent: the request is pushed to the public record branch, which holds no local path, user or host name. */
export const folderName = (path: string): string => path.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1) ?? path;

/** The local prefixes a reason may quote, which the public record must not carry: the home folder, the repository and its parent, the folders' parents. */
export const localPrefixes = (root: string, paths: readonly string[]): string[] => [homedir(), root, dirname(root), ...paths.map((p) => dirname(p)), ...paths.map((p) => dirname(dirname(p)))].filter((p) => p.length > 3);

const ROOT = String.raw`(?:[A-Za-z]:[\\/]|\\\\[^\s\\/'"\x60]|(?<![\w.~])~[\\/]|(?<![\w.:~])/(?=[^\s/]))`;
const SEP = /[\\/]/;
const STOP = /[.,;:!?]+$/;

/** What stands in for a path: its last folder name when the path is deep enough that the name can't be a user or host name, else a fixed word. */
const shown = (path: string): string => {
  const segments = path.split(SEP).filter((x) => x !== "" && !/^[A-Za-z]:$/.test(x) && x !== "~");
  return segments.length >= 3 ? folderName(path) : "<path>";
};

/** The end of an unquoted path that may hold spaces: it goes on over words that hold a separator and over one bare capitalised word (a name with a space), so it drops more rather than less. */
function pathEnd(text: string, start: number): number {
  let end = start;
  let bare = false;
  for (;;) {
    const word = (/^[^\s'"\x60()]*/.exec(text.slice(end)) as RegExpExecArray)[0];
    const kept = word.replace(STOP, "");
    end += kept.length;
    if (kept.length !== word.length) {
      return end;
    }
    const next = /^([ \t]+)([^\s'"\x60()]+)/.exec(text.slice(end));
    const w = next?.[2];
    if (next === null || w === undefined) {
      return end;
    }
    if (SEP.test(w)) {
      end += next[1]?.length ?? 0;
    } else if (!bare && /^[A-Z][\w-]*$/.test(w)) {
      bare = true;
      end += next[1]?.length ?? 0;
    } else {
      return end;
    }
  }
}

/**
 * A reason without any local path in it (a git message may quote one). In order: a quoted path goes whole, whatever spaces it holds; the known
 * local prefixes go (case-insensitive, either slash), only where the prefix ends a folder name; any absolute path left (drive, UNC, `~`, POSIX)
 * goes up to the end of the run that still looks like a path, when in doubt dropping more. A deep path shows its last name, others `<path>`.
 */
export function scrub(why: string, prefixes: readonly string[] = []): string {
  let out = why.replace(new RegExp(`(["'\x60])(${ROOT}[^"'\x60\n]*?)\\1`, "g"), (_m, q: string, p: string) => `${q}${shown(p)}${q}`);
  for (const p of [...new Set(prefixes)].sort((a, b) => b.length - a.length)) {
    const pattern = p.replace(/[\\/]+$/, "").split(/[\\/]+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\\\/]+");
    out = out.replace(new RegExp(`${pattern}(?:[\\\\/]+|(?=["'\x60]|$))`, "gi"), "");
  }
  const root = new RegExp(ROOT, "g");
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

/** What a list says, without sizes (they change as the user works): `path: why` per folder, in order. */
const listKey = (context: string): string[] => [...context.matchAll(/^- (.+) \[[^\]]*\]: (.*)$/gm)].map((m) => `${m[1]}: ${m[2]}`);

/** The request's context: one line per folder, with its size, cut to the record's limit. */
export function contextOf(needs: readonly (Need & { readonly size: number })[], prefixes: readonly string[] = []): string {
  const total = needs.reduce((n, x) => n + x.size, 0);
  const lead = `Clean removed what it could and kept these ${needs.length} worktrees (${human(total)} in all). Each holds work or is a folder git won't remove, so only you can decide: push or commit the work, or delete the folder yourself. Then run \`braid clean --yes\` again; this request closes when none is left.\n\n`;
  const lines: string[] = [];
  let used = lead.length;
  for (const [i, n] of needs.entries()) {
    const line = `- ${folderName(n.path)}${n.item == null ? "" : ` (${n.item})`} [${human(n.size)}]: ${scrub(n.why, prefixes)}`;
    if (used + line.length + 40 > CONTEXT_MAX) {
      lines.push(`- … and ${needs.length - i} more (run \`braid clean\` to list them)`);
      break;
    }
    lines.push(line);
    used += line.length + 1;
  }
  return `${lead}${lines.join("\n")}`;
}

export type Synced = { readonly did: "none" } | { readonly did: "opened" | "updated" | "kept" | "closed"; readonly handle: string; readonly warning: string | null };

/**
 * Brings the project's cleanup request up to date with `needs` (sizes are computed here, for these folders only). `id` is the item it opens
 * on, unless one is open already: an open request stays on its item, so its handle doesn't move between runs. Nothing opened and none open: `none`.
 * With `dry`, nothing is written: the same answer, saying what a real run would do.
 */
export function syncCleanupRequest(root: string, needs: readonly Need[], id: string, dry: boolean, now: Date = new Date(), fetchAgeMs?: number): Synced {
  // A dry run may use a fetch of the record up to `fetchAgeMs` old (0152/F); a real run fetches now.
  if (dry && fetchAgeMs !== undefined) {
    fetchBranchCached(root, REQUESTS, fetchAgeMs);
  } else {
    fetchBranch(root, REQUESTS);
  }
  const open = openOnes(root);
  const [current, ...older] = open;
  const sized = needs.map((n) => ({ ...n, size: folderSize(n.path) }));
  if (sized.length === 0) {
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
  const context = contextOf(sized, localPrefixes(root, needs.map((n) => n.path)));
  const same = current !== undefined && older.length === 0 && JSON.stringify(listKey(current.context ?? "")) === JSON.stringify(listKey(context));
  if (same) {
    return { did: "kept", handle: handleOf(current), warning: null };
  }
  if (dry) {
    return { did: current === undefined ? "opened" : "updated", handle: current === undefined ? "" : handleOf(current), warning: null };
  }
  let warning: string | null = null;
  if (current !== undefined) {
    // The open request stays, with its handle: only its list is brought up to date. Any further open one (a crashed or concurrent run's) is withdrawn.
    warning = setContext(root, current.code, context).warning;
    for (const o of older) {
      warning ??= closeRequest(root, o.id, undefined, { state: "withdrawn", who: "board", text: `replaced by ${handleOf(current)}` }, (r) => !isCleanup(r) || r.code !== o.code).warning;
    }
    return { did: "updated", handle: handleOf(current), warning };
  }
  const opened = openRequest(root, { id, kind: "action", text: TEXT, context, key: CLEANUP_KEY, at: now.toISOString(), thread: null });
  warning = opened.warning;
  // Two runs at once may each have opened one (each saw none): read the record again and keep only the newest, the same on both sides.
  for (const o of openOnes(root)) {
    if (o.code !== opened.code && (o.at < now.toISOString() || (o.at === now.toISOString() && o.code < opened.code))) {
      warning ??= closeRequest(root, o.id, undefined, { state: "withdrawn", who: "board", text: `replaced by ${opened.handle}` }, (r) => !isCleanup(r) || r.code !== o.code).warning;
    }
  }
  return { did: "opened", handle: opened.handle, warning };
}
