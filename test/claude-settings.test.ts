import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { readClaudeWaitSettings, waitWarnings, claudeWaitWarnings, usesClaude } = await load("../dist/braids/claude-settings.js");
const { toBoard } = await load("../dist/board/model.js");
const { combine } = await load("../dist/board/combined.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-claude-settings-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

/** A temp project, home and config dir; nothing here is the real ~/.claude. */
function world(models = "  coordinator: Claude_Everix / claude-opus-5-5 / effort=medium") {
  const dir = mkdtempSync(join(scratch, "w-"));
  const root = join(dir, "project");
  const home = join(dir, "home");
  mkdirSync(join(root, ".claude"), { recursive: true });
  mkdirSync(join(home, ".claude"), { recursive: true });
  writeFileSync(join(root, "BRAID.md"), `---\nmodels:\n${models}\n---\n`);
  const put = (path: string, body: unknown) => writeFileSync(path, typeof body === "string" ? body : JSON.stringify(body));
  return { dir, root, home, local: join(root, ".claude", "settings.local.json"), shared: join(root, ".claude", "settings.json"), user: join(home, ".claude", "settings.json"), put };
}
const read = (w: any, env: Record<string, string> = {}) => readClaudeWaitSettings(w.root, env, w.home);

test("with nothing set both values are Claude Code's defaults", () => {
  const s = read(world());
  assert.deepEqual([s.bashMaxTimeoutMs.value, s.bashMaxTimeoutMs.source, s.subagentCacheTtl.value, s.subagentCacheTtl.source], [600000, "default", "5m", "default"]);
  assert.deepEqual(s.notes, []);
});

test("project local beats shared project beats user, per setting", () => {
  const w = world();
  w.put(w.user, { env: { BASH_MAX_TIMEOUT_MS: "100" }, subagentPromptCacheTtl: "5m" });
  assert.equal(read(w).bashMaxTimeoutMs.source, w.user);
  w.put(w.shared, { env: { BASH_MAX_TIMEOUT_MS: "200" }, subagentPromptCacheTtl: "1h" });
  assert.deepEqual([read(w).bashMaxTimeoutMs.value, read(w).bashMaxTimeoutMs.source, read(w).subagentCacheTtl.source], [200, w.shared, w.shared]);
  w.put(w.local, { env: { BASH_MAX_TIMEOUT_MS: 300 } });
  const s = read(w);
  assert.deepEqual([s.bashMaxTimeoutMs.value, s.bashMaxTimeoutMs.source], [300, w.local]);
  assert.equal(s.subagentCacheTtl.source, w.shared, "the local file sets no TTL key, so the next file does");
});

test("a settings env block replaces the process env (as Claude Code's docs say); the process env beats the default", () => {
  const w = world();
  assert.deepEqual([read(w, { BASH_MAX_TIMEOUT_MS: "900000" }).bashMaxTimeoutMs.value, read(w, { BASH_MAX_TIMEOUT_MS: "900000" }).bashMaxTimeoutMs.source], [900000, "env"]);
  w.put(w.user, { env: { BASH_MAX_TIMEOUT_MS: "1800000" } });
  const s = read(w, { BASH_MAX_TIMEOUT_MS: "900000" });
  assert.deepEqual([s.bashMaxTimeoutMs.value, s.bashMaxTimeoutMs.source], [1800000, w.user]);
});

test("the TTL variable beats the subagentPromptCacheTtl key, from the process env or a settings env block", () => {
  const w = world();
  w.put(w.user, { subagentPromptCacheTtl: "1h" });
  assert.deepEqual([read(w, { CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL: "5m" }).subagentCacheTtl.value, read(w, { CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL: "5m" }).subagentCacheTtl.source], ["5m", "env"]);
  w.put(w.shared, { env: { CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL: "5m" } });
  assert.deepEqual([read(w).subagentCacheTtl.value, read(w).subagentCacheTtl.source], ["5m", w.shared]);
  const v = world();
  v.put(v.user, { subagentPromptCacheTtl: "1h" });
  const bad = read(v, { CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL: "weekly" });
  assert.match(bad.notes[0], /not 5m or 1h/);
  assert.deepEqual([bad.subagentCacheTtl.value, bad.subagentCacheTtl.source], ["1h", v.user], "an invalid variable falls through to the key");
});

test("CLAUDE_CONFIG_DIR replaces ~/.claude for the user file", () => {
  const w = world();
  const other = join(w.dir, "elsewhere");
  mkdirSync(other);
  w.put(w.user, { env: { BASH_MAX_TIMEOUT_MS: "111" } });
  w.put(join(other, "settings.json"), { env: { BASH_MAX_TIMEOUT_MS: "222" } });
  const s = read(w, { CLAUDE_CONFIG_DIR: other });
  assert.deepEqual([s.bashMaxTimeoutMs.value, s.bashMaxTimeoutMs.source], [222, join(other, "settings.json")]);
});

test("a missing file is skipped; invalid JSON, a non-object file and a non-object env give a quiet note", () => {
  const w = world();
  assert.deepEqual(read(w).notes, []);
  w.put(w.local, "{ not json");
  w.put(w.shared, "[1]");
  w.put(w.user, { env: "oops", subagentPromptCacheTtl: "1h" });
  const s = read(w);
  assert.equal(s.notes.length, 3);
  assert.match(s.notes[0], /invalid JSON/);
  assert.match(s.notes[1], /not a JSON object/);
  assert.match(s.notes[2], /env is not an object/);
  assert.equal(s.subagentCacheTtl.value, "1h", "the rest of that file still counts");
  assert.equal(s.bashMaxTimeoutMs.source, "default");
  assert.match(waitWarnings(s)[0], /invalid JSON/, "the note rides in the warning text");
});

test("a value that is not usable is ignored with a note", () => {
  const w = world();
  const s = read(w, { BASH_MAX_TIMEOUT_MS: "soon" });
  assert.equal(s.bashMaxTimeoutMs.source, "default");
  assert.match(s.notes[0], /not a number/);
});

test("the warning names the setting, value, source, what to set and why; nothing when both are fine", () => {
  const w = world();
  const text = waitWarnings(read(w));
  assert.equal(text.length, 2);
  assert.match(text[0], /BASH_MAX_TIMEOUT_MS is 600000 \(default\).*1800000.*settings\.json.*Why: .*background/);
  assert.match(text[1], /subagentPromptCacheTtl is 5m \(default\).*"1h".*Why: .*re-caches/);
  w.put(w.user, { env: { BASH_MAX_TIMEOUT_MS: "1800000" }, subagentPromptCacheTtl: "1h" });
  assert.deepEqual(waitWarnings(read(w)), []);
  w.put(w.user, { env: { BASH_MAX_TIMEOUT_MS: "3600000" }, subagentPromptCacheTtl: "1h" });
  assert.deepEqual(waitWarnings(read(w)), [], "more than needed is fine");
  w.put(w.user, { env: { BASH_MAX_TIMEOUT_MS: "1800000" }, subagentPromptCacheTtl: "5m" });
  assert.equal(waitWarnings(read(w)).length, 1);
});

test("only a project with a Claude provider in models is warned", () => {
  const claude = world();
  assert.equal(claudeWaitWarnings(claude.root, {}, claude.home).length, 2);
  const byModel = world("  worker: someinstance / Claude-Opus-5 / effort=high");
  assert.equal(usesClaude(byModel.root), true);
  const none = world("  coordinator: codex / gpt-6 / effort=low\n  reviewer: cursor / grok-4.6 / effort=high");
  assert.equal(usesClaude(none.root), false);
  assert.deepEqual(claudeWaitWarnings(none.root, {}, none.home), []);
  assert.deepEqual(claudeWaitWarnings(join(none.dir, "no-such-project"), {}, none.home), []);
});

test("the board model and the combined board carry the warnings, and the project stays ready", () => {
  const board = toBoard("r", [], { status: { state: "ok" }, prs: [] } as any, undefined, undefined, undefined, undefined, [], null, ["a warning"]);
  assert.deepEqual(board.warnings, ["a warning"]);
  assert.deepEqual(board.problems, []);
  const all = combine([{ name: "p", repo: "r", board, readAt: 0, failure: null, problems: [] }], false, [], 0);
  assert.deepEqual(all.projects[0].warnings, ["a warning"]);
  assert.deepEqual(toBoard("r", [], { status: { state: "ok" }, prs: [] } as any).warnings, []);
});
