// The two values every refresh asks Git for: a root's main checkout and its repository name. Each is read once per
// root and kept for the process's life; neither changes under a running board.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { gitAsync, gitSync } from "./gitio.js";

const mains = new Map<string, string>();
const titles = new Map<string, string>();

/**
 * A repository's git directory and its common one (the same, but in a linked worktree) from the files Git keeps, with
 * no `git` process (0152/I); null when the layout isn't the usual one (a bare repository, a reftable, a `.git` file
 * that doesn't say), and the caller asks `git`.
 */
export function gitDirsByFiles(root: string): { readonly gitDir: string; readonly common: string } | null {
  if (process.env["GIT_DIR"] !== undefined || process.env["GIT_COMMON_DIR"] !== undefined) {
    return null; // Git is told where its files are: ask it
  }
  try {
    const dot = join(root, ".git");
    if (statSync(dot).isDirectory()) {
      return { gitDir: dot, common: dot };
    }
    const named = /^gitdir:\s*(.+)$/m.exec(readFileSync(dot, "utf8"))?.[1]?.trim();
    if (named === undefined) {
      return null;
    }
    const gitDir = resolve(root, named);
    return { gitDir, common: resolve(gitDir, readFileSync(join(gitDir, "commondir"), "utf8").trim()) };
  } catch {
    return null;
  }
}

const SHA = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

/**
 * The commit `HEAD` or a ref (`refs/heads/x`, `origin/main` for `refs/remotes/origin/main`) names, read from the loose
 * ref file or `packed-refs` instead of `git rev-parse` (0152/I); null when it can't say (the ref isn't there, is
 * symbolic, or the repository keeps refs another way), and the caller asks `git`. Not the same as "no such ref".
 */
export function commitByFiles(root: string, ref: string): string | null {
  const dirs = gitDirsByFiles(root);
  if (dirs === null) {
    return null;
  }
  try {
    if (ref === "HEAD") {
      const head = readFileSync(join(dirs.gitDir, "HEAD"), "utf8").trim();
      const named = /^ref:\s*(refs\/.+)$/.exec(head)?.[1];
      return named === undefined ? (SHA.test(head) ? head : null) : commitByFiles(root, named);
    }
    const full = ref.startsWith("refs/") ? ref : `refs/remotes/${ref}`;
    if (!/^refs\/[\w./-]+$/.test(full) || full.includes("..")) {
      return null;
    }
    const loose = join(dirs.common, full);
    if (existsSync(loose)) {
      const text = readFileSync(loose, "utf8").trim();
      return SHA.test(text) ? text : null;
    }
    const packed = join(dirs.common, "packed-refs");
    if (!existsSync(packed)) {
      return null;
    }
    for (const line of readFileSync(packed, "utf8").split("\n")) {
      if (line.endsWith(` ${full}`) && SHA.test(line.slice(0, line.length - full.length - 1))) {
        return line.slice(0, line.length - full.length - 1);
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Whether the files Git keeps say that `ref` (`refs/heads/x`, `refs/remotes/origin/x`) does not exist: no loose file and no line in
 * `packed-refs`, in the usual layout (a reftable, a bare repository or `GIT_DIR` is not "absent", it is unknown: false, and the caller asks `git`).
 */
export function refAbsentByFiles(root: string, ref: string): boolean {
  const dirs = gitDirsByFiles(root);
  if (dirs === null || !ref.startsWith("refs/") || !/^refs\/[\w./-]+$/.test(ref) || ref.includes("..")) {
    return false;
  }
  try {
    if (existsSync(join(dirs.common, "reftable")) || existsSync(join(dirs.common, ref))) {
      return false;
    }
    const packed = join(dirs.common, "packed-refs");
    return !existsSync(packed) || !readFileSync(packed, "utf8").split("\n").some((line) => line.endsWith(` ${ref}`));
  } catch {
    return false;
  }
}

/**
 * The names of the refs under `prefix` (`refs/heads/plan/`) from the files Git keeps, sorted as `git for-each-ref` sorts them (by name); null when the layout
 * isn't the usual one (as `refAbsentByFiles`), and the caller asks `git`.
 */
export function refNamesByFiles(root: string, prefix: string): string[] | null {
  const dirs = gitDirsByFiles(root);
  if (dirs === null || !/^refs\/[\w./-]+\/$/.test(prefix) || prefix.includes("..") || existsSync(join(dirs.common, "reftable"))) {
    return null;
  }
  try {
    const names = new Set<string>();
    const walk = (dir: string, name: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) {
          walk(join(dir, e.name), `${name}${e.name}/`);
        } else if (!e.name.endsWith(".lock")) {
          names.add(`${name}${e.name}`);
        }
      }
    };
    const folder = join(dirs.common, prefix);
    if (existsSync(folder)) {
      walk(folder, prefix);
    }
    const packed = join(dirs.common, "packed-refs");
    if (existsSync(packed)) {
      for (const line of readFileSync(packed, "utf8").split("\n")) {
        const ref = /^[0-9a-f]{40,64} (\S+)$/.exec(line)?.[1];
        if (ref !== undefined && ref.startsWith(prefix)) {
          names.add(ref);
        }
      }
    }
    return [...names].sort();
  } catch {
    return null;
  }
}

/** The URL of `origin` from the repository's config file; null when it isn't a plain one (included files, rewrites), and the caller asks `git`. */
export function originUrlByFiles(root: string): string | null {
  const dirs = gitDirsByFiles(root);
  if (dirs === null) {
    return null;
  }
  try {
    const text = readFileSync(join(dirs.common, "config"), "utf8");
    // Only a config whose origin has exactly one plain `url` line is read here; includes, rewrites, a per-worktree config
    // and anything Git would strip or pick among (a comment, several urls) are Git's to answer.
    if (/^\s*\[(include|url )/im.test(text) || /^\s*worktreeconfig\s*=/im.test(text)) {
      return null;
    }
    let inOrigin = false;
    let url: string | null = null;
    let urls = 0;
    for (const line of text.split("\n")) {
      const section = /^\s*\[(.*)\]\s*$/.exec(line);
      if (section !== null) {
        inOrigin = section[1] === 'remote "origin"';
        continue;
      }
      const value = inOrigin ? /^\s*url\s*=\s*(.*?)\s*$/i.exec(line)?.[1] : undefined;
      if (value !== undefined) {
        if (value.includes('"') || value.includes("#") || value.includes(";") || (value.includes("\\") && !/^[A-Za-z]:\\/.test(value))) {
          return null;
        }
        url = value;
        urls += 1;
      }
    }
    return urls === 1 ? url : null;
  } catch {
    return null;
  }
}

/** Forgets the cached values, for tests that change a repository under a running process. */
export function resetRepoCache(): void {
  mains.clear();
  titles.clear();
}

const key = (root: string): string => resolve(root);

function fromCommonDir(root: string, out: string): string {
  const dir = resolve(root, out.trim());
  return basename(dir) === ".git" ? dirname(dir) : dir;
}

/** The main checkout's folder, also from inside a worktree; null when `root` is not a repository (not cached). */
export function mainCheckoutOf(root: string): string | null {
  const k = key(root);
  const known = mains.get(k);
  if (known !== undefined) {
    return known;
  }
  const dirs = gitDirsByFiles(root);
  if (dirs !== null) {
    const main = fromCommonDir(root, dirs.common);
    mains.set(k, main);
    return main;
  }
  const r = gitSync(root, ["rev-parse", "--git-common-dir"]);
  if (r.status !== 0) {
    return null;
  }
  const main = fromCommonDir(root, r.stdout);
  mains.set(k, main);
  return main;
}

/** `mainCheckoutOf` without blocking. */
export async function mainCheckoutOfAsync(root: string): Promise<string | null> {
  const k = key(root);
  const known = mains.get(k);
  if (known !== undefined) {
    return known;
  }
  const dirs = gitDirsByFiles(root);
  if (dirs !== null) {
    const main = fromCommonDir(root, dirs.common);
    mains.set(k, main);
    return main;
  }
  const r = await gitAsync(root, ["rev-parse", "--git-common-dir"]);
  if (r.status !== 0) {
    return null;
  }
  const main = fromCommonDir(root, r.stdout);
  mains.set(k, main);
  return main;
}

/** The main checkout's folder, also from inside a worktree; throws when `root` is not a repository. */
export function mainCheckout(root: string): string {
  const main = mainCheckoutOf(root);
  if (main === null) {
    const r = gitSync(root, ["rev-parse", "--git-common-dir"]);
    throw new Error(`can't read the repository: ${(r.stderr || "").trim()}`);
  }
  return main;
}

/** `mainCheckout` without blocking. */
export async function mainCheckoutAsync(root: string): Promise<string> {
  const main = await mainCheckoutOfAsync(root);
  if (main === null) {
    const r = await gitAsync(root, ["rev-parse", "--git-common-dir"]);
    throw new Error(`can't read the repository: ${r.stderr.trim()}`);
  }
  return main;
}

/** The repository's folder name: the main checkout's folder; null when `root` is not a repository. */
export function repoNameOf(root: string): string | null {
  const main = mainCheckoutOf(root);
  return main === null ? null : basename(main).replace(/\.git$/, "");
}

/** The repository name at the end of a remote URL or a local path; `\` separates too, so a Windows path `C:\Users\…\remote.git` gives `remote`, never the path. */
export const nameOfUrl = (url: string): string | undefined => /[/:\\]([^/:\\]+?)(?:\.git)?[/\\]?$/.exec(url)?.[1];

/** The GitHub repository's name from `origin`'s URL; the checkout's folder name when there is no `origin`. */
export function originRepoName(root: string): string {
  const k = key(root);
  const known = titles.get(k);
  if (known !== undefined) {
    return known;
  }
  const byFiles = originUrlByFiles(root);
  const r = byFiles === null ? gitSync(root, ["remote", "get-url", "origin"]) : { status: 0, stdout: byFiles };
  const name = nameOfUrl(r.status === 0 ? r.stdout.trim() : "") ?? repoNameOf(root) ?? basename(root);
  titles.set(k, name);
  return name;
}

/** `originRepoName` without blocking. */
export async function originRepoNameAsync(root: string): Promise<string> {
  const k = key(root);
  const known = titles.get(k);
  if (known !== undefined) {
    return known;
  }
  const r = await gitAsync(root, ["remote", "get-url", "origin"]);
  const main = await mainCheckoutOfAsync(root);
  const name = nameOfUrl(r.status === 0 ? r.stdout.trim() : "") ?? (main === null ? null : basename(main).replace(/\.git$/, "")) ?? basename(root);
  titles.set(k, name);
  return name;
}
