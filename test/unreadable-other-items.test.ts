import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load, repo, src, startCommand } from "./support/start-fixtures.ts";

// 0153: a command about one braid or strand carries on when another item's brief can't be read (one warning line on stderr),
// and fails with the reason when the item it acts on can't be read, also when a branch holds a readable copy of it.
// Fixture repositories only.

const { statusCommand } = (await load("../../dist/commands/coordinate.js")) as { statusCommand: (root: string, args: string[], src: object) => Promise<string> };
const { editItem } = (await load("../../dist/commands/edit.js")) as { editItem: (root: string, args: string[]) => unknown };
const { viewItem } = (await load("../../dist/commands/braids.js")) as { viewItem: (root: string, id: string) => string };
const { autonomyCommand } = (await load("../../dist/commands/autonomy.js")) as { autonomyCommand: (root: string, args: string[]) => string };
const { launchCommand } = (await load("../../dist/commands/launch.js")) as { launchCommand: (root: string, args: string[], opts: object) => Promise<unknown> };
const { acceptCommand } = (await load("../../dist/commands/done.js")) as { acceptCommand: (root: string, args: string[], opts: object) => Promise<string> };
const { askCommand } = (await load("../../dist/commands/requests.js")) as { askCommand: (root: string, args: string[], opts: object) => string };
const { resetUnreadableWarnings } = (await load("../../dist/braids/store.js")) as { resetUnreadableWarnings: () => void };
const { checkBraids } = (await load("../../dist/braids/check.js")) as { checkBraids: (root: string) => { errors: string[] } };

const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: bad ${id}\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const REASON = /status must be one of/;

/** Braid 0002 reads, its strand 0002/A has an unknown status; with `self`, the braid's own brief is unknown too. */
function badBraid(root: string, self = false): void {
  const dir = join(root, "braids", "0002-bad");
  mkdirSync(join(dir, "A-strand"), { recursive: true });
  writeFileSync(join(dir, "brief.md"), brief("0002", self ? "In Review" : "To Do"));
  writeFileSync(join(dir, "A-strand", "brief.md"), brief("0002/A", "In Review"));
}

async function quietly<T>(body: () => Promise<T> | T): Promise<{ result: T; stderr: string }> {
  resetUnreadableWarnings();
  const write = process.stderr.write.bind(process.stderr);
  let stderr = "";
  process.stderr.write = ((chunk: string | Uint8Array) => ((stderr += String(chunk)), true)) as typeof process.stderr.write;
  try {
    return { result: await body(), stderr };
  } finally {
    process.stderr.write = write;
  }
}

test("status and start of a readable braid work while another braid's strand can't be read", async () => {
  const r = repo();
  badBraid(r.root);
  const { result, stderr } = await quietly(() => statusCommand(r.root, ["0001"], src()));
  assert.match(result, /^0001 /m);
  assert.doesNotMatch(result, /not ready: braid check/);
  assert.match(stderr, /warning: 1 item can't be read .*0002-bad\/A-strand.*run braid check/);
  const started = await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  assert.match(started, /0001\/A/);
  assert.equal(checkBraids(r.root).errors.length, 1, "braid check still reports it");
});

test("commands on the unreadable strand itself fail with its reason", async () => {
  const r = repo();
  badBraid(r.root);
  await quietly(async () => {
    await assert.rejects(startCommand(r.root, ["0002/A", "--force"], src(), r.env), REASON);
    await assert.rejects(launchCommand(r.root, ["0002/A", "--role", "worker", "--thread", "t1"], { src: src() }), REASON);
    assert.throws(() => editItem(r.root, ["0002/A", "--status", "To Do"]), REASON);
    assert.throws(() => viewItem(r.root, "0002/A"), REASON);
    await assert.rejects(acceptCommand(r.root, ["0002/A", "--merge"], src()), REASON);
  });
});

test("commands on a braid whose own brief can't be read fail with its reason", async () => {
  const r = repo();
  badBraid(r.root, true);
  await quietly(async () => {
    assert.throws(() => autonomyCommand(r.root, ["0002"]), REASON);
    assert.throws(() => viewItem(r.root, "0002"), REASON);
    assert.throws(() => editItem(r.root, ["0002", "--status", "To Do"]), REASON);
    assert.match(await statusCommand(r.root, ["0002"], src()), REASON);
  });
});

test("an item unreadable in the working tree is not read from a branch copy", async () => {
  const r = repo();
  // A readable copy of braid 0002 on its braid branch; the working tree's copy is the broken one.
  git(r.root, "checkout", "-q", "-b", "braid/0002-bad");
  mkdirSync(join(r.root, "braids", "0002-bad"), { recursive: true });
  writeFileSync(join(r.root, "braids", "0002-bad", "brief.md"), brief("0002", "To Do"));
  git(r.root, "add", "-A");
  git(r.root, "commit", "-q", "-m", "braid 0002");
  git(r.root, "checkout", "-q", "main");
  badBraid(r.root, true);
  await quietly(() => {
    assert.throws(() => viewItem(r.root, "0002"), REASON);
    assert.throws(() => autonomyCommand(r.root, ["0002"]), REASON);
  });
});

test("launch, ask and accept of a readable braid go on beside an unreadable strand, with the one warning", async () => {
  const r = repo();
  badBraid(r.root);
  process.env.BRAID_WORKTREES_DIR = r.wt;
  const warning = /warning: 1 item can't be read .*0002-bad\/A-strand.*run braid check/;
  const launched = await quietly(() => launchCommand(r.root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:aaaaaaaa11111111", "--child", "mcp:launch:bbbbbbbb22222222"], { src: src() }));
  assert.match(launched.stderr, warning);
  assert.match(JSON.stringify(launched.result), /0001\/B/);
  const asked = await quietly(() => askCommand(r.root, ["--context", "Why.", "0001/B", "Which name?", "--thread", "mcp:launch:bbbbbbbb22222222"], {}));
  assert.match(asked.stderr, warning);
  assert.match(asked.result, /0001\/B: question request opened/);
  const accepted = await quietly(() => acceptCommand(r.root, ["0001/B"], src()).then(() => "accepted", (e: Error) => e.message));
  assert.match(accepted.stderr, warning);
  assert.doesNotMatch(String(accepted.result), /status must be one of|0002/, "refused, if at all, for a reason of its own");
});
