// The setup checks (0100/D): is this computer, and is this repository, ready for braid? One list for `braid doctor`, the end of
// `braid init`, the start of `braid board` and, with only the few that are quick, `braid launch`. Each check is fine, missing or can't
// tell, with one line that says what to do. Read-only. A check that can't tell never blocks anything.
import { execFile } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { liveAddresses, probeBoard } from "../board/address.js";
import { t3Installed, t3Invocation } from "../board/t3.js";
import { T3_MISSING } from "../board/timeout.js";
import { agentTargets, packageRoot, STAMP } from "../commands/skills.js";
import { braidHome } from "../notify/config.js";
import { satisfies } from "../node-check.js";
import { readProviders, type Providers } from "../t3/models.js";
import { defaultOrigin } from "../t3/oauth.js";
import { keyringStore, type SecretStore } from "../t3/secret.js";
import { readSettings, type T3Settings } from "../t3/settings.js";
import { braidMdProblems } from "./braid-md.js";
import { readClaudeWaitSettings, usesClaude, waitWarnings } from "./claude-settings.js";
import { fsTree } from "./store.js";

export const T3_MINIMUM = "0.1.2";

export type CheckState = "fine" | "missing" | "unknown";

export interface SetupCheck {
  readonly key: string;
  readonly name: string;
  readonly state: CheckState;
  /** Whether braid doesn't work without it; false for advice. */
  readonly needed: boolean;
  /** One line: what was found, or what is wrong and what to do. */
  readonly note: string;
}

export interface RunResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  /** There is no such command. */
  readonly missing?: boolean;
  readonly timedOut?: boolean;
}

export type Run = (command: "git" | "gh" | "t3", args: readonly string[], cwd: string | undefined, timeoutMs: number) => Promise<RunResult>;

/** Everything the checks read from outside, each replaced in tests. */
export interface SetupDeps {
  readonly env?: NodeJS.ProcessEnv;
  /** The user's home folder. */
  readonly userHome?: string;
  /** `~/.braid`. */
  readonly home?: string;
  readonly run?: Run;
  readonly store?: SecretStore;
  readonly settings?: () => T3Settings;
  readonly fetch?: typeof fetch;
  readonly providers?: () => Promise<Providers>;
  /** How many boards run. */
  readonly boards?: () => Promise<number>;
  /** The folder of the braid package, whose skills the installed ones have to match. */
  readonly packageRoot?: string;
  readonly now?: () => number;
  /** How long one call may take. */
  readonly timeoutMs?: number;
  /** A project is checked too, so the `gh` sign-in is judged there, for its remote's host. */
  readonly signInByProject?: boolean;
}

/** How long one call may take when the caller says nothing: `braid doctor` can wait, a start can't. */
const CALL_MS = 10_000;
const START_CALL_MS = 5_000;

/** Runs the command; a call that outlives `timeoutMs` is given up on, without waiting for what it started. */
const realRun = (env: NodeJS.ProcessEnv): Run => (command, args, cwd, timeoutMs) =>
  new Promise((done) => {
    if (command === "t3" && !t3Installed(env)) {
      done({ status: null, stdout: "", stderr: "", missing: true });
      return;
    }
    const call = command === "t3" ? t3Invocation(args) : { file: command, args: [...args], verbatim: false };
    let timer: NodeJS.Timeout | undefined;
    const child = execFile(call.file, call.args, { cwd, encoding: "utf8", windowsHide: true, windowsVerbatimArguments: call.verbatim, env: { ...env, GH_PROMPT_DISABLED: "1" } }, (error, stdout, stderr) => {
      clearTimeout(timer);
      const code = (error as { code?: unknown } | null)?.code;
      done({ status: error === null ? 0 : typeof code === "number" ? code : null, stdout, stderr, ...(code === "ENOENT" ? { missing: true } : {}) });
    });
    timer = setTimeout(() => {
      child.kill();
      child.stdout?.destroy();
      child.stderr?.destroy();
      child.unref();
      done({ status: null, stdout: "", stderr: "", timedOut: true });
    }, timeoutMs);
  });

interface Ctx extends SetupDeps {
  readonly env: NodeJS.ProcessEnv;
  readonly userHome: string;
  readonly home: string;
  readonly run: Run;
  readonly timeoutMs: number;
}

function ctx(deps: SetupDeps, timeoutMs: number = CALL_MS): Ctx {
  const env = deps.env ?? process.env;
  return { ...deps, env, userHome: deps.userHome ?? homedir(), home: deps.home ?? braidHome(), run: deps.run ?? realRun(env), timeoutMs: deps.timeoutMs ?? timeoutMs };
}

const check = (key: string, name: string, state: CheckState, note: string, needed = true): SetupCheck => ({ key, name, state, needed, note });
const why = (r: RunResult): string => (r.timedOut === true ? "no answer in time" : (r.stderr.trim().split("\n")[0] ?? "") || `exit ${r.status}`);

async function gitCheck(c: Ctx): Promise<SetupCheck> {
  const r = await c.run("git", ["--version"], undefined, c.timeoutMs);
  if (r.missing === true) {
    return check("git", "Git", "missing", "git isn't installed or not on PATH; get it from https://git-scm.com/downloads");
  }
  return r.status === 0 ? check("git", "Git", "fine", r.stdout.trim()) : check("git", "Git", "unknown", `git --version: ${why(r)}`);
}

interface SignedIn {
  readonly check: SetupCheck;
  /** gh says it has no account on the host at all. */
  readonly signedOut: boolean;
}

/**
 * Whether gh's active account on `host` is signed in: another host or account that has a problem doesn't count.
 * `host` null: which host the remote is on isn't known, so nothing is said about any.
 */
async function ghSignIn(c: Ctx, host: string | null, cwd?: string): Promise<SignedIn> {
  const state = (state: CheckState, note: string, signedOut = false): SignedIn => ({ check: check("gh-auth", "gh sign-in", state, note), signedOut });
  if (host === null) {
    return state("unknown", "the remote's GitHub host isn't known");
  }
  const ask = (...flags: string[]) => c.run("gh", ["auth", "status", ...flags, "--hostname", host], cwd, c.timeoutMs);
  let auth = await ask("--active");
  // An older gh has no --active: without it another account's problem fails the call too, so only success counts.
  const old = auth.status !== 0 && /unknown flag/i.test(auth.stderr);
  if (old) {
    auth = await ask();
  }
  if (auth.missing === true) {
    return state("unknown", "needs gh");
  }
  if (auth.status === 0) {
    return state("fine", `signed in to ${host}`);
  }
  // Offline fails the same way as signed out: then it can't be told.
  const said = `${auth.stdout}${auth.stderr}`;
  if (auth.timedOut === true || auth.status === null || /timeout|error connecting|dial tcp|no such host/i.test(said)) {
    return state("unknown", `${host} can't be reached`);
  }
  if (old) {
    return state("unknown", `this gh can't say whether the sign-in to ${host} works; update gh`, /not logged in/i.test(said));
  }
  return state("missing", `gh isn't signed in to ${host}; run gh auth login${host === "github.com" ? "" : ` --hostname ${host}`}`);
}

async function ghChecks(c: Ctx): Promise<SetupCheck[]> {
  const name = "GitHub CLI";
  const version = await c.run("gh", ["--version"], undefined, c.timeoutMs);
  const absent = version.missing === true;
  const found = absent
    ? check("gh", name, "missing", "gh isn't installed or not on PATH; get it from https://cli.github.com")
    : version.status === 0
      ? check("gh", name, "fine", version.stdout.split("\n")[0]?.trim() ?? "")
      : check("gh", name, "unknown", `gh --version: ${why(version)}`);
  return c.signInByProject === true ? [found] : [found, (await ghSignIn(c, "github.com")).check];
}

/** The `t3` command and its version, the two checks a start needs. */
async function t3Cli(c: Ctx): Promise<SetupCheck[]> {
  const r = await c.run("t3", ["--version"], undefined, c.timeoutMs);
  if (r.missing === true) {
    return [check("t3", "T3 Code", "missing", T3_MISSING), check("t3-version", "T3 version", "unknown", "needs T3 Code")];
  }
  const found = check("t3", "T3 Code", "fine", "installed");
  const version = r.status === 0 ? /\d+\.\d+\.\d+/.exec(r.stdout)?.[0] : undefined;
  if (version === undefined) {
    return [found, check("t3-version", "T3 version", "unknown", r.status === 0 ? `t3 --version gives no version: ${r.stdout.trim().split("\n")[0] ?? ""}` : `t3 --version: ${why(r)}`)];
  }
  return [found, satisfies(version, `>=${T3_MINIMUM}`) ? check("t3-version", "T3 version", "fine", version) : check("t3-version", "T3 version", "missing", `T3 ${version} is older than ${T3_MINIMUM}, the oldest braid works with; update T3 Code`)];
}

/** Whether a failed fetch was turned away: only that shows nothing listens. */
function refused(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string; errors?: readonly { code?: string }[] } }).cause;
  return cause?.code === "ECONNREFUSED" || cause?.errors?.some((e) => e.code === "ECONNREFUSED") === true;
}

/** braid's sign-in, T3 itself (asked at the sign-in's address, else T3's own) and its providers. */
async function t3Running(c: Ctx, installed: boolean): Promise<SetupCheck[]> {
  const settings = (c.settings ?? readSettings)();
  const now = (c.now ?? Date.now)();
  const store = c.store ?? keyringStore();
  let entry: Awaited<ReturnType<SecretStore["read"]>> = null;
  let signIn: SetupCheck;
  let timer: NodeJS.Timeout | undefined;
  try {
    const late = new Promise<never>((_, fail) => {
      timer = setTimeout(() => fail(new Error(`no answer from the secret store within ${c.timeoutMs / 1000} s`)), c.timeoutMs);
    });
    entry = await Promise.race([store.read(), late]);
    const good = entry !== null && Date.parse(entry.expiresAt) > now;
    signIn = good
      ? check("t3-signin", "braid's T3 sign-in", "fine", `signed in until ${entry!.expiresAt.slice(0, 10)}`)
      : settings.access === "cli"
        ? check("t3-signin", "braid's T3 sign-in", "fine", "not used: T3 access is `cli`")
        : check("t3-signin", "braid's T3 sign-in", "missing", `${entry === null ? "braid isn't signed in to T3" : "the sign-in has ended"}; run braid t3 login`);
  } catch (error) {
    signIn = check("t3-signin", "braid's T3 sign-in", "unknown", error instanceof Error ? error.message : "the secret store couldn't be read");
  } finally {
    clearTimeout(timer);
  }

  const origin = entry?.issuer ?? defaultOrigin(c.env);
  let running: SetupCheck;
  if (!installed) {
    running = check("t3-running", "T3 running", "unknown", "needs T3 Code");
  } else {
    try {
      await (c.fetch ?? fetch)(origin, { redirect: "manual", signal: AbortSignal.timeout(c.timeoutMs) });
      running = check("t3-running", "T3 running", "fine", `answers at ${origin}`);
    } catch (error) {
      running = refused(error)
        ? check("t3-running", "T3 running", "missing", `T3 isn't running (nothing answers at ${origin}); start the T3 Code app`)
        : check("t3-running", "T3 running", "unknown", error instanceof Error && error.name === "TimeoutError" ? `${origin} didn't answer in time` : `${origin} can't be asked (${error instanceof Error ? error.message : String(error)})`);
    }
  }

  const read = await (c.providers ?? (() => readProviders({ store, settings: () => settings, timeoutMs: c.timeoutMs, storeTimeoutMs: c.timeoutMs, ...(c.fetch === undefined ? {} : { fetch: c.fetch }) })))();
  const providers =
    "why" in read
      ? check("providers", "Providers", "unknown", read.why)
      : read.providers.length === 0
        ? check("providers", "Providers", "missing", "T3 has no provider that can run a task; turn one on in T3's settings and sign in to it")
        : check("providers", "Providers", "fine", read.providers.map((p) => p.id).join(", "));
  return [running, signIn, providers];
}

/** The files of a skill folder, relative, without the install stamp. */
function filesOf(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name !== STAMP)
    .map((e) => join(e.parentPath, e.name).slice(folder.length + 1));
}

const lf = (path: string): string => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

/** The installed skills of the agents found here (and braid's own folder), against the ones this braid holds. */
function skillsCheck(c: Ctx): SetupCheck {
  const name = "Skills";
  try {
    const found = agentTargets(c.userHome, c.env);
    if (found.length === 0) {
      return check("skills", name, "unknown", "no agent found (Cursor, Codex, Claude, Antigravity, Gemini CLI); braid skills install --target <folder> puts them elsewhere");
    }
    const source = join(c.packageRoot ?? packageRoot(), ".agents", "skills");
    const skills = readdirSync(source, { withFileTypes: true }).filter((e) => e.isDirectory() && /^braid(-[a-z0-9-]+)?$/.test(e.name)).map((e) => e.name);
    const absent = new Set<string>();
    const stale = new Set<string>();
    for (const target of [...found, join(c.home, "skills")]) {
      for (const skill of skills) {
        const installed = join(target, skill);
        if (!existsSync(installed)) {
          absent.add(target);
        } else if (filesOf(join(source, skill)).some((f) => !existsSync(join(installed, f)) || lf(join(installed, f)) !== lf(join(source, skill, f)))) {
          stale.add(target);
        }
      }
    }
    const wrong = [...new Set([...absent, ...stale])];
    if (wrong.length === 0) {
      return check("skills", name, "fine", `the ${skills.length} skills of this braid, in ${found.length + 1} folders`);
    }
    return check("skills", name, "missing", `${absent.size > 0 ? "not installed" : "not the ones of this braid"} in ${wrong.join(", ")}; run braid skills install`);
  } catch (error) {
    return check("skills", name, "unknown", `the skills folders can't be read (${error instanceof Error ? error.message : String(error)})`);
  }
}

async function boardCheck(c: Ctx): Promise<SetupCheck> {
  try {
    const count = await (c.boards ?? (async () => (await liveAddresses(c.home, (url) => probeBoard(url, 3_000))).length))();
    return count > 0 ? check("board", "Board", "fine", "running", false) : check("board", "Board", "missing", "no board is running, so nothing wakes or notifies; run braid board", false);
  } catch (error) {
    return check("board", "Board", "unknown", error instanceof Error ? error.message : String(error), false);
  }
}

/** The checks of this computer, whatever the project. */
export async function machineChecks(deps: SetupDeps = {}): Promise<SetupCheck[]> {
  const c = ctx(deps);
  const [git, gh, cli, board] = await Promise.all([gitCheck(c), ghChecks(c), t3Cli(c), boardCheck(c)]);
  const t3 = await t3Running(c, cli[0]?.state !== "missing");
  return [git, ...gh, ...cli, ...t3, skillsCheck(c), board];
}

/** The host of a Git remote's address, or null for a path on this computer. */
function hostOf(url: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    try {
      return new URL(url).hostname || null;
    } catch {
      return null;
    }
  }
  // `[user@]host:path`; a Windows drive is one letter.
  return /^(?:[^/\\@]+@)?([^/\\:@]{2,}):/.exec(url)?.[1] ?? null;
}

/** The remote, and the GitHub host whose sign-in the project needs: null when that isn't known. */
async function remoteCheck(c: Ctx, root: string): Promise<{ check: SetupCheck; host: string | null }> {
  const name = "GitHub remote";
  const found = (state: CheckState, note: string, host: string | null = null) => ({ check: check("remote", name, state, note), host });
  const remotes = await c.run("git", ["remote"], root, c.timeoutMs);
  if (remotes.missing === true || remotes.status !== 0) {
    return found("unknown", remotes.missing === true ? "needs git" : `git remote: ${why(remotes)}`);
  }
  const names = remotes.stdout.split(/\r?\n/).filter(Boolean);
  const remote = names.includes("origin") ? "origin" : names[0];
  if (remote === undefined) {
    return found("missing", "this repository has no remote; push it to a GitHub repository (gh repo create)", "github.com");
  }
  const got = await c.run("git", ["remote", "get-url", remote], root, c.timeoutMs);
  if (got.status !== 0) {
    return found("unknown", `git remote get-url: ${why(got)}`);
  }
  const host = hostOf(got.stdout.trim());
  if (host === null) {
    return found("missing", `the remote ${remote} is a folder on this computer, not GitHub; braid needs a GitHub repository`, "github.com");
  }
  if (/^(ssh\.)?github\.com$/i.test(host)) {
    return found("fine", "on GitHub", "github.com");
  }
  // A name without a dot is an SSH alias: it may well stand for GitHub.
  if (!host.includes(".")) {
    return found("unknown", `the remote's host is ${host}, an SSH alias braid can't read`);
  }
  // A GitHub Enterprise host is one gh is signed in to.
  const known = await ghSignIn(c, host, root);
  if (known.check.state === "fine") {
    return found("fine", `on GitHub Enterprise (${host})`, host);
  }
  if (known.check.state === "missing" || known.signedOut) {
    return found("missing", `the remote is on ${host}, not GitHub; braid needs a GitHub repository (GitHub Enterprise: gh auth login --hostname ${host})`);
  }
  return found("unknown", `the remote is on ${host}; gh can't say whether that is GitHub`, host);
}

function braidMdCheck(root: string): SetupCheck[] {
  try {
    const tree = fsTree(root);
    // There, but no text to read (a folder of that name): neither complete nor missing.
    if (tree.exists("BRAID.md") && tree.read("BRAID.md") === null) {
      return [check("braid-md", "BRAID.md", "unknown", "BRAID.md can't be read: it isn't a file")];
    }
    const problems = braidMdProblems(tree, true);
    return problems.length === 0 ? [check("braid-md", "BRAID.md", "fine", "complete")] : problems.map((p) => check("braid-md", "BRAID.md", "missing", `${p.reason}; ${p.todo}`));
  } catch (error) {
    return [check("braid-md", "BRAID.md", "unknown", `BRAID.md can't be read (${error instanceof Error ? error.message : String(error)})`)];
  }
}

export const hasSection = (text: string): boolean => /^\uFEFF?## braid[ \t]*\r?$/m.test(text);
export const importsAgents = (text: string): boolean => /(^|\s)@(\.\/)?AGENTS\.md\b/.test(text);

function samePath(a: string, b: string): boolean {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return false;
  }
}

/** Claude reads CLAUDE.md, not AGENTS.md: the `## braid` section has to be in it, or be included from it. */
function sectionCheck(root: string): SetupCheck[] {
  const agents = join(root, "AGENTS.md");
  const claude = join(root, "CLAUDE.md");
  try {
    if (!existsSync(agents) || !hasSection(readFileSync(agents, "utf8"))) {
      return [];
    }
    const text = existsSync(claude) || lstatSync(claude, { throwIfNoEntry: false }) !== undefined ? readFileSync(claude, "utf8") : "";
    return hasSection(text) || importsAgents(text) || samePath(agents, claude) ? [] : [check("claude-md", "CLAUDE.md", "missing", "the ## braid section is in AGENTS.md only, which Claude doesn't read; add the line @AGENTS.md to CLAUDE.md", false)];
  } catch (error) {
    return [check("claude-md", "CLAUDE.md", "unknown", error instanceof Error ? error.message : String(error), false)];
  }
}

function claudeChecks(c: Ctx, root: string): SetupCheck[] {
  if (!usesClaude(root)) {
    return [];
  }
  const state = (state: CheckState, note: string): SetupCheck => check("claude-waits", "Claude wait settings", state, note, false);
  let waits: SetupCheck[];
  try {
    const settings = readClaudeWaitSettings(root, c.env, c.userHome);
    // A settings file that is there but was skipped: what it sets isn't known.
    const skipped = settings.notes.filter((note) => note.endsWith("skipped"));
    const warnings = waitWarnings(settings);
    waits = skipped.length > 0 ? [state("unknown", skipped.join("; "))] : warnings.length === 0 ? [state("fine", "long enough")] : warnings.map((w) => state("missing", w));
  } catch (error) {
    waits = [state("unknown", error instanceof Error ? error.message : String(error))];
  }
  return [...waits, ...sectionCheck(root)];
}

/** The checks of the repository whose main checkout is `root`. */
export async function projectChecks(root: string, deps: SetupDeps = {}): Promise<SetupCheck[]> {
  const c = ctx(deps);
  const remote = await remoteCheck(c, root);
  return [remote.check, (await ghSignIn(c, remote.host, root)).check, ...braidMdCheck(root), ...claudeChecks(c, root)];
}

/** One line for a check that isn't fine, as `braid init` and `braid board` print it; checks that can't tell say nothing. */
export function notReadyLines(checks: readonly SetupCheck[]): string[] {
  return checks.filter((c) => c.state === "missing").map((c) => `${c.needed ? "not ready" : "advice"}: ${c.name}: ${c.note}`);
}

/** The checks `braid init` and `braid board` print: all but the board (both say how to start it) and BRAID.md (both list it). */
export async function startChecks(root: string, deps: SetupDeps = {}): Promise<SetupCheck[]> {
  const [machine, project] = await Promise.all([machineChecks({ ...deps, boards: async () => 1, signInByProject: true }), projectChecks(root, deps)]);
  return [...machine, ...project].filter((c) => c.key !== "board" && c.key !== "braid-md");
}

/** What `braid board` prints at its start: this computer once, then each project, named when there are several. */
export async function boardLines(projects: readonly { readonly name: string; readonly root: string }[], deps: SetupDeps = {}): Promise<string[]> {
  const machine = await machineChecks({ ...deps, boards: async () => 1, signInByProject: projects.length > 0 });
  const lines = notReadyLines(machine);
  for (const p of projects) {
    const own = (await projectChecks(p.root, deps)).filter((c) => c.key !== "braid-md");
    lines.push(...notReadyLines(own).map((line) => (projects.length > 1 ? `${p.name}: ${line}` : line)));
  }
  return lines;
}

/** Why `braid launch` must not start, or nothing: T3 missing or too old, or a placeholder left in BRAID.md. Quick, and only these. */
export async function launchRefusals(root: string, deps: SetupDeps = {}): Promise<string[]> {
  const c = ctx(deps, START_CALL_MS);
  const t3 = await t3Cli(c);
  let md: string[] = [];
  try {
    // Not `needed`: only a placeholder or a file that isn't text counts here.
    md = braidMdProblems(fsTree(root), false).map((p) => `${p.reason}; ${p.todo}`);
  } catch {
    // Unreadable: it can't be told, and the launch's own read says why.
  }
  return [...t3.filter((x) => x.state === "missing").map((x) => x.note), ...md];
}
