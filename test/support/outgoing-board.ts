// A board process of its own, which the kill tests of 0204/A stop: the real board over the repository `argv[2]`, with a fake `t3` and `gh`.
// It takes its git settings and its empty home from the environment of the test. `argv[3]` holds what the fake `t3` was sent (`sent.log`),
// and `t3.mode`: `before` or `after` makes a send hang before or after it is delivered.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Board: any = await import(new URL("../../dist/commands/board.js", import.meta.url).href);
const [root = "", dir = ""] = process.argv.slice(2);
const mode = join(dir, "t3.mode");
const ok = (data: unknown) => Promise.resolve({ status: 0, stdout: JSON.stringify(data), stderr: "" });
const t3 = (_root: string, args: readonly string[]) => {
  if (args[1] !== "send") {
    return ok(args[1] === "list" ? [] : { thread: { status: "completed" } });
  }
  const hang = existsSync(mode) ? readFileSync(mode, "utf8") : "";
  if (hang !== "before") {
    appendFileSync(join(dir, "sent.log"), `${args[2]} ${args[3]}\n`);
  }
  if (hang !== "") {
    writeFileSync(join(dir, "t3.at"), "");
    return new Promise(() => {});
  }
  return ok({});
};
const src = Board.repoSources(root, () => ok([]), t3, undefined, undefined, undefined, undefined, { waits: [200] });
const started = await Board.startBoardWith(src, join(dir, "no-web"));
process.stdout.write(`${JSON.stringify({ url: started.url, token: started.token })}\n`);
