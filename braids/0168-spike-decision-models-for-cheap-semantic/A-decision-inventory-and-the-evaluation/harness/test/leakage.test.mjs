import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildContext, LeakageError } from "../lib/context.mjs";
import { makeGit } from "../lib/gitctx.mjs";

// a throwaway repository with a past (before the decision) and a future (after it) of the same files
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "braid-harness-leak-"));
const sh = (args, date) => execFileSync("git", args, { cwd: dir, env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test", ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) }, encoding: "utf8" }).trim();
const put = (p, t) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), t); };
const preset = (t) => `const free = \`---\nname: free\n---\n${t}\n\`;`;
sh(["init", "-q", "-b", "main"]);
put("braids/0001-demo/brief.md", "---\nautonomy: free\n---\n## Goal\n\nOLD GOAL: ship the demo.\n\n## Autonomy\n\nOLD LINES: security always ask.\n");
put(".agents/skills/braid/references/stop-cases.md", "# Stop cases\nOLD POLICY\n");
put("src/braids/presets.ts", preset("OLD PRESET"));
put("braids/0001-demo/log-2026-01-05-x.md", "## 2026-01-05 10:00Z\n\nDecided: OLD DECISION, because it was cheap.\n\n## 2026-03-02 10:00Z\n\nDecided: LATER DECISION LEAK, because it came after.\n");
sh(["add", "-A"]); sh(["commit", "-q", "-m", "past"], "2026-01-10T10:00:00Z");
put("braids/0001-demo/brief.md", "---\nautonomy: free\n---\n## Goal\n\nLATER LEAKED GOAL.\n");
put(".agents/skills/braid/references/stop-cases.md", "# Stop cases\nLEAKED POLICY\n");
sh(["add", "-A"]); sh(["commit", "-q", "-m", "future"], "2026-03-01T10:00:00Z");
sh(["branch", "pm"], undefined);

const req = (code, at, extra = {}) => ({ code, item: "0001", kind: "decision", text: `title ${code}`, context: "ctx", options: ["x", "y"], by: "coordinator", to: "pm", events: [{ event: "opened", at }], ...extra });
const answered = (code, openedAt, at, text) => req(code, openedAt, { events: [{ event: "opened", at: openedAt }, { event: "answered", at, by: "pm", text }] });
const TS = "2026-02-01T12:00:00.000Z";
const target = req("q-target", "2026-02-01T11:00:00.000Z", { events: [{ event: "opened", at: "2026-02-01T11:00:00.000Z" }, { event: "forwarded", at: TS, by: "pm", text: "OWN FORWARD LEAK" }, { event: "answered", at: "2026-02-02T09:00:00.000Z", by: "user", text: "OWN ANSWER LEAK" }] });
const requests = [
  answered("q-early", "2026-01-12T09:00:00.000Z", "2026-01-12T09:30:00.000Z", "EARLY ANSWER"),
  answered("q-late", "2026-01-30T09:00:00.000Z", "2026-03-02T09:00:00.000Z", "LATER ANSWER LEAK"), // opened before, answered after the decision
  target,
];
const c = { id: "R:q-target", class: "R", request: target, decisionAt: TS };
const env = () => ({ git: makeGit({ cwd: dir, mainRef: "main", pmRef: "pm" }), requests, planAt: () => null });

test("the builder holds only what existed before the decision, at every level", () => {
  for (const level of ["A", "B", "C", "D", "E", "F"]) {
    const ctx = buildContext(c, level, env());
    assert.ok(ctx.tokens > 0);
    for (const bad of ["LATER LEAKED GOAL", "LEAKED POLICY", "LATER ANSWER LEAK", "OWN ANSWER LEAK", "OWN FORWARD LEAK", "LATER DECISION LEAK"]) assert.ok(!ctx.text.includes(bad), `${level} holds ${bad}`);
    for (const p of ctx.parts) assert.ok(new Date(p.date) <= new Date(TS), `${level}: ${p.id} dated ${p.date}`);
  }
  const f = buildContext(c, "F", env());
  for (const good of ["OLD GOAL", "OLD POLICY", "OLD PRESET", "OLD LINES", "EARLY ANSWER", "OLD DECISION"]) assert.ok(f.text.includes(good), `F lacks ${good}`);
  assert.ok(!f.text.includes("q-late"), "a request answered after the decision is not history");
});

test("the leakage check fails when a reader returns a record dated after the decision", () => {
  const e = env();
  const real = e.git.briefAt;
  e.git.briefAt = (item) => real(item, "2026-12-31T00:00:00Z"); // a deliberately leaky reader: ignores the decision time
  assert.throws(() => buildContext(c, "B", e), LeakageError);
});

test("a mandatory part that did not exist yet is named missing, never dropped", () => {
  const early = { ...c, decisionAt: "2025-12-01T00:00:00.000Z", request: { ...target, events: [{ event: "opened", at: "2025-11-30T00:00:00.000Z" }] } };
  const ctx = buildContext(early, "C", env());
  assert.equal(ctx.complete, false);
  assert.ok(ctx.missing.some((m) => m.part === "objective" && m.status === "unavailable" && m.mandatory));
  assert.ok(ctx.missing.some((m) => m.part === "stop-cases" && m.mandatory));
});

test("a request's own events never reach level A", () => {
  const ctx = buildContext(c, "A", env());
  assert.ok(!ctx.text.includes("OWN"));
  assert.deepEqual(ctx.parts.map((p) => p.id), ["spec", "request"]);
});

test("cleanup", () => { fs.rmSync(dir, { recursive: true, force: true }); });
