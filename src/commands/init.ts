// `braid init` (0100/A): makes the Git repository it runs in a braid project. It writes BRAID.md from the packaged template with what it can
// find (the models from T3's providers, 0100/B; values it doesn't know stay placeholders and are listed), braids/, the .gitignore lines and a short `## braid` section in the agents'
// files. It commits nothing; run again, it changes no value that is filled in and adds nothing twice.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { frontOf, optionalKey, placeholders, REQUIRED_KEYS, topKeys } from "../braids/braid-md.js";
import { parseModelLine, readModelLines } from "../braids/limits.js";
import { hasSection, importsAgents, notReadyLines, startChecks, type SetupCheck } from "../braids/setup.js";
import { readProviders, secondProvider, type Provider, type Providers } from "../t3/models.js";
import { packageRoot } from "./skills.js";
import { UsageError } from "./usage-error.js";

const USAGE = 'usage: braid init [--yes] [--gate <command>] [--provider <name> | --model "<provider / model / options>"]';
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
  /** T3's providers over braid's sign-in. */
  readonly providers: () => Promise<Providers>;
  /** The setup checks init ends with; none when absent. */
  readonly setup?: (root: string) => Promise<readonly SetupCheck[]>;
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
  providers: () => readProviders(),
  setup: (root) => startChecks(root),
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

/** The model line of a `models.` key, or null when init knows none. */
type Models = (key: string) => string | null;

interface Known {
  readonly main: string | null;
  readonly gate: string | null;
  readonly models: Models;
}

/** The roles a second provider takes: the review, and the steering line for when the first provider is over its limit. */
const SECOND = /^models\.(reviewer(\.|$)|steering\.fallback$)/;

/** A template line that still wants a model. */
const MODEL_LINE = /^([ \t]*)([\w-]+):([ \t]+<provider \/ model \/ options[^>\r\n]*>)?/;

/** Each model placeholder with its dotted key, replaced by what `line` returns (the whole line when it returns null). */
function modelPlaceholders(front: string, line: (key: string, indented: string, skill: string) => string | null): string {
  const path: { indent: number; key: string }[] = [];
  return front.replace(/^.*$/gm, (text) => {
    const m = MODEL_LINE.exec(text);
    if (m === null) {
      return text;
    }
    const indent = (m[1] ?? "").length;
    while (path.length > 0 && (path[path.length - 1]?.indent ?? 0) >= indent) {
      path.pop();
    }
    path.push({ indent, key: m[2] ?? "" });
    const key = path.map((p) => p.key).join(".");
    if (m[3] === undefined || !key.startsWith("models.")) {
      return text;
    }
    const start = `${m[1] ?? ""}${m[2] ?? ""}:${/^[ \t]+/.exec(m[3])?.[0] ?? " "}`;
    const skill = /^; skill [\w-]+/.exec(text.slice(m[0].length))?.[0] ?? "";
    return line(key, start, skill) ?? text;
  });
}

/** The keys that still want a model. */
function wantedModels(front: string): string[] {
  const keys: string[] = [];
  modelPlaceholders(front, (key) => {
    keys.push(key);
    return null;
  });
  return keys;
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
  // `^` and `$` stop at a CR too, so a CRLF file keeps its line endings.
  return modelPlaceholders(text, (key, start, skill) => {
    const model = known.models(key);
    return model === null ? null : `${start}${scalar(`${model}${skill}`)}`;
  });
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

/** What BRAID.md still lacks: a required key that isn't there or a value that is a placeholder, and the optional ones apart. */
function missing(braidMd: string): { required: string[]; optional: string[] } {
  const front = frontOf(braidMd);
  if (front === null) {
    return { required: ["the front matter (the --- block at the top)"], optional: [] };
  }
  const left = placeholders(front);
  const keys = topKeys(front);
  return { required: [...REQUIRED_KEYS.filter((k) => !keys.has(k)), ...left.filter((k) => !optionalKey(k))], optional: left.filter(optionalKey) };
}

/** `--model` for every role, but the fallback takes another provider when T3 has one: it is for when the first is over its limit. */
async function modelForAll(model: string, fallback: boolean, held: readonly string[], deps: InitDeps): Promise<Models> {
  const read = fallback ? await deps.providers() : null;
  const instance = model.split("/")[0]?.trim() ?? "";
  const providers = read !== null && "providers" in read ? read.providers : [];
  const other = secondProvider(providers, [instance, ...held]);
  if (fallback && other === null) {
    deps.say("models.steering.fallback gets the same provider as the others; name another one there when you have it.\n\n");
  }
  return (key) => (key === "models.steering.fallback" ? (other?.line ?? model) : model);
}

/** The provider that does the work: `wanted` by name, the only one, or the user's answer; null when there is nobody to ask. */
async function workProvider(providers: readonly Provider[], wanted: string | null, ask: InitDeps["ask"], say: InitDeps["say"]): Promise<Provider | null> {
  const list = providers.map((p, i) => `  ${i + 1}. ${p.id}${p.name === null || p.name === p.id ? "" : ` (${p.name})`}: ${p.line}`).join("\n");
  const named = (name: string): Provider | null => {
    const same = (v: string | null): boolean => v?.toLowerCase() === name.toLowerCase();
    const byName = providers.filter((p) => same(p.name));
    return providers.find((p) => same(p.id)) ?? (byName.length === 1 ? (byName[0] ?? null) : null);
  };
  if (wanted !== null) {
    const found = named(wanted);
    if (found === null) {
      throw new UsageError(`--provider ${wanted}: T3 has no such provider that can run a task; there is:\n${list}\nnothing was written`);
    }
    return found;
  }
  if (providers.length === 1) {
    return providers[0] ?? null;
  }
  if (ask === null) {
    say(`T3 has several providers. Run braid init --provider <name> with the one that does the work:\n${list}\n\n`);
    return null;
  }
  const answer = (await ask(`T3's providers:\n${list}\nWhich one does the work? [1-${providers.length} or name] `)).trim();
  const found = /^\d+$/.test(answer) ? (providers[Number(answer) - 1] ?? null) : named(answer);
  if (found === null) {
    throw new UsageError(`no provider ${answer === "" ? "was picked" : answer}; nothing was written (braid init --provider <name>)`);
  }
  return found;
}

/** The two ways on when T3 gives no models. */
const WAYS = 'sign in with braid t3 login and run braid init again, or name one: braid init --model "<provider / model / options>"';

/** The providers the project's `coordinator` and `worker` lines already name. */
function heldProviders(root: string): string[] {
  try {
    return readModelLines(root).filter((l) => /^(coordinator|worker)(\.|$)/.test(l.role)).map((l) => l.instanceId);
  } catch {
    // No BRAID.md yet, or no models in it.
    return [];
  }
}

/** The models from T3 for the `keys` still to fill, beside the providers `held` already; why there are none, it says. */
async function modelsFromT3(wanted: string | null, keys: readonly string[], held: readonly string[], ask: InitDeps["ask"], deps: InitDeps): Promise<Models> {
  const none: Models = () => null;
  const read = await deps.providers();
  if ("why" in read) {
    deps.say(`The models are left to fill in: ${read.why}. Start T3, then ${WAYS}.\n\n`);
    return none;
  }
  if (read.providers.length === 0) {
    deps.say(`The models are left to fill in: T3 has no provider that can run a task. Turn one on in T3 and run braid init again, or name one: braid init --model "<provider / model / options>".\n\n`);
    return none;
  }
  // Only the second roles left, and the file says who does the work: nothing to ask.
  const settled = wanted === null && held.length > 0 && keys.every((k) => SECOND.test(k));
  const work = settled ? (read.providers.find((p) => held.includes(p.id)) ?? read.providers[0] ?? null) : await workProvider(read.providers, wanted, ask, deps.say);
  if (work === null) {
    return none;
  }
  const review = secondProvider(read.providers, settled ? held : [work.id, ...held]) ?? work;
  return (key) => (SECOND.test(key) ? review.line : work.line);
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
  } else if (!hasSection(agents.text)) {
    add("AGENTS.md", agents);
  }
  if (claude === null) {
    if (agents === null) {
      planned.writes.push({ file: "CLAUDE.md", shown: "write CLAUDE.md:\n@AGENTS.md", content: "@AGENTS.md\n" });
    }
  } else if (!importsAgents(claude.text) && !hasSection(claude.text) && !samePath(agentsPath, claudePath)) {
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
  let provider: string | null = null;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = args[i + 1]?.trim();
    if (arg === "--yes") {
      yes = true;
    } else if ((arg === "--gate" || arg === "--model" || arg === "--provider") && value && !/^(--|<)|[\r\n]/.test(value)) {
      if (arg === "--gate") {
        gate = value;
      } else if (arg === "--provider") {
        provider = value;
      } else {
        model = value;
      }
      i++;
    } else {
      throw new UsageError(USAGE);
    }
  }
  // A --model that `braid launch` couldn't read back would be a placeholder by another name.
  if ((provider !== null && model !== null) || (model !== null && !parseModelLine("role", model)?.model)) {
    throw new UsageError(USAGE);
  }

  const root = git(cwd, "rev-parse", "--show-toplevel");
  if (root === null || root === "") {
    throw new UsageError("braid init needs a Git repository: run git init here first");
  }

  const writes: Write[] = [];
  const byHand: ByHand[] = [];
  const found = read(join(root, "BRAID.md"));
  const existing = found?.text ?? null;
  const template = existing === null ? readFileSync(join(packageRoot(), ".agents", "skills", "braid", "assets", "braid-md.md"), "utf8") : null;
  const before: Known = { main: mainBranch(root, deps), gate: gate ?? gateCommand(root), models: () => null };
  // T3 is asked only when a model is still to be written into a file init can write.
  const wanted = found !== null && !found.utf8 ? [] : wantedModels(template !== null ? (FRONT.exec(newBraidMd(template, before, false))?.[2] ?? "") : (frontOf(existing ?? "") ?? ""));
  let models: Models = () => null;
  const held = heldProviders(root);
  if (model !== null) {
    models = await modelForAll(model, wanted.includes("models.steering.fallback"), held, deps);
  } else if (wanted.length > 0) {
    models = await modelsFromT3(provider, wanted, held, yes ? null : deps.ask, deps);
  } else if (provider !== null) {
    deps.say("The models are filled in already (or BRAID.md isn't UTF-8): --provider changes nothing.\n\n");
  }
  const known: Known = { ...before, models };
  let braidMd: string;
  if (template !== null) {
    braidMd = newBraidMd(template, known, hasWorkflows(root));
    writes.push({ file: "BRAID.md", shown: `write BRAID.md:\n${braidMd.trimEnd()}`, content: braidMd });
  } else {
    const text = existing ?? "";
    const front = FRONT.exec(text);
    braidMd = front === null ? text : `${front[1] ?? ""}${fill(front[2] ?? "", known)}${text.slice((front[1] ?? "").length + (front[2] ?? "").length)}`;
    const old = text.split(/\r?\n/);
    const changed = braidMd.split(/\r?\n/).filter((line, i) => line !== old[i]).join("\n");
    if (found?.utf8 === false) {
      byHand.push({ file: "BRAID.md", text: changed === "" ? "(save it as UTF-8: braid reads it as UTF-8)" : `(save it as UTF-8, then set)\n${changed}` });
    } else if (braidMd !== text) {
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

  // A UTF-16 file without a BOM reads as noise: it is named above as not UTF-8, not as a file without front matter.
  const left = braidMd.includes("\0") ? { required: [], optional: [] } : missing(braidMd);
  const unfilled = left.required.length + left.optional.length > 0;
  if (left.required.length > 0) {
    deps.say(`\nStill to fill in, in BRAID.md:\n${left.required.map((key) => `  ${key}`).join("\n")}\n`);
  }
  if (left.optional.length > 0) {
    deps.say(`\nOptional, in BRAID.md: fill in or delete the line (braid check refuses a placeholder):\n${left.optional.map((key) => `  ${key}`).join("\n")}\n`);
  }
  const steps = [
    ...(byHand.length > 0 ? [`Add by hand what is listed above (${byHand.map((b) => b.file).join(", ")}).`] : []),
    ...(backlog ? ["Run braid import-backlog: this project has backlog/ and no braids/ yet."] : []),
    ...(unfilled ? ["Fill in what is listed above in BRAID.md."] : []),
    "Commit and push to GitHub.",
    "Open this folder as a project in T3.",
    "Run braid board.",
    "Tell the agent your goal; it plans it with the braid skill.",
  ];
  deps.say(`\nNext:\n${steps.map((step, i) => `  ${i + 1}. ${step}`).join("\n")}\n`);
  const lines = notReadyLines((await deps.setup?.(root)) ?? []);
  if (lines.length > 0) {
    deps.say(`\nNot ready yet (braid doctor checks again):\n${lines.map((line) => `  ${line}`).join("\n")}\n`);
  }
  return 0;
}
