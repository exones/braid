// 0100/B: `braid init` fills the models from T3, and no placeholder passes `braid check`. T3 is a stand-in: the real reader over a
// sign-in in memory and a made-up `orchestrator_capabilities` answer with T3's fields. Never the real T3 or its sign-in.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, load } from "./support/done-fixtures.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { initCommand }: any = await load("../../dist/commands/init.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { readProviders }: any = await load("../../dist/t3/models.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { memoryStore }: any = await load("../../dist/t3/secret.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { readModelLines }: any = await load("../../dist/braids/limits.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { frontOf, placeholders }: any = await load("../../dist/braids/braid-md.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { readiness }: any = await load("../../dist/braids/readiness.js");

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "braid-init-models-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

let count = 0;
function repo(): string {
  const root = join(scratch, `repo-${++count}`);
  mkdirSync(root);
  git(root, "init", "-q");
  git(root, "symbolic-ref", "HEAD", "refs/heads/main");
  return root;
}

function put(root: string, file: string, text: string | Buffer): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

const md = (root: string): string => readFileSync(join(root, "BRAID.md"), "utf8");

/** A CLI run with a home inside the scratch folder. */
function braid(root: string, ...args: string[]) {
  const home = join(scratch, "home");
  mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData"), LOCALAPPDATA: join(home, "Local"), XDG_CONFIG_HOME: join(home, ".config") };
  return spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8", env });
}

type Option = { id: string; values: unknown[]; default?: string | boolean };
const effort: Option = { id: "effort", values: ["low", "high"], default: "high" };
const fast: Option = { id: "fastMode", values: [false, true], default: false };
const unset: Option = { id: "turbo", values: [false, true] };

function provider(id: string, kind: string, models: object[], canRunChildTask = true) {
  return { providerInstanceId: id, driverKind: kind, displayName: `Name of ${id}`, models, canRunChildTask, canRunCrossProviderChildTask: canRunChildTask, constraints: canRunChildTask ? [] : ["Provider instance is disabled."] };
}

const off = provider("off", "kind-off", [{ id: "off-model", favorite: true }], false);
const alpha = provider("alpha", "kind-a", [{ id: "alpha-1", options: [effort, unset] }, { id: "alpha-2", options: [effort, fast], favorite: true }]);
const alphaTwo = provider("alpha_work", "kind-a", [{ id: "alpha-1" }]);
const beta = provider("beta", "kind-b", [{ id: "vendor/beta-9", options: [effort] }, { id: "beta-2" }]);

const SIGN_IN = { token: "made-up-token", expiresAt: "2999-01-01T00:00:00Z", issuer: "http://127.0.0.1:1", mcpUrl: "http://127.0.0.1:1/mcp", clientId: "c" };

/** braid's reader over a stand-in T3 that lists `providers`; `calls` records each tool call. */
function t3(providers: object[], calls: { name: string; arguments: object }[] = []) {
  const fetch = async (_url: string, request: { body: string }): Promise<Response> => {
    calls.push((JSON.parse(request.body) as { params: { name: string; arguments: object } }).params);
    const structuredContent = { parentThreadId: null, providers, features: {} };
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent } }), { headers: { "content-type": "application/json" } });
  };
  return () => readProviders({ store: memoryStore(SIGN_IN), settings: () => ({ access: "auto", localOnly: true }), fetch });
}

async function init(root: string, providers: () => Promise<unknown>, args: string[] = ["--yes"], answers: string[] | null = null) {
  let out = "";
  const questions: string[] = [];
  const code: number = await initCommand(args, root, {
    ghDefaultBranch: () => null,
    say: (text: string) => {
      out += text;
    },
    ask: answers === null ? null : async (question: string) => {
      questions.push(question);
      return answers.shift() ?? "";
    },
    providers,
  });
  return { code, out, questions };
}

/** Each role's model as `braid launch` reads it. */
function lines(root: string): Record<string, string> {
  return Object.fromEntries(
    (readModelLines(root) as { role: string; instanceId: string; model: string; options: object }[]).map((l) => [l.role, `${l.instanceId} ${l.model} ${JSON.stringify(l.options)}`]),
  );
}

const ROLES = ["coordinator", "worker.story", "worker.task", "worker.spike", "reviewer", "researcher", "steering.first", "steering.fallback"];
const roles = (work: string, review: string) => Object.fromEntries(ROLES.map((r) => [r, r === "reviewer" || r === "steering.fallback" ? review : work]));

test("init: one provider that can run a task takes every role, with no question; a disabled one is never offered", async () => {
  const root = repo();
  const calls: { name: string; arguments: object }[] = [];
  const { out, questions } = await init(root, t3([off, alpha], calls), ["--gate", "make"], ["y"]);
  const line = 'alpha alpha-2 {"effort":"high","fastMode":false}';
  assert.deepEqual(lines(root), roles(line, line));
  assert.deepEqual(questions, ["Write this? [y/N] "]);
  assert.match(out, /coordinator: alpha \/ alpha-2 \/ effort=high, fastMode=false/);
  assert.match(md(root), /^ {2}reviewer: alpha \/ alpha-2 \/ effort=high, fastMode=false; skill braid-reviewer$/m);
  assert.doesNotMatch(out, /off-model|Still to fill in/);
  assert.deepEqual(calls.map((c) => [c.name, c.arguments]), [["orchestrator_capabilities", {}]]);
  const check = braid(root, "check");
  assert.equal(check.status, 0, check.stderr);
});

test("init: several providers, one question; the reviewer gets another kind of agent; a model id may hold a slash", async () => {
  const root = repo();
  const { questions } = await init(root, t3([off, alpha, alphaTwo, beta]), ["--gate", "make"], ["1", "y"]);
  assert.equal(questions.length, 2);
  assert.match(questions[0] ?? "", /1\. alpha \(Name of alpha\)[\s\S]*2\. alpha_work[\s\S]*3\. beta/);
  assert.doesNotMatch(questions[0] ?? "", /off/);
  assert.deepEqual(lines(root), roles('alpha alpha-2 {"effort":"high","fastMode":false}', 'beta vendor/beta-9 {"effort":"high"}'));

  const named = repo();
  const second = await init(named, t3([alpha, beta]), ["--yes", "--gate", "make", "--provider", "Name of beta"], []);
  assert.deepEqual(second.questions, []);
  assert.deepEqual(lines(named), roles('beta vendor/beta-9 {"effort":"high"}', 'alpha alpha-2 {"effort":"high","fastMode":false}'));
});

test("init: an unknown, disabled or unanswered provider writes nothing", async () => {
  for (const [args, answers] of [
    [["--yes", "--provider", "off"], null],
    [["--yes", "--provider", "nobody"], null],
    [[], [""]],
  ] as const) {
    const root = repo();
    await assert.rejects(init(root, t3([off, alpha, beta]), [...args], answers === null ? null : [...answers]), /nothing was written/);
    assert.ok(!existsSync(join(root, "BRAID.md")));
  }
});

test("init: several providers and nobody to ask, or no provider at all, leaves the models to fill in", async () => {
  const root = repo();
  const several = await init(root, t3([alpha, beta]));
  assert.match(several.out, /braid init --provider <name>[\s\S]*alpha[\s\S]*beta[\s\S]*Still to fill in[\s\S]*models\.coordinator/);
  assert.match(md(root), /coordinator: <provider/);
  // Run again with the answer: only the placeholders change.
  await init(root, t3([alpha, beta]), ["--yes", "--provider", "alpha"]);
  assert.equal(lines(root)["coordinator"], 'alpha alpha-2 {"effort":"high","fastMode":false}');

  const none = await init(repo(), t3([off]));
  assert.match(none.out, /no provider that can run a task[\s\S]*--model/);
});

test("init: signed out, T3 not running, no secret store or a refusal finishes and names both ways on", async () => {
  const answer = () => ({ access: "auto", localOnly: true });
  let fetched = 0;
  const down = async (): Promise<Response> => {
    fetched++;
    throw new TypeError("fetch failed");
  };
  for (const [store, why, calls] of [
    [memoryStore(null), /isn't signed in/, 0],
    [memoryStore({ ...SIGN_IN, expiresAt: "2000-01-01T00:00:00Z" }), /isn't signed in/, 0],
    [memoryStore("none"), /no secret store/, 0],
    [memoryStore(SIGN_IN), /isn't running/, 1],
  ] as const) {
    fetched = 0;
    const root = repo();
    const { code, out } = await init(root, () => readProviders({ store, settings: answer, fetch: down }));
    assert.equal(code, 0);
    assert.equal(fetched, calls);
    assert.match(out, why);
    assert.match(out, /braid t3 login[\s\S]*braid init again[\s\S]*braid init --model/);
    assert.match(md(root), /coordinator: <provider/);
  }
  const refused = await readProviders({ store: memoryStore(SIGN_IN), settings: answer, fetch: async () => new Response("", { status: 401 }) });
  assert.deepEqual(refused, { why: "T3 refused the sign-in" });
  const odd = await readProviders({ store: memoryStore(SIGN_IN), settings: answer, fetch: async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: { providers: [{}] } } })) });
  assert.match((odd as { why: string }).why, /form this braid doesn't know/);
});

test("init: --model fills every role, and steering.fallback takes another provider when T3 has one", async () => {
  const root = repo();
  await init(root, t3([alpha, beta]), ["--yes", "--gate", "make", "--model", "alpha / m / effort=low"]);
  const mine = 'alpha m {"effort":"low"}';
  assert.deepEqual(lines(root), { ...roles(mine, mine), "steering.fallback": 'beta vendor/beta-9 {"effort":"high"}' });
  const alone = repo();
  const { out } = await init(alone, t3([alpha]), ["--yes", "--gate", "make", "--model", "alpha / m"]);
  assert.match(out, /steering\.fallback gets the same provider/);
  assert.equal(lines(alone)["steering.fallback"], "alpha m {}");
});

/** A model T3 gives no default options for. */
const bare = provider("bare", "kind-c", [{ id: "bare-1" }]);

test("init: a model without options reads back beside its skill, from T3 and from --model", async () => {
  for (const args of [["--yes"], ["--yes", "--model", "bare / bare-1"]]) {
    const root = repo();
    await init(root, t3([bare]), args);
    assert.match(md(root), /^ {2}reviewer: bare \/ bare-1; skill braid-reviewer$/m);
    assert.equal(lines(root)["reviewer"], "bare bare-1 {}");
    assert.equal(lines(root)["researcher"], "bare bare-1 {}");
  }
  await assert.rejects(init(repo(), t3([bare]), ["--yes", "--model", "bare"]), /usage: braid init/);
});

test("the models line: joined options, a slash in a model id, and a skill or note after the model", async () => {
  const root = repo();
  put(root, "BRAID.md", ["---", "models:", "  coordinator: p / m/effort=high", "  researcher: p / vendor/model / effort=high", "  reviewer: p / vendor/model/effort=low, fast=true", "  steering:", "    first: p / m(a note)", "    fallback: p/m/effort=low", "---", ""].join("\n"));
  assert.deepEqual(lines(root), {
    coordinator: 'p m {"effort":"high"}',
    researcher: 'p vendor/model {"effort":"high"}',
    reviewer: 'p vendor/model {"effort":"low","fast":true}',
    "steering.first": "p m {}",
    "steering.fallback": 'p m {"effort":"low"}',
  });
});

test("init: on a partly filled BRAID.md the reviewer gets a provider the coordinator and workers don't hold", async () => {
  const root = repo();
  put(root, "BRAID.md", "---\ngate: make\nmain: main\nci: none\nmodels:\n  coordinator: alpha / alpha-1\n  worker: alpha / alpha-1\n  reviewer: <provider / model / options>; skill braid-reviewer\n---\n");
  const { questions } = await init(root, t3([alpha, beta]), [], ["y"]);
  assert.deepEqual(questions, ["Write this? [y/N] "]);
  assert.equal(lines(root)["reviewer"], 'beta vendor/beta-9 {"effort":"high"}');
});

test("init: a secret store that doesn't answer counts as none", async () => {
  const store = { read: () => new Promise(() => {}) };
  const read = await readProviders({ store, settings: () => ({ access: "auto", localOnly: true }), storeTimeoutMs: 20 });
  assert.match((read as { why: string }).why, /no answer from the secret store/);
});

test("braid check: the unfilled template fails naming each key and what to do, and the board says so too", async () => {
  const root = repo();
  await init(root, async () => ({ why: "x" }));
  const r = braid(root, "check");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^BRAID\.md: placeholders left: gate\.worker, models\.coordinator, models\.worker\.story,.*; fill each one in.*braid init/m);
  const [problem] = readiness(root, null) as { key: string; reason: string }[];
  assert.equal(problem?.key, "braid-md");
  assert.match(problem?.reason ?? "", /placeholders left: gate\.worker/);
});

const COMPLETE = "---\ngate: make\nmain: main\nci: none\nmodels:\n  worker: a / b\n---\n";

test("braid check: with braids/, BRAID.md and each required key must be there; a complete one passes", () => {
  const root = repo();
  assert.equal(braid(root, "check").status, 0, "no braids/: BRAID.md is not wanted");
  mkdirSync(join(root, "braids"));
  assert.match(braid(root, "check").stderr, /^BRAID\.md: missing; run braid init/m);
  for (const [key, without] of [
    ["gate", COMPLETE.replace("gate: make\n", "")],
    ["main", COMPLETE.replace("main: main\n", "")],
    ["ci", COMPLETE.replace("ci: none\n", "")],
    ["models", COMPLETE.replace("models:\n  worker: a / b\n", "")],
  ] as const) {
    put(root, "BRAID.md", without);
    const r = braid(root, "check");
    assert.equal(r.status, 2, key);
    assert.match(r.stderr, new RegExp(`^BRAID\\.md: no ${key} in its front matter; add ${key}`, "m"));
  }
  const real = 'merge-gate: python gate.py --pr <pr> --sha <sha>\n# <not a value>\nrun: npm start # then <this>\nreview-bots: "a<>b"\ndocs:\n  public:\n    - README.md\n';
  put(root, "BRAID.md", COMPLETE.replace("models:", `${real}models:`));
  const ok = braid(root, "check");
  assert.equal(ok.status, 0, ok.stderr);
  for (const [line, key] of [
    ['merge-gate: "<optional: for example python gate.py --pr <pr> --sha <sha>>"', "merge-gate"],
    ['review-bots: "<optional: review bots>"', "review-bots"],
    ["docs:\n  internal:\n    - <docs for its developers>", "docs.internal"],
    ['ci:\n  checks: [build, "<another check>"]', "ci.checks"],
    ['run: "<how to start the app>"', "run"],
    ["models:\n  reviewer: <a model>; skill braid-reviewer\nother:", "models.reviewer"],
  ] as const) {
    put(root, "BRAID.md", COMPLETE.replace("models:", `${line}\nmodels:`));
    const r = braid(root, "check");
    assert.equal(r.status, 2, key);
    assert.ok(r.stderr.includes(`placeholders left: ${key};`), r.stderr);
  }
});

// Lines from a real project's BRAID.md: the `<…>` in them is filled in by the agent that runs the command (0100/G).
const COMMANDS = [
  'test: "dotnet test src/App.sln --filter <name>"',
  'run: "dotnet run; live checks: pwsh scripts/check.ps1 <flow>, see docs/development.md"',
  "run: npm start -- <port>",
];

test("a <name> inside a command is no placeholder, for braid check and braid init", async () => {
  for (const line of COMMANDS) {
    const root = repo();
    mkdirSync(join(root, "braids"));
    put(root, "BRAID.md", COMPLETE.replace("models:", `${line}\nmodels:`));
    const r = braid(root, "check");
    assert.equal(r.status, 0, `${line}: ${r.stderr}`);
    const { out } = await init(root, t3([alpha]));
    assert.doesNotMatch(out, /Still to fill in|fill in or delete the line/, line);
  }
});

test("every placeholder the packaged template writes is refused by name, alone and inside a command", () => {
  const template = readFileSync(new URL("../.agents/skills/braid/assets/braid-md.md", import.meta.url), "utf8");
  const front: string = frontOf(template);
  // One level of nesting: the merge-gate text holds <pr> and <sha>.
  const found = [...front.matchAll(/<(?:[^<>]|<[^<>]*>)+>/g)];
  assert.ok(found.length > 15, `the template's placeholders: ${found.length}`);
  for (const one of found) {
    let n = 0;
    const only = front.replace(/<(?:[^<>]|<[^<>]*>)+>/g, (text) => (n++ === found.indexOf(one) ? text : "x"));
    const key = [...front.slice(0, one.index).concat(one[0]).matchAll(/^[ \t]*([\w-]+):/gm)].at(-1)?.[1] ?? "";
    const left: string[] = placeholders(only);
    assert.equal(left.length, 1, one[0]);
    assert.ok(left[0]?.split(".").includes(key), `${one[0]}: ${left[0]}`);
    assert.deepEqual(placeholders(`run: make ${one[0]} now`), ["run"], one[0]);
  }
});

test("init: an optional key's placeholder is listed apart from what is still to fill in", async () => {
  const root = repo();
  put(root, "BRAID.md", COMPLETE.replace("models:", 'review-bots: "<optional: review bots>"\nmodels:'));
  const { out } = await init(root, t3([alpha]));
  assert.doesNotMatch(out, /Still to fill in/);
  assert.match(out, /fill in or delete the line[\s\S]*review-bots/);
});

test("a UTF-16 BRAID.md without a BOM is named as not UTF-8, and stays byte for byte", async () => {
  const root = repo();
  const bytes = Buffer.from(COMPLETE, "utf16le");
  put(root, "BRAID.md", bytes);
  mkdirSync(join(root, "braids"));
  const calls: { name: string; arguments: object }[] = [];
  const { out } = await init(root, t3([alpha], calls));
  assert.deepEqual(readFileSync(join(root, "BRAID.md")), bytes);
  assert.match(out, /save it as UTF-8/);
  assert.doesNotMatch(out, /front matter|Still to fill in/);
  assert.deepEqual(calls, []);
  assert.match(braid(root, "check").stderr, /^BRAID\.md: not UTF-8 text; save BRAID\.md as UTF-8$/m);
});

test("braid autonomy <preset> shows a preset before any braid exists", () => {
  const root = repo();
  const shown = braid(root, "autonomy", "steady");
  assert.equal(shown.status, 0, shown.stderr);
  assert.match(shown.stdout, /^Preset: steady\nText from: shipped with braid\n\n---\nname: steady\n/);
  const unknown = braid(root, "autonomy", "bold");
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /no autonomy preset bold; available here: careful, steady, free/);
});
