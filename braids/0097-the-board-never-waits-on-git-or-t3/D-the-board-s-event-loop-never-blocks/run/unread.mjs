// What a refused `thread show` becomes in the board's command-line read: node unread.mjs <dist folder>. Only a fake runner; no t3.
import { mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, resolve } from "node:path"; import { pathToFileURL } from "node:url"; import { execFileSync } from "node:child_process";
const { readT3 } = await import(pathToFileURL(join(resolve(process.argv[2]), "board/t3.js")).href);
const root = mkdtempSync(join(tmpdir(), "braid-unread-")); execFileSync("git", ["init", "-q", root]);
const NO = { status: 1, stdout: "", stderr: "Thread x is no longer available" }, REFUSED = { status: 1, stdout: "", stderr: "T3 refused: internal error" };
const RUNS = { status: 0, stdout: JSON.stringify({ thread: { status: "running" } }), stderr: "" };
const T0 = Date.parse("2026-12-23T10:00:00Z");
async function reads(name, steps) {
  console.log(name);
  let at = 0;
  for (const [min, recorded, answer] of steps) {
    at = min; let shows = 0;
    const run = async (_r, a) => (a[1] === "list" ? { status: 0, stdout: "[]", stderr: "" } : (shows++, answer));
    const id = `${name.slice(0, 2)}-child`;
    const t3 = await readT3(root, { run, agents: join(root, "a"), project: root, reviews: [{ id: "0070/A", thread: id, at: new Date(T0 + recorded * 60000).toISOString(), role: "worker" }], now: new Date(T0 + at * 60000), firstShows: 12 });
    console.log(`  min ${min}: T3 would say ${answer === NO ? "no such thread" : answer === RUNS ? "running" : "refused"}; shows ${shows}; agents ${t3.threads.size}; unasked ${[...(t3.unasked ?? [])]}; unanswered ${t3.unanswered ?? ""}; unread ${[...(t3.unread ?? [])]}`);
  }
}
await reads("S1 first show refused, then answered", [[0, -1, REFUSED], [0.5, -1, RUNS]]);
await reads("S2 said missing, recorded anew, refused, then running", [[0, -1, NO], [1, 0.9, REFUSED], [1.5, 0.9, RUNS], [4, 0.9, RUNS], [6.1, 0.9, RUNS]]);
rmSync(root, { recursive: true, force: true });
