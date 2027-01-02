// What came into main since a braid was planned, for its owner at `braid take`: facts only, collected from Git. Whether the brief still holds
// is the owner's to judge, and the text says so; a brief may name no file at all, so the list of pull requests comes first.
import { git } from "./owner-common.js";

/** The most entries named; the rest are counted. */
const MOST = 25;

/** The words of a brief that can be a file or a folder: with a slash, or a name with an extension. */
export const pathsIn = (text: string): string[] => [...new Set((text.match(/[\w.@-]+(?:\/[\w.@-]+)+|[\w@-][\w.@-]*\.[A-Za-z]\w{0,7}\b/g) ?? []).map((w) => w.replace(/\.+$/, "")))];

/** Which of the brief's files changed, and which are gone: an exact path, the end of one, a folder, or a file name only one changed file has. */
export function namedFiles(text: string, diff: readonly { readonly path: string; readonly gone: boolean }[]): { readonly changed: readonly string[]; readonly gone: readonly string[] } {
  const hit = new Map<string, boolean>();
  for (const word of pathsIn(text)) {
    const found = diff.filter((d) => d.path === word || d.path.endsWith(`/${word}`));
    if (found.length > 0 && (word.includes("/") || found.length === 1)) {
      found.forEach((d) => hit.set(d.path, d.gone));
    } else if (word.includes("/") && diff.some((d) => d.path.startsWith(`${word.replace(/\/$/, "")}/`))) {
      hit.set(`${word.replace(/\/$/, "")}/`, false);
    }
  }
  const named = [...hit].sort(([a], [b]) => a.localeCompare(b));
  return { changed: named.filter(([, gone]) => !gone).map(([path]) => path), gone: named.filter(([, gone]) => gone).map(([path]) => path) };
}

/** The work that came in from `base` to `tip`, newest first: pull requests by their title, other commits by their subject. Records of braid alone are left out. */
export function cameIn(root: string, base: string, tip: string): string[] {
  const log = git(root, "-c", "core.quotePath=false", "log", "--first-parent", "--diff-merges=first-parent", "--name-only", "--format=%x1e%s%x1f%b%x1f", `${base}..${tip}`);
  return log.stdout.split("\x1e").flatMap((entry) => {
    const [subject = "", body = "", files = ""] = entry.split("\x1f");
    const work = files.split(/\r?\n/).some((f) => f.trim() !== "" && !/^(?:braids|pm)\//.test(f));
    const pr = /^Merge pull request #(\d+) from (\S+)/.exec(subject);
    return !work ? [] : [pr === null ? subject : `#${pr[1] ?? ""} ${body.trim().split(/\r?\n/)[0] || (pr[2] ?? "")}`];
  });
}

export interface SincePlanned {
  readonly id: string;
  /** The checkout with the braid's branch, and the brief in it. */
  readonly folder: string;
  readonly brief: string;
  readonly text: string;
  /** `origin/main`. */
  readonly main: string;
  /** Code is on the branch already: what came in since it last had main. */
  readonly built: boolean;
  readonly programme: boolean;
  readonly now: Date;
}

/** What the owner is told; null when nothing but braid's own records came in. */
export function sincePlanned(s: SincePlanned): string | null {
  const planned = git(s.folder, "log", "--diff-filter=A", "--format=%H %ct", "HEAD", "--", s.brief).stdout.trim().split("\n").at(-1) ?? "";
  const [commit = "", at = ""] = planned.split(" ");
  if (commit === "") {
    return null;
  }
  const base = git(s.folder, "merge-base", s.built ? "HEAD" : commit, s.main).stdout.trim();
  const work = base === "" ? [] : cameIn(s.folder, base, s.main);
  if (work.length === 0) {
    return null;
  }
  const diff = git(s.folder, "-c", "core.quotePath=false", "diff", "--name-status", "--no-renames", base, s.main).stdout.split(/\r?\n/).flatMap((l) => {
    const [kind = "", path] = l.split("\t");
    return path === undefined ? [] : [{ path, gone: kind === "D" }];
  });
  const { changed, gone } = namedFiles(s.text, diff);
  const days = Math.max(0, Math.floor((s.now.getTime() / 1000 - Number(at)) / 86_400));
  const name = s.main.replace(/^origin\//, "");
  const files = [changed.length === 0 ? "" : `changed: ${changed.join(", ")}.`, gone.length === 0 ? "" : `gone: ${gone.join(", ")}.`].filter((x) => x !== "").join(" ");
  return [
    `\nPlanned ${days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`}. ${s.built ? `Came into ${name} since this branch last had it` : `Came into ${name} since then`}:`,
    ...work.slice(0, MOST).map((w) => `  ${w}`),
    ...(work.length > MOST ? [`  and ${work.length - MOST} more: git log --first-parent ${base.slice(0, 9)}..${s.main}`] : []),
    ...(files === "" ? [] : [`Of the files the brief names, ${files}`]),
    `This is only where to start looking: you judge whether the brief still holds. Look at what of it touches this braid, and check what the brief builds on and assumes, not only the files it names.${s.built ? ` Merge ${name} first.` : ""}`,
    "- steps that no longer fit: change them",
    "- there already in part: take that out, with what shows it",
    `- the goal or a decision no longer fits, or all of it is there: ask the ${s.programme ? `PM (braid ask ${s.id} "<what>" --to pm --context-file <context_file>)` : "user"}, end your turn`,
    `Then one line on what you found: braid log ${s.id} "<text>"`,
  ].join("\n");
}
