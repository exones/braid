// Runs `accept` of the build named by DONE_JS on the same scenarios of test/done.test.ts and prints what it said and what it recorded (0152/F).
//   DONE_JS=<dist>/commands/done.js node run/accept-old-new.mts out.json
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { git, resetGithubMemory, scratch, world } from "../../../../test/support/done-fixtures.ts";

const { acceptCommand } = (await import(pathToFileURL(process.env["DONE_JS"] as string).href)) as { acceptCommand: (r: string, a: string[], o: object) => Promise<string> };
const norm = (s: string) => s.split(scratch).join("<S>").replaceAll("\\", "/").split(scratch.replaceAll("\\", "/")).join("<S>");
// A commit id holds a time, so two worlds built apart have different ids: the head is named `<head>`, and the record is compared by its files' text, paths and the log's subjects.
const record = (w: ReturnType<typeof world>) => {
  const head = w.headOf("braid/0002-story");
  const files = git(w.root, "--git-dir", w.remote, "ls-tree", "-r", "--name-only", "braid-requests").split("\n").filter(Boolean);
  const text = Object.fromEntries(files.map((f) => [f, git(w.root, "--git-dir", w.remote, "show", `braid-requests:${f}`).split(head).join("<head>").replace(/"at": "[^"]*"/g, "\"at\": \"<time>\"")]));
  const log = git(w.root, "--git-dir", w.remote, "log", "--format=%s", "braid-requests");
  return { files, text, log };
};
const out: unknown[] = [];
async function step(name: string, w: ReturnType<typeof world>, args: string[], reject = false) {
  resetGithubMemory();
  let said: string;
  try {
    said = await acceptCommand(w.root, args, w.opts);
  } catch (e) {
    said = `ERROR ${(e as Error).message}`;
  }
  const head = w.headOf("braid/0002-story");
  const hide = (t: string) => t.split(head).join("<head>");
  out.push({ name, said: hide(norm(said)), merges: JSON.parse(hide(JSON.stringify(w.merges))), record: record(w) });
}
{
  const w = world();
  const head = w.headOf("braid/0002-story");
  await step("accept at head", w, ["0002", "--head", head, "--review", "https://x/6#c", "--thread", "mcp:launch:abcdef0123"]);
  await step("again", w, ["0002", "--head", head]);
  await step("without head", w, ["0002"]);
  await step("merge", w, ["0002", "--head", head.slice(0, 7), "--merge"]);
  await step("done", w, ["0002"]);
}
{
  const w = world();
  const head = w.headOf("braid/0002-story");
  await step("merge at once", w, ["0002", "--head", head, "--merge"]);
}
writeFileSync(process.argv[2] as string, JSON.stringify(out, null, 1));
process.exit(0);
