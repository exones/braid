// The built board on the mockups' test data, one server per scene (0171/B). From the repository root after `npm run build`:
//   node braids/0171-.../B-.../run/screenshots.mjs
// Each scene's page is shot with headless Edge into run/built-*.png. Made-up braids only; no repository, gh or t3 is read.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, "../../../../dist");
const load = (p) => import(pathToFileURL(join(dist, p)).href);
const board = await load("commands/board.js");
const signals = await load("board/signals.js");
const store = await load("braids/store.js");
const Holds = await load("braids/holds.js");
const Rec = await load("braids/requests.js");

const NOW = new Date();
const ago = (m) => new Date(NOW.getTime() - m * 60_000).toISOString();
const PM = "demo-pm-1";

/** Braids as files: [number, title, status, tier, strand statuses]. */
const DATA = {
  "0031": ["Sample report exports", "Working", "L", ["Planned", "Planned", "Planned", "Planned"]],
  "0033": ["Sample onboarding tour", "Working", "M", ["Done", "Working", "Planned"]],
  "0035": ["Sample saved searches", "Planned", "M", []],
  "0036": ["Sample bulk edit", "Planned", "M", []],
  "0041": ["Sample audit export", "Backlog", "M", []],
};
const files = {};
for (const [n, [title, status, tier, strands]] of Object.entries(DATA)) {
  const dir = `braids/${n}-sample`;
  files[`${dir}/brief.md`] = `---\nid: '${n}'\ntitle: "${title}"\nstatus: ${status}\nlabels: ["tier:${tier}"]\ndependencies: []\n---\n\n## Goal\n\nSample.\n`;
  strands.forEach((s, i) => {
    const l = String.fromCharCode(65 + i);
    files[`${dir}/${l}-part/brief.md`] = `---\nid: '${n}/${l}'\ntitle: "Part ${l}"\nstatus: ${s === "Working" ? "In Progress" : s}\nlabels: []\ndependencies: []\norder: ${i + 1}\n---\n\n## Goal\n\nSample.\n`;
  });
}
const tree = {
  source: null,
  list(dir) {
    const seen = new Map();
    for (const name of Object.keys(files)) {
      if (name.startsWith(`${dir}/`)) {
        const rest = name.slice(dir.length + 1);
        const slash = rest.indexOf("/");
        seen.set(slash === -1 ? rest : rest.slice(0, slash), slash !== -1);
      }
    }
    return [...seen].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, isDir]) => ({ name, isDir }));
  },
  read: (file) => files[file] ?? null,
};

const rows = [["P1", "0035"], ["P2", "0036"], ["P3", "0033"], ["P4", "0031"], ["P73", "-"], ["P74", "0041"]];
const plan = (queue) => [{
  slug: "working-product",
  branch: "pm/working-product",
  error: null,
  plan: {
    programme: "working-product", title: "Working product", goal: "Sample programme", state: "running", thread: PM, hold: null, next: null, digest: null, limit: 3,
    rows: rows.map(([row, braid]) => ({ row, braid: braid === "-" ? null : braid, title: row === "P73" ? "Sample webhook retries" : (DATA[braid]?.[0] ?? row), state: "planned" })),
    queue: queue.map((e) => (e.startsWith("P") ? { braid: e === "P74" ? "0041" : null, row: e, since: ago(30) } : { braid: e, since: ago(30) })),
  },
}];

const holdOf = (braid) => Holds.holdRecord(braid, { words: "after the release", who: "user", waitsFor: null, thread: "demo-co", at: new Date(ago(40)) });
const outside = Rec.newRecord({ id: "0031", kind: "question", text: "the PM's go", at: ago(3 * 24 * 60), thread: "demo-co-0031", to: "self", doneWhen: Rec.QUEUE_OPEN, queue: { for: "pm", until: null }, code: "q-s001" });

const t3 = ({ running = [], planning = false }) => ({
  status: { state: "ok" },
  coordinators: new Map(planning ? [["0041", { id: "co-41", link: "https://t3.example/co-41" }]] : []),
  idleCoordinators: new Map(["0031", "0033", "0036"].map((n) => [n, { id: `co-${n}`, link: `https://t3.example/co-${n}` }])),
  idle: new Map(),
  threads: new Map(running.map((id) => [id, [{ id: `w-${id}`, role: "worker", pending: 0, link: `https://t3.example/w`, provider: "Claude_Everix" }]])),
  states: new Map([[PM, "idle"]]),
  links: new Map(),
});

const scenes = [
  // 1. Working with the button; then the step still running with the blue line.
  ["built-1a-back-to-the-queue", { queue: ["0035", "0036"], running: ["0033/B"] }],
  ["built-1b-after-this-step", { queue: ["0035", "0036", "0033"], running: ["0033/B"] }],
  // 2. The Queued lane.
  ["built-2-queued-lane", { queue: ["0035", "0033", "P73", "P74"], planning: true, waits: [outside] }],
  // 3. Held, before and after Go.
  ["built-3a-held", { queue: ["0035", "0036"], pauses: [holdOf("0036"), holdOf("0033")] }],
  ["built-3b-after-go", { queue: ["0033", "0035", "0036"] }],
];

/** Headless Edge over its debugging protocol: load the page, wait until its lanes are drawn, then capture it. */
async function shot(url, file) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${mkdtempSync(join(tmpdir(), "edge-"))}`, `--remote-debugging-port=${port}`, "--window-size=1900,1350", "about:blank"], { stdio: "ignore" });
  try {
    let target;
    for (let i = 0; i < 100 && target === undefined; i += 1) {
      await new Promise((r) => setTimeout(r, 200));
      target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => undefined);
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    let id = 0;
    const waiting = new Map();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      waiting.get(m.id)?.(m.result);
    });
    const call = (method, params = {}) => new Promise((r) => (waiting.set((id += 1), r), ws.send(JSON.stringify({ id, method, params }))));
    await call("Emulation.setDeviceMetricsOverride", { width: 1900, height: 1350, deviceScaleFactor: 1, mobile: false });
    await call("Page.navigate", { url });
    for (let i = 0; i < 100; i += 1) {
      await new Promise((r) => setTimeout(r, 200));
      const got = await call("Runtime.evaluate", { expression: "document.querySelectorAll('section[aria-label]').length", returnByValue: true });
      if (got.result.value > 3) {
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 800));
    writeFileSync(file, Buffer.from((await call("Page.captureScreenshot", { format: "png" })).data, "base64"));
    ws.close();
  } finally {
    edge.kill();
  }
}

const only = process.argv[2];
for (const [name, s] of scenes) {
  if (only !== undefined && !name.includes(only)) {
    continue;
  }
  const clock = signals.brokeClock({}, NOW);
  const src = {
    repo: "demo",
    braids: () => store.loadTree(tree),
    github: () => ({ status: { state: "ok" }, prs: new Map() }),
    t3: () => Promise.resolve(t3(s)),
    signals: () => ({ now: NOW, requests: new Map(), open: [], waits: s.waits ?? [], pauses: new Map((s.pauses ?? []).map((p) => [p.braid, p])), alarm: clock.alarm, commit: () => {}, plans: plan(s.queue) }),
    plans: () => Promise.resolve(plan(s.queue)),
    tree: () => tree,
    watch: null,
    start: () => ({ main: "main", expected: null }),
    action: () => async () => ({ ok: true, demo: true }),
    inbox: () => ({ ideas: [], leftovers: [] }),
  };
  const started = await board.startBoardWith(src);
  const url = started.url ?? `http://127.0.0.1:${started.port}/`;
  await new Promise((r) => setTimeout(r, 1500));
  await shot(url, join(here, `${name}.png`));
  console.log(name);
  await started.close();
}
process.exit(0);
