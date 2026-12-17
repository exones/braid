// Mockups of the programme card's autonomy chip and control (0173/B), on made-up data. No product code.
// From the repository root after `npm ci`: node braids/0173-.../B-.../run/mockups.mjs
// Writes <name>.html (self-contained) and, with headless Edge or Chrome, <name>.png beside it.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../..");
const require = createRequire(join(root, "package.json"));
const tailwind = await import(pathToFileURL(require.resolve("tailwindcss")).href);
const compile = tailwind.compile ?? tailwind.default.compile;

// ---- the chip: the preset now, and when it changes ----
const TONE = { careful: "border-slate-300 bg-slate-50 text-slate-700", steady: "border-blue-300 bg-blue-50 text-blue-900", free: "border-violet-400 bg-violet-50 text-violet-900" };
const chip = (preset, rest, { big = false, open = false } = {}) =>
  `<button type="button" class="inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-left text-[12.5px] leading-snug ${TONE[preset]} ${big ? "min-h-11 px-3" : ""} ${open ? "ring-2 ring-teal-600" : ""}"><span aria-hidden="true">🎚</span><span class="min-w-0"><b>${preset}</b>${rest ? ` <span>${rest}</span>` : ""}</span><span aria-hidden="true" class="text-[10px] opacity-60">▾</span></button>`;

const STATES = {
  default: { slug: "inbox-sweep", goal: "Turn the inbox ideas into braids or close them", done: "3/7 done · 2 running · 1 queued", pct: 43, preset: "steady", rest: "· project default", status: "Next: P4 audit trail, after 0012" },
  timed: { slug: "working-product", goal: "A working product per the specs: sign in, search, export and bill", done: "1/17 done · 3 running · 4 queued", pct: 6, preset: "free", rest: "until 18:00 · then steady", status: "Next: P4 Packaging, after 0003 merges" },
  passed: { slug: "docs-site", goal: "A searchable documentation site", done: "5/8 done · 2 running", pct: 62, preset: "steady", rest: "· free ended 18:00", status: "Next: P6 search index" },
};

const card = (s, { phone = false, open = false } = {}) => `
<div class="mb-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
  <div class="flex items-center gap-1.5"><span class="font-semibold">🧭 ${s.slug}</span></div>
  <div class="mt-0.5 text-xs leading-snug text-slate-500">${s.goal}</div>
  <div class="mt-2 flex items-center gap-1.5"><div class="h-1.5 flex-1 overflow-hidden rounded bg-slate-200"><div class="h-full bg-green-600" style="width:${s.pct}%"></div></div><span class="text-xs whitespace-nowrap text-slate-500">${s.done}</span></div>
  <div class="mt-1.5">${chip(s.preset, s.rest, { big: phone, open })}</div>
  <div class="mt-1 text-[13px] leading-snug text-slate-700">${s.status}</div>
  <div class="mt-2 flex flex-wrap gap-1">${["↗ PM thread", "⌕ Only these", phone ? "≡ Plan" : "≡"].map((t) => `<span class="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[12.5px] text-slate-700 ${phone ? "min-h-11" : ""}">${t}</span>`).join("")}<span class="flex-1"></span><span class="inline-flex items-center rounded-md border border-slate-200 px-2 py-0.5 text-[12.5px] text-slate-700 ${phone ? "min-h-11" : ""}">⏸ Hold</span></div>
</div>`;

// ---- the control: preset, until, then ----
const option = (on, name, words, phone) => `
<label class="flex items-start gap-2 rounded-md border px-2 py-1.5 ${on ? "border-teal-700 bg-teal-50" : "border-slate-200"} ${phone ? "min-h-11" : ""}">
  <span class="mt-0.5 flex size-3.5 flex-none items-center justify-center rounded-full border ${on ? "border-teal-700" : "border-slate-400"}">${on ? '<span class="size-2 rounded-full bg-teal-700"></span>' : ""}</span>
  <span class="min-w-0"><b class="text-[13px]">${name}</b><span class="block text-xs leading-snug text-slate-500">${words}</span></span>
</label>`;
const quick = (t, on, phone) => `<span class="inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${on ? "border-teal-700 bg-teal-50 font-semibold text-teal-900" : "border-slate-200 text-slate-700"} ${phone ? "min-h-11 px-3" : ""}">${t}</span>`;
const field = (t, phone) => `<span class="flex items-center justify-between rounded-md border border-slate-300 bg-white px-2 py-1 text-[13px] ${phone ? "min-h-11" : ""}">${t}</span>`;
const head = (t) => `<div class="mb-1 mt-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">${t}</div>`;
const form = (phone = false) => `
<div class="flex items-baseline justify-between"><b class="text-[14px]">Autonomy of working-product</b><span class="text-slate-500">✕</span></div>
<div class="text-xs text-slate-500">Now: <b class="text-slate-700">steady</b> (the project default)</div>
${head("Preset")}
<div class="flex flex-col gap-1">
${option(false, "Project default · steady", "Follows BRAID.md", phone)}
${option(false, "careful", "Asks you before each merge and each next item", phone)}
${option(false, "steady", "Merges strands itself; merges into main are yours", phone)}
${option(true, "free", "Decides and merges everything, into main too, and logs it", phone)}
</div>
${head("Until (optional)")}
${field("<span>Thu 17 Dec, 18:00</span><span class='text-slate-400'>✕</span>", phone)}
<div class="mt-1 flex flex-wrap gap-1">${quick("in 2 h", false, phone)}${quick("18:00", true, phone)}${quick("tomorrow 09:00", false, phone)}</div>
${head("Then")}
${field("<span>steady</span><span aria-hidden='true' class='text-slate-500'>▾</span>", phone)}
<div class="mt-3 rounded-md border-l-[3px] border-violet-500 bg-violet-50 px-2 py-1.5 text-[12.5px] leading-snug text-violet-950"><b>free</b> from now until 18:00 today, then <b>steady</b>. While free, the PM merges into main without asking you. The PM is told.</div>
<div class="mt-2 text-[11.5px] leading-snug text-slate-500">Last change: 15 Dec · free until 15 Dec 12:00 → none, by the PM</div>
<div class="mt-3 flex justify-end gap-2"><span class="inline-flex items-center rounded-md border border-slate-200 px-3 py-1 text-[13px] ${phone ? "min-h-11" : ""}">Cancel</span><span class="inline-flex items-center rounded-md border border-teal-700 bg-teal-700 px-3 py-1 text-[13px] font-semibold text-white ${phone ? "min-h-11" : ""}">Set free until 18:00</span></div>`;

// ---- the details page's Autonomy section, with the plan's change-log lines ----
const section = (phone = false) => `
${head("Autonomy")}
<div class="flex flex-wrap items-center gap-2">${chip("free", "until 18:00 · then steady", { big: phone })}<span class="text-xs text-slate-500">set by you, 17 Dec</span></div>
<ul class="mt-1.5 text-[12.5px] leading-snug text-slate-600">
  <li class="border-b border-slate-200 py-1">17 Dec · autonomy: none → free until 17 Dec 18:00 then steady, by the user</li>
  <li class="border-b border-slate-200 py-1">15 Dec · autonomy: free until 15 Dec 12:00 → none, by the PM</li>
</ul>`;

const rows = (list) => list.map(([r, b, t, s]) => `<div class="flex items-center gap-2 border-b border-slate-200 py-1.5 text-[13.5px]"><span class="w-8 flex-none text-xs text-slate-500">${r}</span><span class="size-2 flex-none rounded-full bg-blue-600"></span><b class="flex-none">${b}</b><span class="min-w-0 flex-1">${t}</span><span class="flex-none text-xs text-slate-600">${s}</span></div>`).join("");
const details = (phone = false) => `
<div class="flex items-center gap-2 border-b border-slate-200 ${phone ? "px-4" : "px-5"} py-2">${phone ? '<span class="text-[13px] text-blue-700">← Board</span>' : ""}<b class="text-[17px]">🧭 working-product</b><span class="flex-1"></span><span class="rounded-md border border-slate-200 px-2 py-0.5 text-[12.5px]">↗ PM thread</span>${phone ? "" : '<span class="flex size-8 items-center justify-center rounded-md border border-slate-200">✕</span>'}</div>
<div class="${phone ? "px-4" : "px-5"} py-3">
${section(phone)}
${head("Goal, in your words")}<p>“A working product per the specs: sign in, search, export and bill”</p>
${head("Plan")}${rows([["P1", "0001", "Sample login flow", "running"], ["P2", "0002", "Sample search", "running"], ["P3", "0003", "Sample export", "running"]])}
</div>`;

const note = (t) => `<div class="mb-1 text-xs font-bold tracking-wide text-rose-700 uppercase">${t}</div>`;
const panel = (body) => `<aside class="w-80 flex-none border-r border-slate-200 bg-white px-3 py-3"><div class="mb-2 flex items-center gap-2"><span>🧭</span><b class="text-[15px]">Programmes</b></div>${body}</aside>`;
const lanes = `<div class="flex min-w-0 flex-1 gap-3 p-3 opacity-60">${["Queued", "Working", "Needs You", "Done"].map((l) => `<div class="w-56 flex-none"><div class="mb-2 text-xs font-semibold text-slate-500 uppercase">${l}</div><div class="mb-2 h-20 rounded-lg border border-slate-200 bg-white"></div><div class="h-20 rounded-lg border border-slate-200 bg-white"></div></div>`).join("")}</div>`;
const bar = `<div class="flex h-[45px] items-center gap-2 border-b border-slate-200 bg-white px-4"><b>braid</b><span class="text-xs text-slate-500">demo · mockup on made-up data</span></div>`;
const screen = (body) => `${bar}<div class="flex min-h-[855px] items-stretch">${body}</div>`;
const phoneBar = `<div class="flex h-[45px] items-center gap-2 border-b border-slate-200 bg-white px-3"><b>braid</b><span class="text-xs text-slate-500">mockup</span></div>`;

const PAGES = {
  "desktop-1-card-states": { w: 1440, h: 900, body: screen(panel(`${note("Default: nothing set")}${card(STATES.default)}${note("free until a time")}${card(STATES.timed)}${note("Past the until-time")}${card(STATES.passed)}`) + lanes) },
  "desktop-2-control": { w: 1440, h: 900, body: screen(`<div class="relative flex">${panel(card({ ...STATES.timed, preset: "steady", rest: "· project default" }, { open: true }))}<div class="absolute left-[322px] top-[70px] z-10 w-[340px] rounded-lg border border-slate-300 bg-white p-3 shadow-xl">${form()}</div></div>${lanes}`) },
  "desktop-3-details": { w: 1440, h: 900, body: screen(`${panel(card(STATES.timed))}<div class="flex-1"></div><div class="w-[690px] flex-none border-l border-slate-200 bg-white shadow-xl">${details()}</div>`) },
  "phone-1-card-states": { w: 390, h: 844, body: `${phoneBar}<div class="px-2.5 py-2">${note("Default: nothing set")}${card(STATES.default, { phone: true })}${note("free until a time")}${card(STATES.timed, { phone: true })}${note("Past the until-time")}${card(STATES.passed, { phone: true })}</div>` },
  "phone-2-control": { w: 390, h: 844, body: `${phoneBar}<div class="fixed inset-0 bg-slate-900/40"></div><div class="fixed inset-x-0 bottom-0 max-h-[94%] overflow-auto rounded-t-2xl bg-white px-4 py-3">${form(true)}</div>` },
  "phone-3-details": { w: 390, h: 844, body: `<div class="bg-white">${details(true)}</div>` },
};

const theme = readFileSync(require.resolve("tailwindcss/theme.css"), "utf8");
const preflight = readFileSync(require.resolve("tailwindcss/preflight.css"), "utf8");
for (const [name, p] of Object.entries(PAGES)) {
  const compiler = await compile(`@layer theme, base, utilities;\n@layer theme { ${theme} }\n@layer base { ${preflight} }\n@layer utilities { @tailwind utilities; }`);
  const classes = [...p.body.matchAll(/class=["']([^"']*)["']/g)].flatMap((m) => m[1].split(/\s+/));
  const css = compiler.build(classes);
  writeFileSync(join(here, `${name}.html`), `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Autonomy mockup: ${name}</title><style>${css}</style></head>\n<body class="bg-slate-100 text-sm text-slate-900">${p.body}</body></html>\n`.replace('<body class="bg-slate-100 text-sm text-slate-900">', '<body style="margin:0;background:#f1f5f9;color:#0f172a;font-size:14px">'));
}

// ---- screenshots over the DevTools protocol, so the phone width is real ----
const browser = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
if (!browser) throw new Error("no Edge or Chrome: set BROWSER_PATH");
const profile = mkdtempSync(join(tmpdir(), "mock-"));
const child = spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const endpoint = await new Promise((ok) => child.stderr.on("data", (d) => { const m = /DevTools listening on (ws:\S+)/.exec(String(d)); if (m) ok(m[1]); }));
const ws = new WebSocket(endpoint);
await new Promise((ok) => ws.addEventListener("open", ok));
let id = 0;
const waits = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); waits.get(m.id)?.(m); });
const send = (method, params = {}, sessionId) => new Promise((ok, bad) => { const n = ++id; waits.set(n, (m) => (m.error ? bad(new Error(m.error.message)) : ok(m.result))); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
for (const [name, p] of Object.entries(PAGES)) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Emulation.setDeviceMetricsOverride", { width: p.w, height: p.h, deviceScaleFactor: p.w < 500 ? 2 : 1, mobile: p.w < 500 }, sessionId);
  await send("Page.navigate", { url: pathToFileURL(join(here, `${name}.html`)).href }, sessionId);
  await new Promise((ok) => setTimeout(ok, 700));
  const { result } = await send("Runtime.evaluate", { expression: "document.documentElement.scrollHeight" }, sessionId);
  const height = Math.max(p.h, result.value);
  await send("Emulation.setDeviceMetricsOverride", { width: p.w, height, deviceScaleFactor: p.w < 500 ? 2 : 1, mobile: p.w < 500 }, sessionId);
  const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
  writeFileSync(join(here, `${name}.png`), Buffer.from(data, "base64"));
  await send("Target.closeTarget", { targetId });
  console.log(name, p.w, height);
}
await send("Browser.close");
child.kill();
