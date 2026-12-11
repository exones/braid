import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { load, repo, src, startCommand } from "./support/start-fixtures.ts";

// 0153: a command about one braid or strand carries on when another item's brief can't be read (one warning line on stderr),
// and still fails when the item it acts on can't be read. Fixture repositories only.

const { statusCommand } = (await load("../../dist/commands/coordinate.js")) as { statusCommand: (root: string, args: string[], src: object) => Promise<string> };
const { checkBraids } = (await load("../../dist/braids/check.js")) as { checkBraids: (root: string) => { errors: string[] } };

function badBraid(root: string): void {
  const dir = join(root, "braids", "0002-bad");
  mkdirSync(join(dir, "A-strand"), { recursive: true });
  const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: bad ${id}\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
  writeFileSync(join(dir, "brief.md"), brief("0002", "To Do"));
  writeFileSync(join(dir, "A-strand", "brief.md"), brief("0002/A", "In Review"));
}

async function quietly<T>(body: () => Promise<T>): Promise<{ result: T; stderr: string }> {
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
});

test("a command on the unreadable item itself still fails, and braid check still reports it", async () => {
  const r = repo();
  badBraid(r.root);
  await assert.rejects(startCommand(r.root, ["0002/A", "--force"], src(), r.env), /status must be one of/);
  writeFileSync(join(r.root, "braids", "0002-bad", "brief.md"), "no front matter\n");
  const out = await statusCommand(r.root, ["0002"], src());
  assert.match(out, /braid status: .*front matter|braid status: /);
  assert.match(out, /not ready: braid check reports/);
  assert.ok(checkBraids(r.root).errors.some((e) => e.includes("0002-bad/A-strand/brief.md")));
});
