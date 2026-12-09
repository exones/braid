// The dependency-free relative-link check behind `braid check --changed <base>` (D0114.1): every relative link of
// the Markdown files under braids/ that changed since a base must name a file or folder that exists. Anchors aren't checked.
import { existsSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { gitSync } from "./gitio.js";
import { fsTree } from "./store.js";

/** Link targets in one Markdown text with their 1-based lines; code spans and fenced code are skipped. */
export function linkTargets(text: string): { readonly line: number; readonly target: string }[] {
  const found: { line: number; target: string }[] = [];
  let fence: string | null = null;
  text.split(/\r?\n/).forEach((raw, index) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1];
    if (fence !== null) {
      if (marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length) {
        fence = null;
      }
      return;
    }
    if (marker !== undefined) {
      fence = marker;
      return;
    }
    const line = raw.replace(/(`+)[^`]*?\1/g, (span) => " ".repeat(span.length));
    for (const m of line.matchAll(/\]\(\s*(<[^>]*>|[^\s)]*)/g)) {
      found.push({ line: index + 1, target: (m[1] ?? "").replace(/^<|>$/g, "") });
    }
    const definition = /^ {0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)/.exec(line);
    if (definition !== null) {
      found.push({ line: index + 1, target: (definition[1] ?? "").replace(/^<|>$/g, "") });
    }
  });
  return found;
}

/** The path a link names, or null when it isn't a relative file link (a URL, `mailto:`, a pure anchor or empty). */
export function relativePath(target: string): string | null {
  if (target === "" || target.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//")) {
    return null;
  }
  const path = target.replace(/[#?].*$/s, "");
  if (path === "") {
    return null;
  }
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Markdown files under braids/ changed between `base` and HEAD (deleted ones left out), or an error line. */
export function changedBraidsMarkdown(root: string, base: string): { files: string[]; error?: string } {
  const out = gitSync(root, ["diff", "--name-only", "--diff-filter=d", `${base}...HEAD`, "--", "braids"]);
  if (out.status !== 0) {
    return { files: [], error: `git diff ${base}...HEAD failed: ${(out.stderr || "no output").trim()}` };
  }
  return { files: out.stdout.split(/\r?\n/).filter((f) => f.endsWith(".md")) };
}

/** One `<file>: line <n>: ...` error per broken relative link in the changed Markdown under braids/. */
export function checkChangedLinks(root: string, base: string): string[] {
  const { files, error } = changedBraidsMarkdown(root, base);
  if (error !== undefined) {
    return [error];
  }
  const tree = fsTree(root);
  const errors: string[] = [];
  for (const file of files) {
    const text = tree.read(file);
    if (text === null) {
      continue;
    }
    for (const { line, target } of linkTargets(text)) {
      const path = relativePath(target);
      if (path === null) {
        continue;
      }
      const full = path.startsWith("/") ? join(root, path) : resolve(root, dirname(file), path);
      if (!existsSync(full)) {
        errors.push(`${file}: line ${line}: link target ${posix.normalize(target)} does not exist`);
      }
    }
  }
  return errors;
}
