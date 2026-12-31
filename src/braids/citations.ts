// Which run artifacts the project's texts cite (0088/H): read from this checkout's `braids/` (and `pm/`) and from the tip of every branch the
// repository knows, local and remote-tracking, so an open braid's branch, `origin/<main>` ahead of this checkout, a `pm/<slug>` plan and the record
// branches count, hand-offs and checkpoints included (0088/T). The answer decides what is deleted for good, so anything that can't be read makes
// the whole answer a `why`, never a shorter list.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { INBOX_SPEC } from "../inbox/branch.js";
import { reasonLine } from "./gitbranch.js";
import { catBatchSyncChecked, gitSync } from "./gitio.js";
import { HANDOFFS_FOLDER, REQUESTS } from "./requests.js";

/** The folders of texts: the braids, the programmes' plans, and those of `braid-records` and `braid-inbox`, as the records define them. */
const FOLDERS = ["braids", "pm", ...REQUESTS.folders, ...INBOX_SPEC.folders];
/** A braid's own texts: its folder, and its hand-offs and checkpoints on `braid-records`. */
const OWN = new RegExp(`^(?:braids|${HANDOFFS_FOLDER})/(\\d{4})(?!\\d)`);
/** Blobs per `git cat-file` (3,257 blobs, 62 MB, in this repository on 2026-12-22), so a large project stays under its output limit. */
const CHUNK = 2000;

export interface Citations {
  /** The paths under `artifacts/<repo>/` that are cited, with forward slashes; a cited folder keeps all it holds. */
  readonly paths: readonly string[];
  /** By braid number: the words of the braid's own texts (`OWN`), on any branch, one before a separator with `/` too; a file they name without its path is cited too. */
  readonly words: ReadonlyMap<string, ReadonlySet<string>>;
  /** By braid number: what the braid's own texts name in a fixed folder (`CitedPath.fixed`), that folder's name first; the folder alone isn't in it. */
  readonly inFixed?: ReadonlyMap<string, ReadonlySet<string>>;
}

const fold = (s: string): string => (process.platform === "win32" ? s.toLowerCase() : s);

/** The files under `root/<folder>` as repository paths. Throws when a folder can't be read. */
function textFiles(root: string, folder: string): string[] {
  const out: string[] = [];
  const stack = [join(root, folder)];
  while (stack.length > 0) {
    for (const e of readdirSync(stack.pop() as string, { withFileTypes: true })) {
      const p = join(e.parentPath, e.name);
      if (!e.isDirectory()) {
        out.push(relative(root, p).split(sep).join("/"));
      } else if (e.name !== "temp" && e.name !== "node_modules") {
        stack.push(p);
      }
    }
  }
  return out;
}

/** How a text gives the path of a file: `at` captures it from where `isCited` takes it (separators made even, `g`), `may` tells cheaply whether a text may hold one. */
export interface CitedPath {
  readonly at: RegExp;
  readonly may: RegExp;
  /** The folders every entry has: a text that names one alone cites nothing, one that names something in it does. */
  readonly fixed?: readonly string[];
}

/**
 * The citations of `~/.braid/artifacts/<repo>/`, or of the files `where` finds the paths of, with the own words of the braids in `numbers`; or why they
 * can't all be read.
 */
export function citations(root: string, repo: string, numbers: ReadonlySet<string>, where?: CitedPath): Citations | { readonly why: string } {
  const esc = repo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // A path cut at a space, a wildcard or an escape (`my%20shot.png`) keeps every file it may mean (`isCited`). One with a pattern or odd text in it
  // (`shots/…`, `shots/(12 files)`, `run/[1-3].log`, `gate-?.log`) is taken cut at its first `…`, `...`, `[`, `(` or `?` too: a shorter form only keeps more.
  const pattern = where?.at ?? new RegExp(`artifacts/${esc}/([^\\s)\\]\`'"<>*|{$%]+)`, process.platform === "win32" ? "gi" : "g");
  // Most texts cite nothing: only one that may is copied with its separators made even.
  const may = where?.may ?? new RegExp(`artifacts[\\\\/]+${esc}[\\\\/]`, "i");
  const paths = new Set<string>();
  const words = new Map<string, Set<string>>();
  const inFixed = new Map<string, Set<string>>();
  const fixed = where?.fixed === undefined ? null : new RegExp(`(?<![\\p{L}\\p{N}_.-])(${where.fixed.join("|")})/([^\\s)\\]\`'"<>*|{$%]*)([<*|{$%]?)`, "giu");
  const take = (path: string, text: string): void => {
    // `\\` too: a JSON file doubles a Windows path's separators.
    for (const m of may.test(text) ? text.replace(/[\\/]+/g, "/").matchAll(pattern) : []) {
      const whole = m[1] ?? "";
      for (const form of [whole, whole.split(/\.\.\.|[…[(?]/, 1)[0] ?? ""]) {
        const cited = form.replace(/[.,;:!?]+$/, "").replace(/\/+$/, "");
        if (cited !== "") {
          paths.add(fold(cited));
        }
      }
    }
    const number = OWN.exec(path)?.[1];
    if (number !== undefined && numbers.has(number)) {
      const own = words.get(number) ?? new Set<string>();
      words.set(number, own);
      for (const [, folder = "", rest = "", after = ""] of fixed === null ? [] : text.replace(/[\\/]+/g, "/").matchAll(fixed)) {
        // As for a path: cut at a pattern too. `scratchpad/*.png` and `scratchpad/…` may mean any file in it; `scratchpad/`, with or without a full stop, none.
        const cut = rest.split(/\.\.\.|[…[(?]/, 1)[0] ?? "";
        const named = [rest, cut].map((form) => form.replace(/[.,;:!?]+$/, ""));
        if (named[0] !== "" || cut !== rest || after !== "") {
          const its = inFixed.get(number) ?? new Set<string>();
          inFixed.set(number, its);
          named.forEach((form) => (form !== "" || cut !== rest || after !== "") && its.add(fold(`${folder}/${form}`)));
        }
      }
      for (const [word] of text.matchAll(/[\p{L}\p{N}_.-]+[\\/]?/gu)) {
        const w = fold(word).replace("\\", "/");
        if (!own.has(w)) {
          const bare = w.replace("/", "");
          own.add(w).add(bare).add(bare.replace(/^[._-]+|[._-]+$/g, "")).add(w.replace(/^[._-]+/, ""));
        }
      }
    }
  };
  for (const folder of ["braids", "pm"].filter((f) => existsSync(join(root, f)))) {
    let at = folder;
    try {
      for (at of textFiles(root, folder)) {
        take(at, readFileSync(join(root, at), "utf8"));
      }
    } catch (error) {
      return { why: `${at} can't be read (${error instanceof Error ? error.message : String(error)})` };
    }
  }
  // `--no-walk`: the tips only, each text once however many branches hold it (`git grep` over the refs reads it once per branch).
  const list = gitSync(root, ["rev-list", "--objects", "--no-walk", "--filter=object:type=blob", "--filter-provided-objects", "HEAD", "--branches", "--remotes", "--", ...FOLDERS]);
  if (list.status !== 0) {
    return { why: `the branches' texts can't be listed (${reasonLine(list.stderr || String(list.error ?? ""))})` };
  }
  const blobs = list.stdout.split("\n").filter((l) => l !== "").map((l) => ({ id: l.split(" ", 1)[0] ?? "", path: l.slice(l.indexOf(" ") + 1) }));
  for (let i = 0; i < blobs.length; i += CHUNK) {
    const part = blobs.slice(i, i + CHUNK);
    const texts = catBatchSyncChecked(root, part.map((b) => b.id));
    if (texts === null) {
      return { why: "the branches' texts can't be read (git cat-file failed)" };
    }
    for (const [n, b] of part.entries()) {
      const text = texts[n];
      if (text == null) {
        return { why: `${b.path} can't be read on a branch (git cat-file)` };
      }
      take(b.path, text);
    }
  }
  return { paths: [...paths], words, ...(fixed === null ? {} : { inFixed }) };
}

/**
 * Whether the file `rel` (its path under `artifacts/<repo>/`, forward slashes) of braid `number` is cited. By path, either way round: it starts with
 * the citation (a cited folder, a path cut short), or the citation starts with it, whatever follows (`gate.log:12`, `a.png#top`, `c.png_`), or with
 * one of its folders followed by anything but `/`, a letter or a digit (`shots:3`). Or the braid's own texts name the file (`see gate-3.log`), or a
 * folder inside the entry (`in shots/`; never the entry itself, which every braid names). A name with a space or another character no word has
 * counts when its first word is there (for a folder, its last). Of an entry's own `fixed` folders only what is named in them counts, not their names.
 */
export function isCited(rel: string, number: string, c: Citations, fixed: readonly string[] = []): boolean {
  const r = fold(rel);
  const folders = r.split("/").slice(0, -1);
  const above = folders.map((_, i) => folders.slice(0, i + 1).join("/"));
  if (c.paths.some((p) => r.startsWith(p) || p.startsWith(r) || above.some((f) => p.startsWith(f) && /^[^/\p{L}\p{N}]/u.test(p.slice(f.length))))) {
    return true;
  }
  const own = c.words.get(number);
  if (own === undefined) {
    return false;
  }
  const inside = r.slice(r.indexOf("/") + 1);
  if ([...(c.inFixed?.get(number) ?? [])].some((p) => inside.startsWith(p) || p.startsWith(inside))) {
    return true;
  }
  const name = r.slice(r.lastIndexOf("/") + 1);
  return own.has(name) || (/[^\p{L}\p{N}_.-]/u.test(name) && own.has(/[\p{L}\p{N}_.-]+/u.exec(name)?.[0] ?? name))
    || folders.slice(folders[1] !== undefined && fixed.includes(folders[1]) ? 2 : 1).some((f) => own.has(`${/[\p{L}\p{N}_.-]+$/u.exec(f)?.[0] ?? f}/`));
}
