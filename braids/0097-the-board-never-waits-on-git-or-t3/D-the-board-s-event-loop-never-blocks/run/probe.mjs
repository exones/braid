// Asks the board every 2 s, each path on its own: `node probe.mjs <port> <board.jsonl> <out.jsonl> <minutes>`. Each answer is one row (path, ms, status, bytes).
import { appendFileSync, existsSync, readFileSync } from "node:fs";
const [port, board, out, minutes] = process.argv.slice(2);
const PATHS = ["/", "/api/projects", "/api/all", "/api/metrics"];
const TIMEOUT_MS = 120_000;
let token;
while (token === undefined) {
  await new Promise((r) => setTimeout(r, 500));
  token = existsSync(board) ? readFileSync(board, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((r) => r.ready)?.token : undefined;
}
const ask = async (path) => {
  const at = new Date().toISOString();
  const began = performance.now();
  let status = 0;
  let bytes = 0;
  try {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { headers: { "x-braid-token": token }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    bytes = (await r.arrayBuffer()).byteLength;
    status = r.status;
  } catch {
    status = 0;
  }
  appendFileSync(out, `${JSON.stringify({ at, path, ms: Math.round((performance.now() - began) * 10) / 10, status, bytes })}\n`);
};
const until = Date.now() + Number(minutes) * 60_000;
const waiting = [];
while (Date.now() < until) {
  waiting.push(...PATHS.map(ask));
  await new Promise((r) => setTimeout(r, 2000));
}
await Promise.all(waiting);
