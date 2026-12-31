// Claude's scratchpads (0088/X): the temporary folder Claude Code gives each chat, `<Claude's temporary folder>/<16 hex>/<chat id>/`, with `scratchpad`,
// `tasks` and the like in it. The whole-project `braid clean` lists them, and removes those of braid's own helpers that have stopped and that nobody
// touched for `SCRATCHPAD_KEEP_DAYS`. What goes can't be got back, so anything that isn't certain stays: where the folder is, whose chat it is, what
// is in it. Another chat's is only measured. Claude's transcripts are elsewhere and are not touched.
import { existsSync, lstatSync, readdirSync, readFileSync, type Dirent } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { CHAT_ID, type HelperChat } from "../t3/chats.js";
import { filesUnder, holdsGit, humanBytes, message, partialText, removeListed, type Found } from "./artifacts.js";
import { isCited, type Citations, type CitedPath } from "./citations.js";
import { DamagedRecord, type Pruned } from "./pruned-record.js";
import { measure, SCRATCHPAD_AGE_MS, total, type MeasureOptions } from "./sizes.js";

/** A finished helper's scratchpad stays this many days after its last run and its newest file. */
export const SCRATCHPAD_KEEP_DAYS = 7;
/** One this big gets a line of its own in the list. */
export const LISTED_BYTES = 100 * 1024 * 1024;
const DAY = 86_400_000;

/** Claude Code's temporary folder, or why it isn't sure which it is. */
export type ClaudeTemp = { readonly dir: string } | { readonly why: string };

/**
 * Where Claude Code documents it (code.claude.com/docs, "Session scratchpad directory" and `CLAUDE_CODE_TMPDIR`, read 2026-12-31): `claude` in the
 * system's temporary folder on Windows, `claude-<uid>` elsewhere, or in the folder `CLAUDE_CODE_TMPDIR` names, set in the user's settings or, after
 * them, the environment. A project's settings can't set it. A managed setting isn't read: then this folder is the older one, if it is there at all.
 */
export function claudeTemp(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, uid: number | undefined = process.getuid?.()): ClaudeTemp {
  const config = env["CLAUDE_CONFIG_DIR"];
  const file = join(config !== undefined && config !== "" ? config : join(homedir(), ".claude"), "settings.json");
  let set: unknown;
  try {
    const json = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")) as { env?: Record<string, unknown> } | null;
    set = json?.env?.["CLAUDE_CODE_TMPDIR"];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      return { why: "Claude Code's settings.json can't be read, and it may name another folder" };
    }
  }
  set ??= env["CLAUDE_CODE_TMPDIR"] === "" ? undefined : env["CLAUDE_CODE_TMPDIR"];
  const base = set ?? (platform === "darwin" ? "/private/tmp" : tmpdir());
  if (typeof base !== "string" || !isAbsolute(base)) {
    return { why: "CLAUDE_CODE_TMPDIR is not an absolute path" };
  }
  if (platform !== "win32" && uid === undefined) {
    return { why: "the user's id isn't known, and the folder is named after it" };
  }
  return { dir: join(base, platform === "win32" ? "claude" : `claude-${uid}`) };
}

export interface ChatFolder {
  readonly path: string;
  /** The chat's id. */
  readonly chat: string;
}

/** The chats' folders in Claude's temporary folder, and how many other things are there; null when there is no such folder. Links are never followed. */
export function chatFolders(dir: string): { readonly chats: readonly ChatFolder[]; readonly others: number } | { readonly why: string } | null {
  let top: Dirent[];
  try {
    const st = lstatSync(dir);
    if (!st.isDirectory()) {
      return { why: `${dir} is a link or no folder` };
    }
    if (process.getuid !== undefined && st.uid !== process.getuid()) {
      return { why: `${dir} is another user's` };
    }
    top = readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? null : { why: `${dir} can't be read (${message(error)})` };
  }
  const chats: ChatFolder[] = [];
  let others = 0;
  for (const e of top) {
    let inside: Dirent[] | null = null;
    if (e.isDirectory() && /^[0-9a-f]{16}$/.test(e.name)) {
      try {
        inside = readdirSync(join(dir, e.name), { withFileTypes: true });
      } catch {
        // Counted below as something else: nothing in it is judged.
      }
    }
    if (inside === null) {
      others += 1;
      continue;
    }
    for (const c of inside) {
      if (c.isDirectory() && CHAT_ID.test(c.name)) {
        chats.push({ path: join(dir, e.name, c.name), chat: c.name });
      } else {
        others += 1;
      }
    }
  }
  return { chats, others };
}

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
/** The folders Claude makes in a chat's own: many texts name them, meaning no file. */
const FIXED = ["scratchpad", "tasks"];
/** A text cites a scratchpad's file by a path with the chat's folder in it; the folder alone keeps all it holds. */
export const SCRATCHPAD_PATH: CitedPath = {
  at: new RegExp(`((?:(?<=/)${UUID}|${UUID}(?=/))[^\\s)\\]\`'"<>*|{$%]*)`, "gi"),
  may: new RegExp(`[\\\\/]${UUID}|${UUID}[\\\\/]`, "i"),
  fixed: FIXED,
};

export interface ScratchpadOptions {
  /** `~/.braid`, where the sizes are kept. */
  readonly home: string;
  readonly temp: ClaudeTemp;
  readonly yes: boolean;
  readonly now: number;
  /** The chats of this project's helpers by id, or why they can't be told. */
  readonly helpers: () => ReadonlyMap<string, HelperChat> | { readonly why: string };
  /** Why the thread counts as going on, or null when it has stopped. */
  readonly goesOn: (thread: string) => string | null;
  /** The chat's helper as T3's database has it now, or why the chat stays; asked right before each removal. */
  readonly again: (chat: string, helper: HelperChat) => HelperChat | { readonly why: string };
  /** `fetchBranches`, only with `yes` and when something may go. */
  readonly fetch: () => string | null;
  /** `citations` with `SCRATCHPAD_PATH`, only when something may go. */
  readonly cited: (numbers: ReadonlySet<string>) => Citations | { readonly why: string };
  readonly record: (p: Pruned) => void;
  readonly progress?: (line: string) => void;
  /** How long to look through the old ones, to measure the rest, and to remove: nothing new starts after it. */
  readonly budgetMs: { readonly check: number; readonly sizes: number; readonly remove: number };
  readonly clock?: () => number;
  /** The files of a folder that may go; `filesUnder` unless given (tests). */
  readonly files?: typeof filesUnder;
  /** The size of a folder that is only listed; `walkSize` unless given (tests). */
  readonly walk?: NonNullable<MeasureOptions["walk"]>;
}

export interface ScratchpadResult {
  /** A line per scratchpad that goes or is kept against its age, and per reason that keeps them all. */
  readonly lines: readonly string[];
  /** The list, each line ended. */
  readonly section: string;
}

interface Going extends ChatFolder {
  readonly helper: HelperChat;
  readonly files: readonly Found[];
  readonly bytes: number;
  readonly what: string;
}

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** Its last run ended and none of its files was written since `old`. */
const past = (h: HelperChat, old: number): boolean => typeof h.ended === "number" && h.ended <= old;
const same = (a: readonly Found[], b: readonly Found[]): boolean => {
  const at = new Map(a.map((f) => [f.rel, f.at]));
  return a.length === b.length && b.every((f) => at.get(f.rel) === f.at);
};

const GIT = "it holds a git repository or worktree";

/** Lists Claude's scratchpads, and removes (without `yes`: names) those the rule lets go. */
export function cleanScratchpads(o: ScratchpadOptions): ScratchpadResult {
  if ("why" in o.temp) {
    return { lines: [], section: `Claude's scratchpads: not looked at (${o.temp.why})\n` };
  }
  const { dir } = o.temp;
  const found = chatFolders(dir);
  if (found === null) {
    return { lines: [], section: "" };
  }
  if ("why" in found) {
    return { lines: [], section: `Claude's scratchpads: not looked at (${found.why})\n` };
  }
  const helpers = found.chats.length === 0 ? new Map<string, HelperChat>() : o.helpers();
  const { lines, late, bytes } = "why" in helpers
    ? { lines: [`keep Claude's scratchpads in ${dir}: whose they are can't be told (${helpers.why}), so none is removed`], late: new Set<string>(), bytes: 0 }
    : remove(o, found.chats.flatMap((c) => {
      const helper = helpers.get(c.chat);
      return helper === undefined ? [] : [{ ...c, helper }];
    }));
  // As the artifact prune counts; the board's sweep reads the line.
  const goes = lines.filter((l) => /^(?:would )?removed? /.test(l)).length;
  const kept = lines.filter((l) => l.startsWith("keep scratchpad ")).length;
  const counts = goes + kept === 0 ? "" : `scratchpads: ${goes} ${o.yes ? "removed" : "would be removed"}${bytes > 0 ? ` (${humanBytes(bytes)})` : ""}, ${kept} kept\n`;
  const known = "why" in helpers ? new Map<string, HelperChat>() : helpers;
  // Only a helper's may have gone; there are thousands of others.
  return { lines, section: counts + list(o, dir, found.chats.filter((c) => !known.has(c.chat) || existsSync(c.path)), late, found.others, known) };
}

/** Judges the helpers' scratchpads and removes those that go: the lines, and the folders the time limit left unread. Everything is read before anything is deleted. */
function remove(o: ScratchpadOptions, chats: readonly (ChatFolder & { readonly helper: HelperChat })[]): { readonly lines: string[]; readonly late: ReadonlySet<string>; readonly bytes: number } {
  const clock = o.clock ?? Date.now;
  const old = o.now - SCRATCHPAD_KEEP_DAYS * DAY;
  const lines: string[] = [];
  // The database first: only these are walked, those looked at longest ago first, so a run that ran out of time is followed by one that goes on.
  const due = new Map(chats.filter((c) => past(c.helper, old) && o.goesOn(c.helper.thread) === null).map((c) => [c.path, c]));
  const read = new Map<string, Found[] | { readonly why: string } | "young">();
  const files = o.files ?? filesUnder;
  measure([...due.keys()].map((path) => ({ path, maxAgeMs: -Infinity })), {
    home: o.home, budgetMs: o.budgetMs.check, now: clock,
    walk: (path, over) => {
      // The first sign that it stays ends the walk: a clone's tens of thousands of files need no look. Its size is the list's to measure.
      let stays: "young" | { readonly why: string } | null = null;
      let late = false;
      const stop = (rel: string, at: number | null): boolean => {
        // The time limit ends it too: it counts as not looked through, and as looked at last, so a huge one doesn't keep the others waiting.
        late = over();
        stays = late ? null : /(^|\/)\.git$/.test(rel) ? { why: GIT } : at !== null && at > old ? "young" : null;
        return late || stays !== null;
      };
      try {
        const all = files(dirname(path), path, stop);
        if (late) {
          return { bytes: all.reduce((n, f) => n + f.bytes, 0), partial: true };
        }
        read.set(path, stays ?? (holdsGit(all) ? { why: GIT } : all));
        return stays === null ? all.reduce((n, f) => n + f.bytes, 0) : null;
      } catch (error) {
        read.set(path, { why: `it can't be read whole (${message(error)})` });
        return null;
      }
    },
  });
  const named = (c: ChatFolder & { readonly helper: HelperChat }): string => `scratchpad ${c.path} (${c.helper.role} of ${c.helper.item}`;
  const going: Going[] = [];
  for (const c of due.values()) {
    const all = read.get(c.path);
    if (all === undefined || all === "young") {
      continue;
    }
    if ("why" in all) {
      lines.push(`keep ${named(c)}): ${all.why}`);
    } else {
      const bytes = all.reduce((n, f) => n + f.bytes, 0);
      going.push({ ...c, files: all, bytes, what: `${named(c)}, ended ${Math.floor((o.now - (c.helper.ended as number)) / DAY)} days ago, ${humanBytes(bytes)})` });
    }
  }
  const late = new Set([...due.keys()].filter((path) => !read.has(path) && existsSync(path)));
  if (late.size > 0) {
    // A dry run names everything that may go.
    lines.push(...(o.yes ? [] : [...due.values()].filter((c) => late.has(c.path)).map((c) => `may remove ${named(c)}): not looked through yet`)));
    lines.push(`${count(late.size, "older scratchpad")} of finished helpers not looked through: the time limit was reached; the next run goes on with them`);
  }
  if (going.length === 0) {
    return { lines, late, bytes: 0 };
  }
  const offline = o.yes ? o.fetch() : null;
  if (offline !== null) {
    lines.push(`keep ${count(going.length, "scratchpad")} of finished helpers: origin's branches can't be fetched (${offline}), and one may cite the files`);
    return { lines, late, bytes: 0 };
  }
  const cited = o.cited(new Set(going.map((g) => g.helper.item.slice(0, 4))));
  if ("why" in cited) {
    lines.push(`keep ${count(going.length, "scratchpad")} of finished helpers: the texts that may cite the files can't all be read: ${cited.why}`);
    return { lines, late, bytes: 0 };
  }
  const start = clock();
  let left = 0;
  let bytes = 0;
  for (const g of going) {
    const names = g.files.filter((f) => isCited(f.rel, g.helper.item.slice(0, 4), cited, FIXED));
    if (names.length > 0) {
      lines.push(`keep ${g.what}: a braid's texts name ${names.length === 1 ? `a file in it, ${names[0]?.rel.slice(g.chat.length + 1)}` : `${names.length} files in it, such as ${names[0]?.rel.slice(g.chat.length + 1)}`}`);
    } else if (!o.yes) {
      lines.push(`would remove ${g.what}`);
      bytes += g.bytes;
    } else if (clock() - start >= o.budgetMs.remove) {
      left += 1;
    } else {
      o.progress?.(`removing ${g.what}`);
      const { line, stop } = removeOne(o, g, old, files);
      lines.push(line);
      bytes += line.startsWith("removed ") ? g.bytes : 0;
      if (stop) {
        break;
      }
    }
  }
  if (left > 0) {
    lines.push(`${count(left, "scratchpad")} of finished helpers not removed yet: the time limit was reached; the next run goes on with them`);
  }
  return { lines, late, bytes };
}

/** Removes one, once T3's database and the folder say again what they said; `stop`: nothing more may go in this run. */
function removeOne(o: ScratchpadOptions, g: Going, old: number, files: typeof filesUnder): { readonly line: string; readonly stop?: true } {
  const keep = (why: string): string => `keep ${g.what}: ${why}`;
  const base = dirname(g.path);
  let why: string | null = null;
  try {
    // A folder in it replaced by a link since then shows here too: the files it had are missing.
    why = same(g.files, files(base, g.path)) ? null : "a file in it changed since it was looked through";
  } catch (error) {
    why = `it can't be read whole any more (${message(error)})`;
  }
  if (why === null) {
    const now = o.again(g.chat, g.helper);
    why = "why" in now ? now.why : past(now, old) ? null : "its helper ran again";
  }
  if (why !== null) {
    return { line: keep(why) };
  }
  // Named by its two folders: a chat may have one for each folder it ran in.
  const gone: Pruned = { name: `scratchpad ${g.path.split(/[\\/]/).slice(-2).join("/")}`, item: g.helper.item, bytes: g.bytes, at: new Date(o.now).toISOString(), kept: 0 };
  try {
    o.record({ ...gone, going: true });
  } catch (error) {
    return { line: keep(error instanceof DamagedRecord ? error.message : `what is deleted can't be recorded (${message(error)}), so nothing more is removed`), stop: true };
  }
  const r = removeListed(base, g.path, g.files, new Set());
  try {
    o.record(r.why === null ? gone : { ...gone, bytes: g.bytes - r.left, failed: r.why });
  } catch {
    // The entry recorded before the deletion stands.
  }
  return { line: r.why === null ? `removed ${g.what}` : keep(r.why) };
}

/** The section of the output: the big ones, and one line for the rest. */
function list(o: ScratchpadOptions, dir: string, chats: readonly ChatFolder[], late: ReadonlySet<string>, others: number, helpers: ReadonlyMap<string, HelperChat>): string {
  // Asked for also with no chat left: it drops the sizes of those that are gone. One the time limit left unread isn't measured either: the next run
  // takes those measured longest ago first, so it must not look fresh.
  // This project's helpers first: they may go.
  const asks = [...chats.filter((c) => helpers.has(c.chat)), ...chats.filter((c) => !helpers.has(c.chat))];
  const sizes = measure(asks.map((c) => ({ path: c.path, maxAgeMs: SCRATCHPAD_AGE_MS, knownOnly: late.has(c.path) })), { home: o.home, budgetMs: o.budgetMs.sizes, all: dir, cut: true, ...(o.clock === undefined ? {} : { now: o.clock }), ...(o.walk === undefined ? {} : { walk: o.walk }) });
  const sizeOf = (c: ChatFolder): number => sizes.get(c.path)?.bytes ?? 0;
  const big = chats.filter((c) => sizeOf(c) >= LISTED_BYTES).sort((a, b) => sizeOf(b) - sizeOf(a));
  const rest = chats.filter((c) => sizeOf(c) < LISTED_BYTES).map((c) => c.path);
  const whose = (c: ChatFolder): string => {
    const h = helpers.get(c.chat);
    return h === undefined ? "another chat" : `${h.role} of ${h.item}`;
  };
  const out = [`Claude's scratchpads in ${dir}:`, ...big.map((c) => `  ${sizes.get(c.path)?.partial === true ? "at least " : ""}${humanBytes(sizeOf(c))}  ${c.path}  ${whose(c)}`)];
  if (rest.length > 0) {
    const sum = total(rest, sizes);
    const empty = rest.filter((p) => sizes.get(p)?.bytes === 0 && sizes.get(p)?.partial !== true).length;
    out.push(`  ${big.length === 0 ? "" : "and "}${count(rest.length, "scratchpad")} under ${humanBytes(LISTED_BYTES)}${sum.unmeasured === 0 ? "" : " or not measured yet"}: ${sum.unmeasured === rest.length && sum.bytes === 0 ? "?" : partialText(sum)}, ${empty} empty`);
  }
  if (others > 0) {
    out.push(`  and ${count(others, "other file or folder", "other files and folders")} there, not a chat's: not measured, never removed`);
  }
  return out.length === 1 ? "" : `${out.join("\n")}\n`;
}
