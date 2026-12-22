// The isolated board of one side: `node board.mjs <dist folder> <data folder> <port> <out.jsonl>`. It serves the copied projects and can't
// reach a real thread, repository or service: `t3` is a stub (a send answers ok and goes nowhere), the signed-in T3 client passes read
// tools only, `gh` passes reads only (run in the real checkout, whose origin is GitHub), pushes go to the copies' local origins, and the
// home folder is the copy's. The same instruments run on both sides, whatever the build: Node's loop-delay histogram, written each minute,
// and every process start with the time its call held the main thread (with a stack for a synchronous one).
import childProcess from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { syncBuiltinESMExports } from "node:module";
import { join, resolve } from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const [dist, data, port, out] = process.argv.slice(2);
const realHome = homedir();
process.env.GH_CONFIG_DIR ??= join(process.env.APPDATA ?? join(realHome, ".config"), process.platform === "win32" ? "GitHub CLI" : "gh");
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

const load = (file) => import(pathToFileURL(resolve(dist, file)).href);
const map = JSON.parse(readFileSync(join(data, "map.json"), "utf8"));
const same = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();
const { runBoard } = await load("commands/board.js");
const { runGhAsync } = await load("board/github.js");
const { boardSignIn } = await load("t3/signin.js");
const { keyringStore } = await load("t3/secret.js");

const answer = (status, stdout, stderr = "") => Promise.resolve({ status, stdout, stderr });
const t3 = (_root, args) => (args[0] === "thread" && args[1] === "send" ? (say({ stubbed: "thread send" }), answer(0, "{}")) : answer(1, "", "stub: no t3 here"));
const gh = (root, args) => {
  const read = (args[0] === "pr" && ["list", "view", "checks"].includes(args[1])) || (args[0] === "run" && ["list", "view"].includes(args[1])) || (args[0] === "api" && !args.some((a) => /^(-X|--method|-f|-F|--field|--raw-field|--input)/.test(a)));
  if (!read) {
    say({ refused: `gh ${args[0]} ${args[1]}` });
    return answer(1, "", "refused: not a read");
  }
  return runGhAsync(map.find((m) => same(m.copy, root))?.real ?? root, args);
};
const TOOLS = new Set(["t3_thread_list", "t3_thread_read", "t3_project_list"]);
const store = keyringStore();
const signin = boardSignIn({ store: { read: () => store.read(), write: () => Promise.reject(new Error("refused")), remove: () => Promise.reject(new Error("refused")) } });
const guarded = {
  ...signin,
  signOut: () => Promise.reject(new Error("refused")),
  start: () => Promise.reject(new Error("refused")),
  client: () => {
    const c = signin.client();
    return c === null
      ? null
      : {
          call: (m, p) => (m === "events/poll" ? c.call(m, p) : Promise.reject(new Error(`refused: ${m}`))),
          callTool: async (n, a) => {
            if (!TOOLS.has(n) && !(n === "t3_pending_request" && ["list", "read"].includes(a.action))) {
              say({ refused: n });
              throw new Error(`refused: ${n}`);
            }
            const r = await c.callTool(n, a);
            // T3 knows the project by its real folder; the board serves the copy.
            return n === "t3_project_list" ? { ...r, projects: r.projects.map((p) => ({ ...p, workspaceRoot: map.find((m) => same(m.real, p.workspaceRoot ?? "."))?.copy ?? p.workspaceRoot })) } : r;
          },
        };
  },
};
process.chdir(map[0].copy);
const started = await runBoard(map[0].copy, ["--no-open", "--port", port], undefined, { t3, gh, signin: guarded, usage: () => null, notifier: () => () => {} });
say({ ready: true, token: started.token, t3: signin.view().state });
setTimeout(() => {
  whole = monitorEventLoopDelay({ resolution: 20 });
  whole.enable();
}, Number(process.env.MEASURE_AFTER_MS ?? 0));
if (process.env.PROBE_BLOCK_MS !== undefined) {
  // The known bad case: one deliberate blocking step a minute.
  setInterval(() => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.PROBE_BLOCK_MS)), 60_000);
}
