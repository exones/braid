// 0184 live run: the built tidy step on real T3 rows. The rows come from `t3_thread_list` (read by the worker over its own T3 MCP
// session and saved as JSON); the step's `t3_thread_organize` calls are written out, and the worker makes exactly those calls.
// Usage: node live-step.mjs <dist/board/tidy.js> <rows.json> <scratch root> <calls-out.json> <minutes after T0>
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const [mod, rowsFile, root, out, minutes] = process.argv.slice(2);
const T = await import(pathToFileURL(mod).href);
const rows = JSON.parse(readFileSync(rowsFile, "utf8")).threads;
const calls = [];
const client = {
  call: async () => ({}),
  callTool: async (name, args) => {
    if (name === "t3_thread_list") return { threads: rows, nextCursor: null };
    calls.push({ name, args });
    return { ok: true };
  },
};
const card = (id, lane) => ({ id, lane, dropped: null, section: null, heldByLimit: null, asks: [], strands: [] });
const good = { board: { braids: [card("0901", "Queued"), card("0902", "Done")], programmes: [] } };
const step = T.tidier({ mcp: () => client, repos: () => new Set(["tidyscratch"]), log: (l) => console.log(l) });
await step({ root, good }, new Date(Date.parse("2026-12-22T00:00:00Z") + Number(minutes) * 60_000), (l) => console.log(`warn: ${l}`));
writeFileSync(out, JSON.stringify(calls, null, 2) + "\n");
console.log(JSON.stringify(calls));
