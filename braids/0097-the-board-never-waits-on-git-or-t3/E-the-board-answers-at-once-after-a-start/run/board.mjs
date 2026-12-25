// The isolated board of one side on made-up data: `node board.mjs <dist folder> <data folder> <port> <out.jsonl>`. It runs the build's
// own `gh` and `t3` runners, so their processes start as a real board starts them; both find the stubs (load.mjs puts them first in
// PATH and in the temporary home). 0097/E: signed in to the stand-in T3 (standin.mjs) at BRAID_STANDIN_URL, never to a real one; no notifications. It refuses a data folder whose origins aren't local folders inside
// it, or a `gh` in PATH that isn't the stub. The instruments are 0097/D's: Node's loop-delay histogram and each process start.
import childProcess from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { delimiter, join, relative, resolve } from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const [dist, data, port, out] = process.argv.slice(2);
const inside = (p) => !/^\.\.|^[a-z]:/i.test(relative(resolve(data), resolve(p)));
const map = JSON.parse(readFileSync(join(data, "map.json"), "utf8"));
for (const m of map) {
  const origin = childProcess.execFileSync("git", ["remote", "get-url", "origin"], { cwd: m.copy, encoding: "utf8" }).trim();
  if (!inside(origin) || !inside(m.copy)) {
    throw new Error(`refused: ${m.name} has a remote or folder outside the data`);
  }
}
const gh = (process.env.Path ?? process.env.PATH ?? "").split(delimiter).map((d) => join(d, "gh.exe")).find((f) => existsSync(f));
if (gh === undefined || resolve(gh) !== resolve(process.env.BRAID_STUB_BIN, "gh.exe")) {
  throw new Error("refused: the first gh in PATH isn't the stub");
}
process.env.HOME = join(data, "home");
process.env.USERPROFILE = join(data, "home");
process.env.BRAID_BOARD_TIMINGS = "1";
delete process.env.BRAID_NTFY_TOKEN;
const say = (row) => appendFileSync(out, `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`);

let spawns = { n: 0, ms: 0, max: 0, sync: 0, syncMs: 0 };
const stacks = new Map();
const words = (args) => (Array.isArray(args[1]) ? args[1] : []).filter((a) => !String(a).startsWith("-") && a !== "core.quotePath=false").slice(0, 1).join(" ");
for (const name of ["spawn", "execFile", "spawnSync", "execFileSync", "execSync"]) {
  const original = childProcess[name];
  childProcess[name] = (...args) => {
    const began = performance.now();
    try {
      return original(...args);
    } finally {
      const ms = performance.now() - began;
      if (name.endsWith("Sync")) {
        spawns.sync += 1;
        spawns.syncMs += ms;
        const stack = (new Error().stack ?? "").split("\n").slice(2, 12).map((l) => l.replace(/^.*[\\/]dist[\\/]/, "").trim()).filter((l) => !l.startsWith("at")).join(" < ");
        const key = `${args[0]} ${words(args)}: ${stack}`;
        const had = stacks.get(key) ?? { n: 0, ms: 0 };
        stacks.set(key, { n: had.n + 1, ms: had.ms + ms });
      } else {
        spawns.n += 1;
        spawns.ms += ms;
        spawns.max = Math.max(spawns.max, ms);
      }
    }
  };
}
syncBuiltinESMExports();
// 0097/E: the loop's longest delay of each second, to set beside a timed action.
const second = monitorEventLoopDelay({ resolution: 20 });
second.enable();
setInterval(() => {
  say({ second: Math.round(second.max / 1e6) });
  second.reset();
}, 1000);
const delay = monitorEventLoopDelay({ resolution: 20 });
delay.enable();
// One histogram over the whole measured window, from the end of the settle time (counted from "ready").
let whole;
setInterval(() => {
  const ms = (v) => Math.round(v / 1e5) / 10;
  say({ loop: { p50: ms(delay.percentile(50)), p99: ms(delay.percentile(99)), max: ms(delay.max), n: delay.count }, spawns: Object.fromEntries(Object.entries(spawns).map(([k, v]) => [k, Math.round(v)])), sync: Object.fromEntries(stacks), ...(whole === undefined ? {} : { whole: { p99: Math.round(ms(whole.percentile(99)) - 20), max: Math.round(ms(whole.max) - 20), n: whole.count } }) });
  delay.reset();
  spawns = { n: 0, ms: 0, max: 0, sync: 0, syncMs: 0 };
  stacks.clear();
}, 60_000);

const { runBoard } = await import(pathToFileURL(resolve(dist, "commands/board.js")).href);
process.chdir(map[0].copy);
// A made-up sign-in: the build's own MCP client at the stand-in, with a made-up token.
const { mcpClient } = await import(pathToFileURL(resolve(dist, "t3mcp/client.js")).href);
const client = mcpClient(process.env.BRAID_STANDIN_URL, () => "made-up-token");
const signin = { view: () => ({ state: "in", reason: null, origin: new URL(process.env.BRAID_STANDIN_URL).origin, expiresAt: "2099-01-01T00:00:00.000Z", refusedAt: null }), read: async () => {}, client: () => client, close: () => {} };
// "ready" is the moment the board listens: it prints its address then, before runBoard waits for the first reads and returns.
const write = process.stdout.write.bind(process.stdout);
let listening = false;
process.stdout.write = (chunk, ...rest) => {
  const token = listening ? undefined : /^braid board: \S+#token=(\S+)/m.exec(String(chunk))?.[1];
  if (token !== undefined) {
    listening = true;
    say({ ready: true, token, t3: "stand-in" });
  }
  return write(chunk, ...rest);
};
const running = runBoard(map[0].copy, ["--no-open", "--port", port], undefined, { signin, notifier: () => () => {} });
setTimeout(() => {
  whole = monitorEventLoopDelay({ resolution: 20 });
  whole.enable();
}, Number(process.env.MEASURE_AFTER_MS ?? 0));
if (process.env.PROBE_BLOCK_MS !== undefined) {
  // The known bad case: one deliberate blocking step a minute.
  setInterval(() => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.PROBE_BLOCK_MS)), 60_000);
}
await running;
