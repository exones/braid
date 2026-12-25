// Takes one behaviour of 0097/E out of a checkout of its head, so that the test of it can be seen to fail:
// `node undo.mjs <variant> <checkout>`. Each replacement must match exactly once, else nothing is run.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BOARD = "src/commands/board.ts";

const VARIANTS = {
  // Box 1: a page waits for each project's first read again.
  "first-read": [[BOARD, /await Promise\.all\(chosen\.map\(\(\[, f\]\) => \(fresh && .*\? f\.ready\(true\) : f\.seeded\)\)\);/, "await Promise.all(chosen.map(([, f]) => f.ready(fresh)));"]],
  // Box 4, backlog: the command reads T3 by the command line again, as before.
  backlog: [
    ["src/board/held-moves.ts", "import { runT3, type T3, type T3Runner }", "import { readT3, runT3, type T3, type T3Runner }"],
    ["src/board/held-moves.ts", 'import { defaultSignIn, readSnapshot } from "../t3/read.js";', ""],
    ["src/board/held-moves.ts", "await readSnapshot(root, { run, signIn: defaultSignIn(o.signIn, o.t3) });", "await readT3(root, { run });"],
  ],
  // Box 4, no synchronous git, and box 6: the writing actions run on the board's thread again, as before.
  actions: [
    [BOARD, 'import { threadedAction, type ThreadedName } from "../board/action-thread.js";', ""],
    [BOARD, 'import { recordsFor } from "../board/holding.js";', 'import { goAction, holdAction, recordsFor } from "../board/holding.js";\nimport { laneMoveActions } from "../board/lane-moves.js";\nimport { autonomyAction, closeAction } from "./programme.js";'],
    [BOARD, /  const threaded = \(names: readonly ThreadedName\[\]\)[^\n]*\n/, ""],
    [BOARD, /\.\.\.threaded\(\[[^\]]*\]\)/, "resume: resumeAction(root), hold: holdAction(root), close: closeAction(root), autonomy: autonomyAction(root), go: goAction(root, t3, () => lastT3), ...laneMoveActions(root, {}, { t3, snapshot: () => lastT3 })"],
  ],
  // Box 5: the first read lists no subagents.
  child: [["src/board/t3-mcp.ts", "includeSubagents: !settled && !childrenSeen", "includeSubagents: false"]],
  // The answer's reply waits for the send again.
  reply: [
    [BOARD, "import { retryWakes, startPageWake, steps, waker,", "import { retryWakes, wakePageAnswer, steps, waker,"],
    [BOARD, /    const wake = startPageWake\([\s\S]*?const told = asked === "telling"[^\n]*\n/, '    const sent = await wakePageAnswer(t3, root, r, now(), archivedBy(states, root, t3), read());\n    const told = { woken: sent.woken, wake: sent.why };\n'],
  ],
  // A refresh doesn't know that the same answer is being sent.
  guard: [["src/board/wake.ts", "  const busy = sending.get(key);\n", "  const busy = Date.now() < 0 ? sending.get(key) : undefined;\n"]],
  // The answer is marked as sent before the send, so a stopped board leaves nothing owed.
  mark: [["src/board/wake.ts", "      starting?.();\n      const out: T3Result", "      starting?.();\n      await mark();\n      const out: T3Result"]],
  // A send that throws isn't recorded as not delivered.
  catch: [["src/board/wake.ts", /, \{ sent, check, about: r\.code \}\)\.catch\(\(error: unknown\) => \([^\n]*\)\);/, ", { sent, check, about: r.code });"]],
};

// A send still telling the thread reads "sent" again.
VARIANTS.word = [["src/board/sends.ts", '(s.telling === true ? "recorded" : "sent")', '(s.telling === true ? "sent" : "sent")']];

const [variant, checkout] = process.argv.slice(2);
for (const [file, from, to] of VARIANTS[variant]) {
  const path = join(checkout, file);
  const text = readFileSync(path, "utf8");
  const found = typeof from === "string" ? text.split(from).length - 1 : [...text.matchAll(new RegExp(from, "g"))].length;
  if (found !== 1) {
    throw new Error(`${variant}: ${String(from)} matches ${found} times in ${file}`);
  }
  writeFileSync(path, text.replace(from, () => to));
}
console.log(`${variant}: undone`);
