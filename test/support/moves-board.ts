// A board process of its own, which the kill tests of 0204/C stop: the real board over the repository `argv[2]` with the agents of
// `fakeT3` and its hold texts. `argv[3]` holds what they were sent (`sent.log`), and `t3.mode`: `before` or `after` makes a send hang there; with a file `no-pause` it sends no hold texts.
import { appendFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fakeT3 } from "./moves-t3.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Board: any = await import(new URL("../../dist/commands/board.js", import.meta.url).href);
const { steerer }: any = await import(new URL("../../dist/board/steerer.js", import.meta.url).href);
const [root = "", dir = ""] = process.argv.slice(2);
const sent = { push: (m: { thread: string; text: string }) => void appendFileSync(join(dir, "sent.log"), `${JSON.stringify([m.thread, m.text])}\n`) };
const t3 = fakeT3(sent as any, (when) => {
  const mode = join(dir, "t3.mode");
  if (!existsSync(mode) || readFileSync(mode, "utf8") !== when) {
    return null;
  }
  writeFileSync(join(dir, "t3.at"), "");
  return new Promise(() => {});
});
const src = Board.repoSources(root, () => Promise.resolve({ status: 0, stdout: "[]", stderr: "" }), t3.run, undefined, undefined, undefined, undefined, { waits: [200] });
const steer = existsSync(join(dir, "no-pause")) ? null : steerer({ t3: t3.run, caches: mkdtempSync(join(dir, "caches-")), home: mkdtempSync(join(dir, "home-")), warn: () => {} });
if (steer !== null) {
  src.steered(() => steer.poke());
}
const started = await Board.startBoardWith(Object.assign(src, { act: (good: any) => steer?.observe({ name: "proj", root, repo: "proj", folder: () => root }, good) }), join(dir, "no-web"));
process.stdout.write(`${JSON.stringify({ url: started.url, token: started.token })}\n`);
