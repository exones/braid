import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { usageCommand } = await load("../dist/commands/usage.js");
const { parseSince, threadOf } = await load("../dist/usage/transcripts.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-usage-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

// The tests never open the real T3 database: this path does not exist, so `auto` falls back to the transcripts.
const NO_T3 = join(scratch, "no-such-t3.sqlite");
const NOW = new Date("2026-12-03T12:00:00.000Z");
const T3_ID = "11111111-2222-3333-4444-555555555555";
const iso = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();

const call = (id: string, minutesAgo: number, input: number, read: number, write: number, output: number) => ({
  type: "assistant",
  timestamp: iso(minutesAgo),
  message: { id, model: "claude-test-1", usage: { input_tokens: input, cache_read_input_tokens: read, cache_creation_input_tokens: write, output_tokens: output } },
});
const user = (text: string) => ({ type: "user", timestamp: iso(500), message: { role: "user", content: [{ type: "text", text }] } });
const write = (file: string, rows: object[], mtime = NOW) => {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`);
  utimesSync(file, mtime, mtime);
};

const config = join(scratch, "config");
const proj = join(config, "projects", "proj-a");
// light: a T3 thread id, a duplicated message id and a subagent file.
write(join(proj, "light.jsonl"), [user(`You are the worker, thread ${T3_ID}`), call("m1", 30, 100, 1000, 0, 10), call("m1", 30, 100, 1000, 0, 20), call("m2", 20, 100, 1000, 0, 10)]);
write(join(proj, "light", "subagents", "agent-1.jsonl"), [call("s1", 10, 50, 0, 0, 5)]);
// heavy: over 300k, a braid id in the first message.
write(join(proj, "heavy.jsonl"), [user("Work on braid 0042/B please"), call("h1", 60, 10, 200_000, 50_000, 100), call("h2", 5, 10, 320_000, 1000, 100)]);
// unknown thread; one call outside the window.
write(join(proj, "mystery.jsonl"), [user("hello"), call("u1", 3000, 5, 5, 5, 5), call("u2", 15, 5, 5, 5, 5)]);
// old file: mtime before --since, so it is skipped though its timestamps say otherwise.
write(join(proj, "old.jsonl"), [call("o1", 10, 1, 1, 1, 1)], new Date(NOW.getTime() - 3 * 86_400_000));

const run = (args: string[]) => usageCommand(args, { configDir: config, now: NOW, t3Db: NO_T3 });

test("one line per session, heaviest first, the old file skipped, the total line last", async () => {
  const out = await run([]);
  assert.equal(out.code, 0);
  const lines = out.stdout.trimEnd().split("\n");
  assert.equal(lines[0], "source: Claude Code transcripts");
  assert.equal(out.stderr, "T3 usage unavailable: database file not found\n");
  assert.equal(lines.length, 6); // source, header, 3 sessions, total
  assert.match(lines[2], /^! .*context now 321k max 321k.*braid 0042\/B \(proj-a\)/);
  assert.ok(lines[3].endsWith(`${T3_ID} (proj-a)`));
  assert.match(lines[4], /unknown \(proj-a\)/);
  assert.match(lines[5], /^total: 3 sessions, 6 calls, in 275 read 522k write 51k out \d+/);
  assert.match(lines[5], /16\.7% of calls made while the context was over 300k/);
  assert.ok(!out.stdout.includes("old"));
});

test("a duplicated message id counts once, a subagent file counts toward its session", async () => {
  const json = JSON.parse((await run(["--json"])).stdout);
  const light = json.sessions.find((s: any) => s.session === "light");
  // m1 (last line: output 20), m2, and the subagent's s1.
  assert.equal(light.calls, 3);
  assert.deepEqual(light.tokens, { input: 250, cacheRead: 2000, cacheWrite: 0, output: 35 });
  assert.equal(light.thread, T3_ID);
  assert.equal(light.contextNow, 50); // the subagent call is the last in time
  assert.equal(light.contextMax, 1100);
  assert.equal(light.heavy, false);
});

test("--json marks the heavy session and gives the shares", async () => {
  const json = JSON.parse((await run(["--json"])).stdout);
  assert.deepEqual(json.sessions.map((s: any) => s.session), ["heavy", "light", "mystery"]);
  assert.equal(json.sessions[0].heavy, true);
  assert.equal(json.sessions.find((s: any) => s.session === "mystery").thread, "unknown");
  assert.equal(json.sessions.find((s: any) => s.session === "mystery").calls, 1);
  assert.ok(Math.abs(json.sessions.reduce((n: number, s: any) => n + s.share, 0) - 1) < 1e-9);
  assert.equal(json.total.calls, 6);
});

test("--top limits the lines and --since widens the window", async () => {
  const top = await run(["--top", "1"]);
  assert.match(top.stdout, /\(2 more sessions not shown/);
  const wide = JSON.parse((await run(["--since", "5d", "--json"])).stdout);
  assert.equal(wide.sessions.length, 4); // old.jsonl is read now, and mystery's older call counts
  assert.equal(wide.sessions.find((s: any) => s.session === "mystery").calls, 2);
});

test("bad options are usage errors, an empty window prints a total of zero", async () => {
  await assert.rejects(run(["--since", "soon"]), /usage: braid usage/);
  await assert.rejects(run(["--top", "0"]), /usage: braid usage/);
  const empty = await usageCommand([], { configDir: join(scratch, "nothing"), now: NOW, t3Db: NO_T3 });
  assert.match(empty.stdout, /no sessions with calls/);
  assert.match(empty.stdout, /total: 0 sessions, 0 calls/);
});

test("parseSince and threadOf", () => {
  assert.equal(parseSince("2h", NOW).toISOString(), "2026-12-03T10:00:00.000Z");
  assert.equal(parseSince("1d", NOW).toISOString(), "2026-12-02T12:00:00.000Z");
  assert.equal(parseSince("2026-12-01T00:00:00Z", NOW).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(parseSince("x", NOW), null);
  assert.equal(threadOf("on branch braid/0107-usage"), "braid 0107");
  assert.equal(threadOf(`thread ${T3_ID.toUpperCase()}`), T3_ID);
  assert.equal(threadOf("nothing here"), null);
});

const config2 = join(scratch, "config2");
const proj2 = join(config2, "projects", "proj-b");
const header = (sender: string) => `[T3 Code: the agent in T3 thread "${sender}" sent this message, not the user.]

`;
const SENDER = "thread:delegated-task:fake-sender-1";
// launched sessions: one names a strand, one names nothing; a first message of only tool results; an old main file.
write(join(proj2, "launched-braid.jsonl"), [user(`${header(SENDER)}Act as the worker for 0014/G.`), call("l1", 12, 1, 1, 1, 1)]);
write(join(proj2, "launched-plain.jsonl"), [user(`${header(SENDER)}Please look at the tests.`), call("l2", 11, 1, 1, 1, 1)]);
write(join(proj2, "tool-first.jsonl"), [{ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] } }, user("take braid 0200"), call("t1", 9, 1, 1, 1, 1)]);
const OLD = new Date(NOW.getTime() - 3 * 86_400_000);
const title = (text: string) => ({ type: "custom-title", customTitle: text });
write(join(proj2, "titled.jsonl"), [title("first title"), user("take braid 0400"), call("ti1", 6, 1, 1, 1, 1), title("🧠 braid 0037 coordinator")]);
write(join(proj2, "titled-old.jsonl"), [title("💻 demo 0014/G worker"), user("hello"), call("to1", 3000, 1, 1, 1, 1), title("💻 demo 0014/H worker")], OLD);
write(join(proj2, "titled-old", "subagents", "agent-1.jsonl"), [call("to2", 5, 3, 3, 3, 3)]);
write(join(proj2, "titled-long.jsonl"), [title(`${"x".repeat(100)}`), call("tl1", 4, 1, 1, 1, 1)]);
write(join(proj2, "old-main.jsonl"), [user("run braid 0300"), call("om1", 7, 9, 9, 9, 9)], OLD); // a call inside the window, but the file is older than --since
write(join(proj2, "old-main", "subagents", "agent-1.jsonl"), [call("om2", 8, 2, 2, 2, 2)]);

test("a launched session is named by its braid or strand id, else by who launched it, never by the sender as its own thread", async () => {
  const json = JSON.parse((await usageCommand(["--json"], { configDir: config2, now: NOW, t3Db: NO_T3 })).stdout);
  const thread = (name: string) => json.sessions.find((x: any) => x.session === name).thread;
  assert.equal(thread("launched-braid"), "braid 0014/G");
  assert.equal(thread("launched-plain"), `launched by ${SENDER}`);
});

test("the first user message with text names the session; an old main file still names it, counting nothing", async () => {
  const json = JSON.parse((await usageCommand(["--json"], { configDir: config2, now: NOW, t3Db: NO_T3 })).stdout);
  const find = (name: string) => json.sessions.find((x: any) => x.session === name);
  assert.equal(find("tool-first").thread, "braid 0200");
  const old = find("old-main");
  assert.equal(old.thread, "braid 0300");
  assert.equal(old.calls, 1); // the subagent's call only: the old main file's call is inside the window but must not count
  assert.deepEqual(old.tokens, { input: 2, cacheRead: 2, cacheWrite: 2, output: 2 });
});

test("threadOf: a braid id beats a UUID, the sender header is never searched", () => {
  assert.equal(threadOf(`${header("sender-with-braid 9999")}no id here`), "launched by sender-with-braid 9999");
  assert.equal(threadOf(`braid 0012 and ${T3_ID}`), "braid 0012");
  assert.equal(threadOf("🧠 braid 0037 coordinator"), "braid 0037");
});

test("the latest custom-title wins and beats a braid id in the message, in a recent or an old main file; a long title is cut", async () => {
  const json = JSON.parse((await usageCommand(["--json"], { configDir: config2, now: NOW, t3Db: NO_T3 })).stdout);
  const find = (name: string) => json.sessions.find((x: any) => x.session === name);
  assert.equal(find("titled").thread, "🧠 braid 0037 coordinator"); // not the first title, not braid 0400
  assert.equal(find("titled-old").thread, "💻 demo 0014/H worker");
  assert.equal(find("titled-old").calls, 1);
  assert.equal(find("titled-long").thread.length, 60);
  assert.ok(find("titled-long").thread.endsWith("…"));
});

test("a strand letter must be uppercase and stand alone: dates and url paths are not braid ids", () => {
  assert.equal(threadOf("see 2026/a and http://host/1234/a"), null);
  assert.equal(threadOf("open http://host/1234/A now"), null);
  assert.equal(threadOf("Act as the worker for 0014/G."), "braid 0014/G");
  assert.equal(threadOf("Braid 0012 please"), "braid 0012");
});
