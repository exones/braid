// `braid init` (0100/A): makes the Git repository it runs in a braid project. It writes BRAID.md from the packaged template with what it can
// find (values it doesn't know stay placeholders and are listed), braids/, the .gitignore lines and a short `## braid` section in the agents'
// files. It commits nothing; run again, it changes no value that is filled in and adds nothing twice.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { REQUIRED_KEYS } from "../braids/readiness.js";
import { packageRoot } from "./skills.js";
import { UsageError } from "./usage-error.js";

const USAGE = 'usage: braid init [--yes] [--gate <command>] [--model "<provider / model / options>"]';
const DOCS = "https://github.com/exones/braid/blob/main/docs/getting-started.md";

export const SECTION = [
  "## braid",
  "",
  "Goals and stories are braids in `braids/`, kept with the `braid` CLI; braid's project facts are in [BRAID.md](BRAID.md). Plan and run them with the `braid` skill.",
  "",
  "After a context compaction, if you are working under a braid skill, reread that skill's SKILL.md and every reference file it names before your next action.",
].join("\n");

const GITIGNORE_LINES = ["braids/**/temp/", ".braid/"];

export interface InitDeps {
  /** GitHub's default branch of the repository at `root`, or null when `gh` can't say. */
  readonly ghDefaultBranch: (root: string) => string | null;
  readonly say: (text: string) => void;
  /** The answer to a question, or null when there is no terminal to ask in. */
  readonly ask: ((question: string) => Promise<string>) | null;
}

function git(root: string, ...args: string[]): string | null {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true });
  return r.status === 0 ? r.stdout.trim() : null;
}

function ghDefaultBranch(root: string): string | null {
  if (!git(root, "remote")) {
    return null;
  }
  const r = spawnSync("gh", ["repo", "view", "--json", "defaultBranchRef", "--jq", ".defaultBranchRef.name"], { cwd: root, encoding: "utf8", timeout: 20_000, windowsHide: true, env: { ...process.env, GH_PROMPT_DISABLED: "1" } });
  return r.status === 0 && r.stdout.trim() !== "" ? r.stdout.trim() : null;
}

const defaultDeps = (): InitDeps => ({
  ghDefaultBranch,
  say: (text) => void process.stdout.write(text),
  ask: process.stdin.isTTY
    ? async (question) => {
        const lines = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await lines.question(question);
        } finally {
          lines.close();
        }
      }
    : null,
});

interface Text {
  readonly text: string;
  /** Whether writing `text` back as UTF-8 keeps the file's bytes. When not, the file is only read, to see what it holds. */
  readonly utf8: boolean;
}

/** A file's text, a UTF-8 BOM kept in it; null when there is no file. */
function read(path: string): Text | null {
  if (!existsSync(path)) {
    return null;
  }
  const bytes = readFileSync(path);
  // UTF-16 without a BOM is valid UTF-8 byte for byte; its NULs give it away.
  if (!bytes.includes(0)) {
    try {
      return { text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes), utf8: true };
    } catch {
      // not UTF-8
    }
  }
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : null;
  return { text: utf16 === null ? bytes.toString("latin1") : new TextDecoder(utf16).decode(bytes), utf8: false };
}

function mainBranch(root: string, deps: InitDeps): string | null {
  const origin = git(root, "symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD");
  // symbolic-ref also answers in a repository with no commit yet; it fails on a detached HEAD.
  return deps.ghDefaultBranch(root) ?? (origin?.replace(/^origin\//, "") || null) ?? (git(root, "symbolic-ref", "--quiet", "--short", "HEAD") || null);
}

function gateCommand(root: string): string | null {
  let scripts: Record<string, unknown>;
  try {
    scripts = (JSON.parse(readFileSync(join(root, "package.json"), "utf8").replace(/^\uFEFF/, "")) as { scripts?: Record<string, unknown> }).scripts ?? {};
  } catch {
    return null;
  }
  if (typeof scripts["verify"] === "string") {
    return "npm run verify";
  }
  const test = scripts["test"];
  return typeof test === "string" && test.trim() !== "" && !test.includes("no test specified") ? "npm test" : null;
}

function hasWorkflows(root: string): boolean {
  try {
    return readdirSync(join(root, ".github", "workflows")).some((f) => /\.ya?ml$/.test(f));
  } catch {
    return false;
  }
}

/** A value as BRAID.md's front matter holds it: quoted only when YAML would read it otherwise (readers drop the outer quotes, nothing else). */
function scalar(value: string): string {
  return /(: |:$| #)|^[\s"'[\]{}>|*&!%@`,?#-]/.test(value) ? (value.includes('"') ? `'${value}'` : `"${value}"`) : value;
}

interface Known {
  readonly main: string | null;
  readonly gate: string | null;
  readonly model: string | null;
}

/** Fills the template's placeholders that init knows a value for, in front matter lines; every other line stays. */
function fill(front: string, known: Known): string {
  let text = front;
  if (known.gate !== null) {
    const gate = scalar(known.gate);
    text = text.replace(/^([ \t]+worker:[ \t]+)<command [^\r\n]*>(?=\r?$)/m, (_, key: string) => `${key}${gate}`);
  }
  if (known.main !== null) {
    const main = scalar(known.main);
    text = text.replace(/^(main:[ \t]+)<[^\r\n]*>(?=\r?$)/m, (_, key: string) => `${key}${main}`);
  }
  if (known.model !== null) {
    const model = known.model;
    text = text.replace(/^([ \t]+[\w-]+:[ \t]+)<provider \/ model \/ options[^>\r\n]*>(; skill [\w-]+)?[^\r\n]*?(?=\r?$)/gm, (_, key: string, skill: string | undefined) => `${key}${scalar(`${model}${skill ?? ""}`)}`);
  }
  return text;
}

const FRONT = /^(\uFEFF?---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/;

/** A new BRAID.md: the packaged template without the optional keys init knows nothing about. */
export function newBraidMd(template: string, known: Known, workflows: boolean): string {
  const text = template.replace(/\r\n/g, "\n");
  const found = FRONT.exec(text);
  if (found === null) {
    throw new Error("the packaged BRAID.md template has no front matter");
  }
  const kept: string[] = [];
  let section = "";
  for (const line of (found[2] ?? "").split("\n")) {
    const top = /^([A-Za-z][\w-]*):/.exec(line)?.[1];
    if (top !== undefined) {
      section = top;
    }
    const optional = !(REQUIRED_KEYS as readonly string[]).includes(section) || (section === "ci" && /^\s+braids-only:/.test(line)) || (section === "models" && /^\s+L:/.test(line));
    if (!optional) {
      kept.push(line);
    }
  }
  let front = `${kept.join("\n")}\nevidence-from: 0001`;
  front = front.replace(/^([ \t]+braid:[ \t]+)<command [^\n]*>$/m, "$1none").replace(/^([ \t]+checks:[ \t]+).*$/m, `$1${workflows ? "all" : "none"}`);
  // The template names `main`; a branch init can't tell is a placeholder like any other value it doesn't know.
  front = front.replace(/^main:.*$/m, "main: <the branch pull requests go into>");
  front = fill(front, known);
  const items = text.split("\n").find((line) => line.startsWith("- Items are braids")) ?? "- Items are braids in `braids/`, kept with the `braid` CLI.";
  return `---\n${front}\n---\n\n# braid for braid agents\n\n${items}\n- What each key above means: ${DOCS}#braidmd\n`;
}

/** The front matter values that are still placeholders, as dotted keys. */
export function placeholders(front: string): string[] {
  const path: { indent: number; key: string }[] = [];
  const left: string[] = [];
  for (const line of front.split(/\r?\n/)) {
    const m = /^([ \t]*)([\w-]+):(.*)$/.exec(line);
    if (m === null) {
      continue;
    }
    const indent = (m[1] ?? "").length;
    while (path.length > 0 && (path[path.length - 1]?.indent ?? 0) >= indent) {
      path.pop();
    }
    path.push({ indent, key: m[2] ?? "" });
    if (/^\s*\[?\s*["']?</.test(m[3] ?? "")) {
      left.push(path.map((p) => p.key).join("."));
    }
  }
  return left;
}

/** What BRAID.md still lacks: a required key that isn't there, or a value that is a placeholder. */
function missing(braidMd: string): string[] {
  const front = FRONT.exec(braidMd)?.[2];
  if (front === undefined) {
    return ["the front matter (the --- block at the top)"];
  }
  return [...REQUIRED_KEYS.filter((k) => !new RegExp(`^${k}:`, "m").test(front)), ...placeholders(front)];
}

/** `text` with `block` added after a blank line, in the file's own line endings. */
function appended(text: string, block: string): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const gap = text === "" ? "" : text.endsWith(`${eol}${eol}`) ? "" : text.endsWith(eol) ? eol : `${eol}${eol}`;
  return `${text}${gap}${block.split("\n").join(eol)}${eol}`;
}

interface Write {
  readonly file: string;
  /** What the user is shown: the action, then the text it writes. */
  readonly shown: string;
  readonly content: string;
}

/** What a file that isn't UTF-8 still needs: init leaves it as it is and the user adds the text. */
interface ByHand {
  readonly file: string;
  readonly text: string;
}

interface Planned {
  readonly writes: Write[];
  readonly byHand: ByHand[];
}

function samePath(a: string, b: string): boolean {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return false;
  }
}

/** The `## braid` section for AGENTS.md, and for a CLAUDE.md that doesn't import it. */
function agentWrites(root: string): Planned {
  const agentsPath = join(root, "AGENTS.md");
  const claudePath = join(root, "CLAUDE.md");
  const agents = read(agentsPath);
  const claude = read(claudePath);
  const has = (text: string): boolean => /^\uFEFF?## braid[ \t]*\r?$/m.test(text);
  const planned: Planned = { writes: [], byHand: [] };
  const add = (file: string, found: Text): void => {
    if (found.utf8) {
      planned.writes.push({ file, shown: `add to ${file}:\n${SECTION}`, content: appended(found.text, SECTION) });
    } else {
      planned.byHand.push({ file, text: SECTION });
    }
  };
  if (agents === null) {
    planned.writes.push({ file: "AGENTS.md", shown: `write AGENTS.md:\n${SECTION}`, content: `${SECTION}\n` });
  } else if (!has(agents.text)) {
    add("AGENTS.md", agents);
  }
  if (claude === null) {
    if (agents === null) {
      planned.writes.push({ file: "CLAUDE.md", shown: "write CLAUDE.md:\n@AGENTS.md", content: "@AGENTS.md\n" });
    }
  } else if (!/(^|\s)@(\.\/)?AGENTS\.md\b/.test(claude.text) && !has(claude.text) && !samePath(agentsPath, claudePath)) {
    add("CLAUDE.md", claude);
  }
  return planned;
}

function gitignoreWrite(root: string): Planned {
  const found = read(join(root, ".gitignore"));
  const text = found?.text ?? "";
  const bare = (line: string): string => line.trim().replace(/^\//, "").replace(/\/$/, "");
  const present = new Set(text.split("\n").map(bare));
  const add = GITIGNORE_LINES.filter((line) => !present.has(bare(line)));
  if (add.length === 0) {
    return { writes: [], byHand: [] };
  }
  if (found !== null && !found.utf8) {
    return { writes: [], byHand: [{ file: ".gitignore", text: add.join("\n") }] };
  }
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const before = text === "" || text === "\uFEFF" || text.endsWith("\n") ? text : `${text}${eol}`;
  return { writes: [{ file: ".gitignore", shown: `add to .gitignore:\n${add.join("\n")}`, content: `${before}${add.join(eol)}${eol}` }], byHand: [] };
}
export async function initCommand(args: readonly string[], cwd: string, deps: InitDeps = defaultDeps()): Promise<number> {
  let yes = false;
  let gate: string | null = null;
  let model: string | null = null;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = args[i + 1]?.trim();
    if (arg === "--yes") {
      yes = true;
    } else if ((arg === "--gate" || arg === "--model") && value && !/^(--|<)|[\r\n]/.test(value)) {
      if (arg === "--gate") {
        gate = value;
      } else {
        model = value;
      }
      i++;
    } else {
      throw new UsageError(USAGE);
    }
  }

  const root = git(cwd, "rev-parse", "--show-toplevel");
  if (root === null || root === "") {
    throw new UsageError("braid init needs a Git repository: run git init here first");
  }

  const known: Known = { main: mainBranch(root, deps), gate: gate ?? gateCommand(root), model };
  const writes: Write[] = [];
  const byHand: ByHand[] = [];
  const found = read(join(root, "BRAID.md"));
  const existing = found?.text ?? null;
  let braidMd: string;
  if (existing === null) {
    const template = readFileSync(join(packageRoot(), ".agents", "skills", "braid", "assets", "braid-md.md"), "utf8");
    braidMd = newBraidMd(template, known, hasWorkflows(root));
    writes.push({ file: "BRAID.md", shown: `write BRAID.md:\n${braidMd.trimEnd()}`, content: braidMd });
  } else {
    const front = FRONT.exec(existing);
    braidMd = front === null ? existing : `${front[1] ?? ""}${fill(front[2] ?? "", known)}${existing.slice((front[1] ?? "").length + (front[2] ?? "").length)}`;
    const old = existing.split(/\r?\n/);
    const changed = braidMd.split(/\r?\n/).filter((line, i) => line !== old[i]).join("\n");
    if (found?.utf8 === false) {
      byHand.push({ file: "BRAID.md", text: changed === "" ? "(save it as UTF-8: braid reads it as UTF-8)" : `(save it as UTF-8, then set)\n${changed}` });
    } else if (braidMd !== existing) {
      writes.push({ file: "BRAID.md", shown: `fill in BRAID.md:\n${changed}`, content: braidMd });
    }
  }
  const braids = join(root, "braids");
  const hasBraids = existsSync(braids);
  if (hasBraids && !statSync(braids).isDirectory()) {
    throw new UsageError("braids is a file here; braid keeps its items in a braids/ folder");
  }
  // An empty braids/ would hide that the backlog is still to be imported.
  const backlog = !hasBraids && existsSync(join(root, "backlog"));
  const makeBraids = !hasBraids && !backlog;
  for (const planned of [gitignoreWrite(root), agentWrites(root)]) {
    writes.push(...planned.writes);
    byHand.push(...planned.byHand);
  }

  if (byHand.length > 0) {
    deps.say(`Left as they are, not UTF-8 text; add this by hand:\n\n${byHand.map((b) => `${b.file}:\n${b.text}`).join("\n\n")}\n\n`);
  }
  if (writes.length === 0 && !makeBraids) {
    deps.say(`nothing to write in ${root}${byHand.length === 0 ? ": it is already set up" : ""}\n`);
  } else {
    deps.say(`braid init will, in ${root}:\n\n${[...writes.map((w) => w.shown), ...(makeBraids ? ["make the folder braids/"] : [])].join("\n\n")}\n\n`);
    if (!yes && deps.ask !== null && !/^y(es)?$/i.test((await deps.ask("Write this? [y/N] ")).trim())) {
      deps.say("nothing written\n");
      return 1;
    }
    if (makeBraids) {
      mkdirSync(braids);
    }
    for (const write of writes) {
      writeFileSync(join(root, write.file), write.content);
    }
    deps.say(`written in ${root}: ${[...writes.map((w) => w.file), ...(makeBraids ? ["braids/"] : [])].join(", ")}; nothing committed\n`);
  }

  const left = missing(braidMd);
  if (left.length > 0) {
    deps.say(`\nStill to fill in, in BRAID.md:\n${left.map((key) => `  ${key}`).join("\n")}\n`);
  }
  const steps = [
    ...(byHand.length > 0 ? [`Add by hand what is listed above (${byHand.map((b) => b.file).join(", ")}).`] : []),
    ...(backlog ? ["Run braid import-backlog: this project has backlog/ and no braids/ yet."] : []),
    ...(left.length > 0 ? ["Fill in what is listed above in BRAID.md."] : []),
    "Commit and push to GitHub.",
    "Open this folder as a project in T3.",
    "Run braid board.",
    "Tell the agent your goal; it plans it with the braid skill.",
  ];
  deps.say(`\nNext:\n${steps.map((step, i) => `  ${i + 1}. ${step}`).join("\n")}\n`);
  return 0;
}
