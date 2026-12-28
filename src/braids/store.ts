import { existsSync, readdirSync, readFileSync, statSync, type Dirent } from "node:fs";
import { compareLetters } from "./letters.js";
import { dirname, join, resolve } from "node:path";
import { parseBrief, type Brief } from "./brief.js";
import { FormatError, parseFrontMatter } from "./frontmatter.js";

export const BRAID_FOLDER = /^(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const STRAND_FOLDER = /^([A-Z]{1,2})-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const LOG_FILE = /^log-(\d{4}-\d{2}-\d{2})-([A-Za-z0-9]{8}|user|import)\.md$/;

/** Where an item was read from: a branch at a commit. Null means the working tree. */
export interface Source {
  /** The branch name as Git shows it: `braid/0006/A-x` or `origin/braid/0006/A-x`. */
  readonly branch: string;
  readonly commit: string;
}

/**
 * A read-only view of a repository's files: the working tree or one Git commit. Paths are
 * relative to the repository root, with forward slashes.
 */
export interface Tree {
  readonly source: Source | null;
  /** The entries of a folder, sorted; an empty list when it doesn't exist. */
  list(dir: string): readonly { readonly name: string; readonly isDir: boolean }[];
  /** A file's text; null when it doesn't exist. */
  read(file: string): string | null;
}

/** A `Tree` of files on disk, which can also say whether `braids`, `backlog` or `BRAID.md` is there. */
export interface WorkingFiles extends Tree {
  exists(path: string): boolean;
}

/**
 * What `primeWorkingTree` (src/braids/worktree.ts) read ahead for one root: the listing of each folder under `braids/`
 * and the text of each `brief.md`, read in parallel (0152/J). `fsTree` answers from it and reads the disk for anything
 * else (a folder holding a link, a file it did not read, a failed read). A read-only command sets it once at its start.
 */
export interface PrimedFiles {
  readonly root: string;
  readonly dirs: ReadonlyMap<string, readonly { readonly name: string; readonly isDir: boolean }[]>;
  readonly files: ReadonlyMap<string, string>;
}
let primed: PrimedFiles | null = null;
/** Sets, or with null clears, what `fsTree` answers from. */
export function setPrimedFiles(value: PrimedFiles | null): void {
  primed = value;
}

/** The working tree under `root`, read as asked (blocking; the board reads it with `readWorkingTree`). */
export function fsTree(root: string): WorkingFiles {
  const ahead = primed !== null && primed.root === resolve(root) ? primed : null;
  return {
    source: null,
    exists: (path) => existsSync(join(root, path)),
    list(dir) {
      const known = ahead?.dirs.get(dir);
      if (known !== undefined) {
        return known;
      }
      const path = join(root, dir);
      // One readdir with the entry types, no stat per entry (0152/I); only a link is followed to see what it points at.
      let entries: Dirent[];
      try {
        entries = readdirSync(path, { withFileTypes: true });
      } catch (error) {
        if (isMissing(error)) {
          return [];
        }
        throw error;
      }
      return entries
        .map((entry) => ({ name: entry.name, isDir: entry.isSymbolicLink() ? isDirectory(join(path, entry.name)) : entry.isDirectory() }))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },
    read(file) {
      const known = ahead?.files.get(file);
      if (known !== undefined) {
        return known;
      }
      // One read, not exists + stat + read; a missing file or a folder is null (0152/I).
      try {
        return readFileSync(join(root, file), "utf8");
      } catch (error) {
        if (isMissing(error) || (error as NodeJS.ErrnoException).code === "EISDIR") {
          return null;
        }
        throw error;
      }
    },
  };
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

export interface Item {
  readonly brief: Brief;
  /** Where the brief, report and logs were read from; null for the working tree. */
  readonly source: Source | null;
  /** The folder, relative to the repository root, with forward slashes. */
  readonly folder: string;
  readonly hasReport: boolean;
  /** Log file names, sorted. */
  readonly logs: readonly string[];
  /** Set on an item the board kept though its brief can't be read (`loadTree` with `keep`): the error's file and message. Its `brief` is a stand-in: only `id` and `title` are read from the file. */
  readonly unreadable?: { readonly file: string; readonly reason: string };
}

export interface Strand extends Item {
  readonly letter: string;
  /** The committer time (seconds) of the newest commit on its own branch, as `Braid.committed` (0135/L). */
  readonly committed?: number;
}

export interface Braid extends Item {
  readonly number: string;
  /** In run order: `order` first (missing last), then letter. */
  readonly strands: readonly Strand[];
  /** The committer time (seconds) of the newest commit on any of its branches; only `loadLiveBraids` sets it, and only when it has one (0174/B). */
  readonly committed?: number;
}

/** The nearest ancestor of `start` holding `braids/` or `.git`; `start` itself if none does. */
export function findRoot(start: string): string {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, "braids")) || existsSync(join(dir, ".git"))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      return resolve(start);
    }
    dir = parent;
  }
}

export function loadItem(tree: Tree, dir: string, id: string): Item {
  const name = `${dir}/brief.md`;
  const text = tree.read(name);
  if (text === null) {
    throw new FormatError(name, "file is missing");
  }
  const brief = parseBrief(text, name, id);
  const files = tree.list(dir).filter((e) => !e.isDir).map((e) => e.name);
  return {
    brief,
    source: tree.source,
    folder: dir,
    hasReport: files.includes("report.md"),
    logs: files.filter((entry) => LOG_FILE.test(entry)).sort(),
  };
}

/** The title the front matter gives, read as far as it goes (a broken later line doesn't hide it); null when it gives none. */
function titleOf(text: string | null, file: string): string | null {
  if (text === null) {
    return null;
  }
  try {
    const title = parseFrontMatter(text, file).fields.get("title");
    if (typeof title === "string" && title !== "") {
      return title;
    }
  } catch {
    // Read line by line below.
  }
  const head = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const end = head.indexOf("---", 1);
  if (head[0] !== "---") {
    return null;
  }
  const line = head.slice(1, end === -1 ? undefined : end).find((l) => /^title:\s*\S/.test(l));
  const raw = line?.replace(/^title:\s*/, "").trim() ?? "";
  const quoted = /^(["'])(.*)\1$/.exec(raw);
  const title = quoted?.[2] ?? raw;
  return title === "" ? null : title;
}

/** An item the board keeps though its brief can't be read: its id from the folder, its title from the front matter when that gives one, else the folder name. */
function unreadableItem(tree: Tree, dir: string, id: string, error: FormatError): Item {
  const files = tree.list(dir).filter((e) => !e.isDir).map((e) => e.name);
  const folder = dir.slice(dir.lastIndexOf("/") + 1);
  const brief: Brief = { id, title: titleOf(tree.read(`${dir}/brief.md`), `${dir}/brief.md`) ?? folder, status: "Planned", labels: [], dependencies: [], related: [], order: null, delivery: null, autonomy: null, body: "", sections: [] };
  return { brief, source: tree.source, folder: dir, hasReport: files.includes("report.md"), logs: files.filter((entry) => LOG_FILE.test(entry)).sort(), unreadable: { file: error.file, reason: error.message } };
}

export function byRunOrder(a: Strand, b: Strand): number {
  const oa = a.brief.order ?? Number.POSITIVE_INFINITY;
  const ob = b.brief.order ?? Number.POSITIVE_INFINITY;
  if (oa !== ob) {
    return oa < ob ? -1 : 1;
  }
  return compareLetters(a.letter, b.letter);
}

/** `loadItem`, or with the item's stand-in when its brief can't be read (the error is added to `skipped`; another error still throws). */
function kept(tree: Tree, dir: string, id: string, skipped: FormatError[]): Item {
  try {
    return loadItem(tree, dir, id);
  } catch (error) {
    if (!(error instanceof FormatError)) {
      throw error;
    }
    skipped.push(error);
    return unreadableItem(tree, dir, id, error);
  }
}

/** Loads the braid in folder `dir` (like `braids/0002-x`) with its strands. */
export function loadBraid(tree: Tree, dir: string, number: string, skipped?: FormatError[], keep = false): Braid {
  const item = keep && skipped !== undefined ? kept(tree, dir, number, skipped) : loadItem(tree, dir, number);
  const strands: Strand[] = [];
  const seen = new Map<string, string>();
  for (const entry of tree.list(dir)) {
    const match = STRAND_FOLDER.exec(entry.name);
    const path = `${dir}/${entry.name}`;
    if (!match || !entry.isDir) {
      continue;
    }
    const letter = match[1] ?? "";
    const other = seen.get(letter);
    if (other !== undefined) {
      throw new FormatError(path, `strand letter ${letter} is also used by ${other}`);
    }
    seen.set(letter, entry.name);
    if (skipped === undefined) {
      strands.push({ ...loadItem(tree, path, `${number}/${letter}`), letter });
      continue;
    }
    if (keep) {
      strands.push({ ...kept(tree, path, `${number}/${letter}`, skipped), letter });
      continue;
    }
    // Lenient: a strand that can't be read leaves out that strand only.
    try {
      strands.push({ ...loadItem(tree, path, `${number}/${letter}`), letter });
    } catch (error) {
      if (!(error instanceof FormatError)) {
        throw error;
      }
      skipped.push(error);
    }
  }
  strands.sort(byRunOrder);
  return { ...item, number, strands };
}

/**
 * Loads every braid under `braids/` of `tree`, sorted by number. No folder means no braids. With `skipped`, a braid or strand
 * that throws a `FormatError` is left out and its error is added to the list (the smallest unit that fails); other errors still throw.
 * With `keep` too (the board), an item whose brief.md can't be read stays, as a stand-in with `unreadable` set (its strands are read as far
 * as they go); a folder name that isn't `<4 digits>-<slug>` or a number or letter used twice is still left out.
 */
export function loadTree(tree: Tree, skipped?: FormatError[], keep = false, strict = false): Braid[] {
  if (skipped === undefined && !strict) {
    // The commands about one item (0153): the items that can't be read stay as stand-ins and one warning names them; a command that acts
    // on such an item fails through `assertReadable`. `braid check` reads the files itself and stays strict.
    const own: FormatError[] = [];
    const loaded = loadTree(tree, own, true);
    warnUnreadable(own, tree.source);
    return loaded;
  }
  const braids: Braid[] = [];
  const seen = new Map<string, string>();
  for (const entry of tree.list("braids")) {
    const path = `braids/${entry.name}`;
    if (!entry.isDir) {
      continue;
    }
    const match = BRAID_FOLDER.exec(entry.name);
    try {
      if (!match) {
        throw new FormatError(path, "folder name must be <4 digits>-<slug>, like 0002-braids-folder");
      }
      const number = match[1] ?? "";
      const other = seen.get(number);
      if (other !== undefined) {
        throw new FormatError(path, `braid number ${number} is also used by ${other}`);
      }
      seen.set(number, entry.name);
      braids.push(loadBraid(tree, path, number, skipped, keep));
    } catch (error) {
      if (skipped === undefined || !(error instanceof FormatError)) {
        throw error;
      }
      skipped.push(error);
    }
  }
  return braids;
}

const warned = new Set<string>();

/** Forgets which warnings were printed (tests that run several commands in one process). */
export function resetUnreadableWarnings(): void {
  warned.clear();
}

/** One warning line on stderr (once per process and list) for the items a command went on without. */
export function warnUnreadable(errors: readonly FormatError[], from: Source | null = null): void {
  if (errors.length === 0) {
    return;
  }
  const files = [...new Set(errors.map((e) => e.file.replace(/\/brief\.md$/, "")))];
  const line = `warning: ${files.length} item${files.length === 1 ? "" : "s"} can't be read and ${files.length === 1 ? "is" : "are"} left out of this command (read from ${from === null ? "the working tree" : from.branch}: ${files.join(", ")}; first: ${errors[0]?.message ?? ""}); run braid check`;
  if (!warned.has(line)) {
    warned.add(line);
    process.stderr.write(`${line}\n`);
  }
}

/** Throws the item's own error when its brief can't be read: a command that acts on an item never goes on with its stand-in. */
export function assertReadable<T extends Item>(item: T): T {
  if (item.unreadable !== undefined) {
    throw new FormatError(item.unreadable.file, item.unreadable.reason);
  }
  return item;
}

/** Loads every braid under `<root>/braids` in the working tree, sorted by number. */
export function loadBraids(root: string): Braid[] {
  return loadTree(fsTree(root));
}

/** `loadBraids` that stops at the first unreadable item (`braid list` stays strict, 0153). */
export function loadBraidsStrict(root: string): Braid[] {
  return loadTree(fsTree(root), undefined, false, true);
}
