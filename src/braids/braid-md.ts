// What BRAID.md's front matter must hold, said once for `braid init`, `braid check` and the "not ready" lines (0100/B):
// the required keys, and the `<…>` placeholders left where a value isn't filled in. Another `<…>` inside a value is part of a
// command, such as `--filter <name>` (0100/G).
import { readFileSync } from "node:fs";
import type { WorkingFiles } from "./store.js";

/** The front matter keys a project's BRAID.md must have. */
export const REQUIRED_KEYS = ["gate", "main", "ci", "models"] as const;

/** The front matter between the `---` lines (a UTF-8 BOM before them is fine), or null when it is missing or not closed. */
export function frontOf(source: string): string | null {
  return /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source.replace(/^\uFEFF/, ""))?.[1] ?? null;
}

/** The top-level keys of the front matter. */
export function topKeys(front: string): Set<string> {
  return new Set([...front.matchAll(/^([a-z][a-z_]*):/gm)].map((m) => m[1] ?? ""));
}

/** Whether a dotted key is one the project can leave out: its placeholder line can be deleted instead of filled in. */
export function optionalKey(key: string): boolean {
  const top = key.split(".")[0] ?? "";
  return !(REQUIRED_KEYS as readonly string[]).includes(top) || key === "ci.braids-only" || /^models\.worker\.[SML]$/.test(key);
}

/** A line's value without its trailing comment; a `#` inside quotes is not one. */
function uncommented(value: string): string {
  const quoted = /^\s*(["'])(?:(?!\1).)*\1/.exec(value)?.[0];
  return quoted === undefined ? value.replace(/(^|\s)#.*$/, "") : quoted + value.slice(quoted.length).replace(/\s#.*$/, "");
}

/** Each outermost `<…>`: the template's `merge-gate` text holds `<pr>` and `<sha>` of its own. */
function bracketed(text: string): string[] {
  const found: string[] = [];
  const open: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "<") {
      open.push(i);
    } else if (text[i] === ">") {
      const start = open.pop();
      if (start !== undefined && open.length === 0) {
        found.push(text.slice(start, i + 1));
      }
    }
  }
  return found;
}

let written: readonly string[] | undefined;

/** The `<…>` texts the packaged template writes in its front matter; read from the template, so a new one counts too. */
function templateTexts(): readonly string[] {
  written ??= bracketed(frontOf(readFileSync(new URL("../../.agents/skills/braid/assets/braid-md.md", import.meta.url), "utf8")) ?? "");
  return written;
}

const unquoted = (text: string): string => text.trim().replace(/^(["'])(.*)\1$/, "$2").trim();

/**
 * Whether a value, or an item of its `[…]` list, is nothing but one `<…>`; in `models`, what follows the `;` doesn't count.
 * No space just inside, so a shell's `< in >` isn't one.
 */
function onlyPlaceholder(value: string, model: boolean): boolean {
  let text = unquoted(value);
  if (model) {
    text = unquoted(text.split(/;(?![^<>]*>)/)[0] ?? "");
  }
  const items = /^\[(.*)\]$/.exec(text)?.[1]?.split(/,(?![^<>]*>)/) ?? [text];
  return items.map(unquoted).some((item) => /^<(?![\s=<]).+(?<!\s)>$/.test(item) && bracketed(item)[0] === item);
}

/** The dotted keys whose value is still a placeholder, or holds one of the template's, in the file's order. */
export function placeholders(front: string): string[] {
  const path: { indent: number; key: string }[] = [];
  const left = new Set<string>();
  for (const line of front.split(/\r?\n/)) {
    if (/^\s*(#|$)/.test(line)) {
      continue;
    }
    const m = /^([ \t]*)([\w-]+):(?:[ \t]+(.*)|[ \t]*)$/.exec(line);
    let value = line.replace(/^\s*-\s+/, "");
    if (m !== null) {
      const indent = (m[1] ?? "").length;
      while (path.length > 0 && (path[path.length - 1]?.indent ?? 0) >= indent) {
        path.pop();
      }
      path.push({ indent, key: m[2] ?? "" });
      value = m[3] ?? "";
    }
    const key = path.map((p) => p.key).join(".");
    const text = uncommented(value);
    if (onlyPlaceholder(text, key.startsWith("models.")) || templateTexts().some((t) => text.includes(t))) {
      left.add(key);
    }
  }
  return [...left];
}

export interface BraidMdProblem {
  readonly reason: string;
  readonly todo: string;
}

const list = REQUIRED_KEYS.join(", ");

/** What to do about placeholders, by what they are. */
function fillTodo(keys: readonly string[]): string {
  const models = keys.some((k) => k.startsWith("models.")) ? " (braid init fills the models from T3, or braid init --model)" : "";
  const optional = keys.some(optionalKey) ? "; an optional key's line can be deleted instead" : "";
  return `fill each one in, in BRAID.md${models}${optional}`;
}

/**
 * What is wrong with BRAID.md, or nothing. `needed` (the project has `braids/`): a missing file, front matter or required
 * key counts; a placeholder or a file that isn't text counts either way.
 */
export function braidMdProblems(tree: WorkingFiles, needed: boolean): BraidMdProblem[] {
  const text = tree.exists("BRAID.md") ? tree.read("BRAID.md") : null;
  if (text === null) {
    return needed ? [{ reason: "BRAID.md is missing", todo: `run braid init, or add BRAID.md with front matter ${list}` }] : [];
  }
  // Read as UTF-8, a UTF-16 file is full of NULs: its front matter is there but unreadable.
  if (text.includes("\0")) {
    return [{ reason: "BRAID.md is not UTF-8 text", todo: "save BRAID.md as UTF-8" }];
  }
  const front = frontOf(text);
  if (front === null) {
    return needed ? [{ reason: "BRAID.md is unreadable: its front matter (the --- block at the top) is missing or not closed", todo: "fix the front matter of BRAID.md" }] : [];
  }
  const problems: BraidMdProblem[] = [];
  const keys = topKeys(front);
  const missing = needed ? REQUIRED_KEYS.filter((k) => !keys.has(k)) : [];
  if (missing.length > 0) {
    problems.push({ reason: `BRAID.md has no ${missing.join(", ")} in its front matter`, todo: `add ${missing.join(", ")} to BRAID.md` });
  }
  const left = placeholders(front);
  if (left.length > 0) {
    problems.push({ reason: `BRAID.md has placeholders left: ${left.join(", ")}`, todo: fillTodo(left) });
  }
  return problems;
}

/** `braid check`'s error lines for BRAID.md, `BRAID.md: <what>; <what to do>`. */
export function braidMdErrors(tree: WorkingFiles): string[] {
  return braidMdProblems(tree, tree.exists("braids")).map((p) => `BRAID.md: ${p.reason.replace(/^BRAID\.md (is |has )?/, "")}; ${p.todo}`);
}
