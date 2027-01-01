// Sample braids with faked GitHub, T3 and requests for `braid board --demo`: every state and every
// reason shows. Nothing here reads the repository, `gh` or `t3`, and nothing is written.
import { STATUSES } from "../braids/brief.js";
import { loadTree, type Braid, type Tree } from "../braids/store.js";
import { GITHUB_TODO, type Problem } from "../braids/readiness.js";
import { ACKNOWLEDGED, DISMISSED, newRecord, type NewRequest, type Request } from "../braids/requests.js";
import type { Pause, PauseTarget } from "../braids/pauses.js";
import type { InboxData } from "./inbox.js";
import type { Github } from "./github.js";
import type { ReadSignals } from "./signals.js";
import type { StartContext } from "./model.js";
import type { T3, T3Coordinator, T3Thread } from "./t3.js";
import { DEMO_LEFT, DEMO_WEEK, demoPace, demoWindow, type DemoReadings } from "./demo-pace.js";
import { buildView, type LimitsView } from "./limits.js";
import type { PaceMode } from "../pace/state.js";
import { DEFAULT_LIMITS, NOT_MEASURED, type ProviderReading } from "../braids/limits.js";
import { holdRecord, NO_FACTS } from "../braids/holds.js";
import { planOf, type PlanRead } from "./plans.js";
import { climbOf, toldKey, type Role } from "./climb.js";
import type { AutonomyContext } from "./autonomy.js";
import { tieSprinters } from "../braids/sprinters.js";

const brief = (id: string, title: string, status: string, extra = ""): string =>
  `---\nid: '${id}'\ntitle: ${title}\nstatus: ${status}\n${extra}---\n\n## Goal\n\n${title}. Sample text from \`braid board --demo\`.\n\n## Acceptance\n\n- It works.\n`;

const BASE_FILES: Readonly<Record<string, string>> = {
  "braids/0001-sample-login/brief.md": brief("0001", "Sample login flow", "In Progress", "labels:\n  - tier:L\n"),
  "braids/0001-sample-login/A-form/brief.md": brief("0001/A", "Login form", "Done", "order: 1\n"),
  "braids/0001-sample-login/B-session/brief.md": brief("0001/B", "Session storage", "In Progress", "order: 2\n"),
  "braids/0001-sample-login/C-reset/brief.md": brief("0001/C", "Password reset", "To Do", "order: 3\n"),
  "braids/0002-sample-search/brief.md": brief("0002", "Sample search", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0002-sample-search/A-index/brief.md": brief("0002/A", "Search index", "In Progress", "order: 1\n"),
  "braids/0002-sample-search/B-ui/brief.md": brief("0002/B", "Search page", "In Progress", "order: 2\n"),
  "braids/0003-sample-export/brief.md": brief("0003", "Sample export", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0003-sample-export/A-csv/brief.md": brief("0003/A", "CSV export", "In Progress", "order: 1\n"),
  "braids/0003-sample-export/B-pdf/brief.md": brief("0003/B", "PDF export", "In Progress", "order: 2\nlabels:\n  - ask:approve-layout\n"),
  "braids/0003-sample-export/C-tests/brief.md": brief("0003/C", "Export tests", "In Progress", "order: 3\n"),
  "braids/0004-sample-billing/brief.md": brief("0004", "Sample billing", "In Progress", "labels:\n  - tier:S\n"),
  "braids/0004-sample-billing/A-invoice/brief.md": brief("0004/A", "Invoice page", "In Progress", "order: 1\n"),
  "braids/0004-sample-billing/B-refunds/brief.md": brief("0004/B", "Refund rules", "In Progress", "order: 2\n"),
  "braids/0005-sample-themes/brief.md": brief("0005", "Sample themes", "In Progress", "labels:\n  - tier:S\n"),
  "braids/0005-sample-themes/A-tokens/brief.md": brief("0005/A", "Colour tokens", "In Progress", "order: 1\n"),
  "braids/0005-sample-themes/B-dark/brief.md": brief("0005/B", "Dark mode", "To Do", "order: 2\n"),
  "braids/0006-sample-audit/brief.md": brief("0006", "Sample audit log", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0006-sample-audit/A-spike/brief.md": brief("0006/A", "Spike: storage options", "Done"),
  "braids/0007-sample-import/brief.md": brief("0007", "Sample import", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0007-sample-import/A-parser/brief.md": brief("0007/A", "Parser", "To Do", "order: 1\n"),
  "braids/0007-sample-import/B-mapper/brief.md": brief("0007/B", "Mapper", "To Do", "order: 2\n"),
  "braids/0007-sample-import/C-report/brief.md": brief("0007/C", "Report", "To Do", "order: 3\n"),
  // A strand past Z (0151): ids go A to Z, then AA to ZZ.
  "braids/0007-sample-import/AA-notes/brief.md": brief("0007/AA", "Import notes", "To Do", "order: 4\n"),
  // Started, nothing running: between two launches.
  "braids/0041-sample-invoice-layout/brief.md": brief("0041", "Sample invoice layout", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0041-sample-invoice-layout/A-page/brief.md": brief("0041/A", "Invoice page", "In Progress", "order: 1\n"),
  "braids/0042-sample-help-pages/brief.md": brief("0042", "Sample help pages", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0042-sample-help-pages/A-index/brief.md": brief("0042/A", "Help index", "In Progress", "order: 1\n"),
  "braids/0008-sample-mail/brief.md": brief("0008", "Sample mail", "Done", "labels:\n  - tier:S\n"),
  "braids/0008-sample-mail/A-send/brief.md": brief("0008/A", "Send mail", "Done"),
  "braids/0008-sample-mail/A-send/report.md": "# Report\n\nSample report text.\n",
  "braids/0009-sample-reports/brief.md": brief("0009", "Sample reports", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0009-sample-reports/A-model/brief.md": brief("0009/A", "Report model", "In Progress", "order: 1\n"),
  "braids/0009-sample-reports/B-page/brief.md": brief("0009/B", "Report page", "In Progress", "order: 2\n"),
  "braids/0009-sample-reports/C-export/brief.md": brief("0009/C", "Report export", "To Do", "order: 3\n"),
  "braids/0010-sample-cache/brief.md": brief("0010", "Sample cache", "In Progress", "labels:\n  - tier:S\n"),
  "braids/0010-sample-cache/A-layer/brief.md": brief("0010/A", "Cache layer", "In Progress"),
  "braids/0011-sample-notices/brief.md": brief("0011", "Sample notifications", "To Do", "labels:\n  - tier:S\n"),
  "braids/0012-sample-import-csv/brief.md": brief("0012", "Sample CSV import", "To Do", "labels:\n  - tier:M\n"),
  "braids/0013-sample-audit-trail/brief.md": brief("0013", "Sample audit trail", "To Do", "labels:\n  - tier:M\n"),
  // Paused for a provider limit (`braid pause`): 0025 waits for its resume, 0026's resume is overdue, 0027's never came (stalled).
  "braids/0025-sample-uploads/brief.md": brief("0025", "Sample uploads", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0025-sample-uploads/A-store/brief.md": brief("0025/A", "Upload store", "Done", "order: 1\n"),
  "braids/0025-sample-uploads/B-page/brief.md": brief("0025/B", "Upload page", "In Progress", "order: 2\n"),
  "braids/0025-sample-uploads/C-limits/brief.md": brief("0025/C", "Size limits", "To Do", "order: 3\n"),
  "braids/0026-sample-webhooks/brief.md": brief("0026", "Sample webhooks", "In Progress", "labels:\n  - tier:S\n"),
  "braids/0026-sample-webhooks/A-sender/brief.md": brief("0026/A", "Webhook sender", "In Progress"),
  "braids/0027-sample-quotas/brief.md": brief("0027", "Sample quotas", "In Progress", "labels:\n  - tier:S\n"),
  "braids/0027-sample-quotas/A-counter/brief.md": brief("0027/A", "Quota counter", "In Progress"),
  // Fast-lane fixes of working-product's PM (0134): its sprinters, with no plan row; one running, one waiting for your merge, one done today.
  "braids/0028-sample-retry/brief.md": brief("0028", "Sample retry on a 502", "In Progress", "labels:\n  - kind:story\n  - tier:S\n  - sprinter\n"),
  "braids/0029-sample-date-format/brief.md": brief("0029", "Sample date format in exports", "In Progress", "labels:\n  - kind:story\n  - tier:S\n  - sprinter\n"),
  "braids/0030-sample-footer/brief.md": brief("0030", "Sample typo in the invoice footer", "Done", "labels:\n  - kind:story\n  - tier:S\n  - sprinter\n"),
  // Working with the waits badge (0145, 0162/D): started, nothing of them running, waiting on purpose: 0031 to 0033 for the PM's go (0033 past its until time), 0034 on the PM's live check.
  "braids/0031-sample-settings-tabs/brief.md": brief("0031", "Sample settings tabs", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0032-sample-nightly-build/brief.md": brief("0032", "Sample nightly build", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0032-sample-nightly-build/A-runner/brief.md": brief("0032/A", "Second runner", "Done", "order: 1\n"),
  "braids/0032-sample-nightly-build/B-schedule/brief.md": brief("0032/B", "Nightly schedule", "To Do", "order: 2\n"),
  "braids/0033-sample-onboarding/brief.md": brief("0033", "Sample onboarding tour", "In Progress", "labels:\n  - tier:M\n") + "\n## Steps\n\n- [x] The tour opens on the first visit\n- [x] Three stops: list, filter, export\n- [ ] Skip, and never show it again\n- [ ] The phone layout\n- [ ] Help page with a picture\n",
  "braids/0034-sample-upload-retry/brief.md": brief("0034", "Sample upload retry", "In Progress", "labels:\n  - tier:S\n"),
  // The Queued lane (0162/D): working-product's line, 0035, 0036, then 0038 (held, so it shows in Held and returns to the line on release), then 0037. Plans approved, not started.
  "braids/0035-sample-saved-searches/brief.md": brief("0035", "Sample saved searches", "Planned", "labels:\n  - tier:M\n"),
  "braids/0036-sample-bulk-edit/brief.md": brief("0036", "Sample bulk edit", "Planned", "labels:\n  - tier:M\n"),
  "braids/0037-sample-keyboard-shortcuts/brief.md": brief("0037", "Sample keyboard shortcuts", "Planned", "labels:\n  - tier:S\n"),
  "braids/0038-sample-staging-data/brief.md": brief("0038", "Sample staging data refresh", "Planned", "labels:\n  - tier:S\n"),
  // Not started, Backlog section: an idea, no plan yet. Dropped (in Done, marked): replaced by another braid.
  "braids/0039-sample-offline-mode/brief.md": brief("0039", "Sample offline mode", "Backlog", "labels:\n  - tier:L\n"),
  "braids/0040-sample-legacy-export/brief.md": brief("0040", "Sample legacy export", "Dropped", "labels:\n  - tier:S\n"),
};

/** Older Done braids, so the Done lane has more than a page: number, title, days since it was merged. */
const OLDER_DONE: readonly (readonly [string, string, number])[] = [
  ["0014", "Sample reports v2", 2],
  ["0015", "Sample billing v2", 3],
  ["0016", "Sample search v2", 4],
  ["0017", "Sample login v2", 5],
  ["0018", "Sample themes v2", 7],
  ["0019", "Sample export v2", 8],
  ["0020", "Sample import v2", 9],
  ["0021", "Sample cache v2", 11],
  ["0022", "Sample mail v2", 12],
  ["0023", "Sample audit v2", 14],
  ["0024", "Sample notices v2", 16],
];
const FILES: Readonly<Record<string, string>> = {
  ...BASE_FILES,
  ...Object.fromEntries(OLDER_DONE.map(([number, title]) => [`braids/${number}-sample-done/brief.md`, brief(number, title, "Done", "labels:\n  - tier:S\n")])),
};

/** Days since each Done sample braid's brief was set Done (the demo has no history to read). */
const DONE_DAYS: Readonly<Record<string, number>> = { "0008": 1, "0030": 0, ...Object.fromEntries(OLDER_DONE.map(([number, , days]) => [number, days])) };

/** The sample files as a read-only tree; no disk is touched. */
export function demoTree(): Tree {
  return filesTree(FILES);
}

function filesTree(files: Readonly<Record<string, string>>): Tree {
  const names = Object.keys(files);
  return {
    source: null,
    list(dir) {
      const prefix = `${dir}/`;
      const seen = new Map<string, boolean>();
      for (const name of names) {
        if (name.startsWith(prefix)) {
          const rest = name.slice(prefix.length);
          const slash = rest.indexOf("/");
          seen.set(slash === -1 ? rest : rest.slice(0, slash), slash !== -1);
        }
      }
      return [...seen].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, isDir]) => ({ name, isDir }));
    },
    read(file) {
      return files[file] ?? null;
    },
  };
}

export function demoBraids(): Braid[] {
  return loadTree(demoTree());
}

/** `demoTree` and three braids of `demoRows`: one nobody works on, one with a PR accepted and no request for its merge, one with failing checks. */
export function demoRowsTree(): Tree {
  const braid = (number: string, slug: string, title: string, strand: string): Record<string, string> => ({
    [`braids/${number}-${slug}/brief.md`]: brief(number, title, "In Progress", "labels:\n  - tier:S\n"),
    [`braids/${number}-${slug}/A-${strand}/brief.md`]: brief(`${number}/A`, title, "In Progress"),
  });
  return filesTree({ ...FILES, ...braid("0043", "sample-signup", "Sample sign-up form", "form"), ...braid("0044", "sample-banner", "Sample release banner", "banner"), ...braid("0045", "sample-feed", "Sample news feed", "feed") });
}

const demoHead = (number: number): string => `${number.toString(16).padStart(7, "0")}${"0".repeat(33)}`;

const pr = (number: number, state: "open" | "merged", checks: "passing" | "failing" | "pending" | "none") => ({
  ...(checks === "failing" ? { failed: ["verify (windows-latest)"] } : {}),
  number,
  url: `https://github.com/example/sample/pull/${number}`,
  state,
  checks,
  base: "main",
  branch: `braid/sample-${number}`,
  head: demoHead(number),
});

export function demoGithub(): Github {
  return {
    status: { state: "ok" },
    prs: new Map([
      ["0001/A", pr(11, "merged", "passing")],
      ["0001/B", pr(12, "open", "passing")],
      ["0002/B", pr(13, "open", "failing")],
      ["0003/C", pr(17, "open", "passing")],
      ["0005/A", pr(18, "open", "pending")],
      ["0010/A", pr(19, "open", "passing")],
      ["0008/A", pr(15, "merged", "passing")],
      ["0008", pr(16, "merged", "passing")],
      ["0029", pr(20, "open", "passing")],
      ["0030", pr(21, "merged", "passing")],
      ["0034", pr(22, "open", "passing")],
      ...OLDER_DONE.map(([number], i) => [number, pr(30 + i, "merged", "passing")] as const),
    ]),
  };
}

const thread = (id: string, role: T3Thread["role"], pending = 0, provider = "Claude_Everix"): T3Thread => ({ id, role, pending, link: `https://t3.example/thread/${id}`, provider });

/** What the demo's BRAID.md says. */
export const DEMO_START: StartContext = { main: "main", expected: { provider: "Claude_Everix", model: "claude-opus-5-5" } };

/** Coordinators: 0009's runs next to its running strands (the board's Coordinator button opens it, a strand's Open thread opens the strand); 0011's runs on the model BRAID.md names, 0013's on another one (the card warns). */
const demoCoordinators = new Map<string, T3Coordinator>([
  ["0009", { id: "demo-10", link: "https://t3.example/thread/demo-10", provider: "Claude_Everix", model: "claude-opus-5-5" }],
  ["0011", { id: "demo-6", link: "https://t3.example/thread/demo-6", provider: "Claude_Everix", model: "claude-opus-5-5" }],
  ["0013", { id: "demo-7", link: "https://t3.example/thread/demo-7", provider: "Claude_Everix", model: "claude-sonnet-5-5" }],
  // A sprinter is its fast-lane item's coordinator (0104/B).
  ["0028", { id: "demo-sprinter-28", link: "https://t3.example/thread/demo-sprinter-28", provider: "Claude_Everix", model: "claude-opus-5-5" }],
]);

/** Idle coordinators: 0010's thread is waiting (not running, not archived); it only gets the Coordinator button. */
const demoIdleCoordinators = new Map<string, T3Coordinator>([
  ["0010", { id: "demo-9", link: "https://t3.example/thread/demo-9", provider: "Claude_Everix", model: "claude-opus-5-5" }],
  // The queued braids' coordinators (0145): idle, waiting for the PM's go.
  ...["0031", "0032", "0033", "0034"].map((n): [string, T3Coordinator] => [n, { id: `demo-co-${n}`, link: `https://t3.example/thread/demo-co-${n}`, provider: "Claude_Everix", model: "claude-opus-5-5" }]),
]);

/** 0011's coordinator has been on one turn for 72 minutes (a Long turn); agents: 0002/A, 0009/A and 0009/B run, 0003/A asks a question, 0010/A is being reviewed; 0002/B has failing checks and an idle worker thread (Open thread only). */
export function demoT3(down = false, now: Date = new Date()): T3 {
  if (down) {
    return { status: { state: "unavailable", reason: "T3 is not running" }, threads: new Map(), coordinators: new Map() };
  }
  return {
    status: { state: "ok" },
    coordinators: demoCoordinators,
    turns: new Map([["demo-6", { run: "demo-run-1", startedAt: new Date(now.getTime() - 72 * MIN).toISOString(), pending: 0, link: "https://t3.example/thread/demo-6" }]]),
    idleCoordinators: demoIdleCoordinators,
    // The programmes' PM threads: all idle (a PM waits between messages); `inbox-sweep`'s braids don't run either, so it reads stalled.
    states: new Map([["demo-pm-1", "idle"], ["demo-pm-2", "idle"], ["demo-pm-3", "idle"], ...SPRINTERS.map((s) => [s.thread, s.braid === "0028" ? "running" : "idle"] as [string, string])]),
    links: new Map(["demo-pm-1", "demo-pm-2", "demo-pm-3", ...SPRINTERS.map((s) => s.thread)].map((id) => [id, `https://t3.example/thread/${id}`])),
    // The idea "Run two workers at once" is being planned (Promote to Braid): its row shows that and Open thread.
    ideaThreads: new Map<string, T3Coordinator>([["coordinator/idea-2026-11-15-w8nn", { id: "demo-11", link: "https://t3.example/thread/demo-11", provider: "Claude_Everix", model: "claude-opus-5-5" }]]),
    idle: new Map<string, readonly T3Thread[]>([["0002/B", [thread("demo-8", "worker")]]]),
    threads: new Map<string, readonly T3Thread[]>([
      ["0002/A", [thread("demo-1", "worker")]],
      ["0003/A", [thread("demo-2", "worker", 1)]],
      ["0009/A", [thread("demo-3", "worker")]],
      ["0009/B", [thread("demo-4", "worker", 0, "codex")]],
      // A subagent reviewer (recorded with `braid review`): it has no Open thread; it shows inside its coordinator's thread.
      ["0010/A", [{ ...thread("demo-5", "reviewer", 0, "cursor"), link: null }]],
    ]),
  };
}

const MIN = 60_000;

/** The demo's pauses: 0025 paused by the board, resuming in 18 min; 0026's resume was due 20 min ago, 0027's 42 min ago (stalled for 17 min). */
export function demoPauses(now: Date = new Date()): Pause[] {
  const at = (minutes: number): string => new Date(now.getTime() + minutes * MIN).toISOString();
  const pause = (braid: string, resume: number, task: string): Pause => ({ braid, provider: "Claude_Everix", window: "five_hour", label: "Session", usedPercent: 97, resetsAt: at(resume - 5), resumeAt: at(resume), task, thread: "demo-coordinator-thread", by: "coordinator", at: at(-36) });
  // 0025: the board's pause (0064, 0074/C): its texts sent by code, and every agent answered.
  const board: Pause = {
    ...pause("0025", 18, ""),
    task: null,
    thread: "",
    by: "board",
    targets: [{ thread: "demo-coordinator-thread", kind: "coordinator", item: "0025" }, { thread: "demo-worker-thread", kind: "worker", item: "0025/C" }],
    replies: { sent: at(-36), outcome: "paused", answered: 2, total: 2, got: ["demo-coordinator-thread", "demo-worker-thread"], failed: [], noAnswer: [], reason: null },
  };
  return [board, pause("0026", -20, "demo-task-2"), pause("0027", -42, "demo-task-3")];
}

/**
 * The demo's provider readings, as of `now`: Claude_Everix's session is down to its threshold (the three demo pauses name it, so it reads
 * paused); of the others each shows one state of the pace (0135/C, src/board/demo-pace.ts): codex lasts, Claude_Side was just reset,
 * Claude_Backup is too fast, Claude_Work has no fresh reading, Claude_Fresh has room left; cursor can't be measured. The coordinator role
 * sits on codex here, so the Queued line isn't held by Claude's limit (0162/D). Built by the same code as a real read; no cache file
 * is touched.
 */
export function demoLimits(t3: T3, pauses: ReadonlyMap<string, Pause>, now: Date = new Date(), mode: PaceMode = "on"): LimitsView {
  const limits = { ...DEFAULT_LIMITS, sessionLeft: DEMO_LEFT, weeklyLeft: DEMO_LEFT, session: 100 - DEMO_LEFT, weekly: 100 - DEMO_LEFT };
  const reading = (instanceId: string, roles: string[], models: string[], state: keyof DemoReadings, session: readonly [used: number, hours: number], age = 3): ProviderReading => {
    const at = new Date(now.getTime() - age * MIN);
    const [hours, used] = DEMO_WEEK[state].at(-1) ?? [0, 0];
    const windows = [demoWindow("five_hour", "session", "Session", session[0], session[1], at), demoWindow("seven_day", "weekly", "Weekly", used, hours, at)];
    const latest = windows.find((w) => w.over);
    const base = { instanceId, roles, models, checkedAt: at.toISOString(), windows, blindSince: null };
    if (age > DEFAULT_LIMITS.stale) {
      return { ...base, verdict: "unknown", reason: `the cache was checked ${age} min ago (stale after ${DEFAULT_LIMITS.stale} min)`, pauseWindow: null, resumeAt: null };
    }
    return { ...base, verdict: latest === undefined ? "ok" : "pause", reason: latest === undefined ? null : `${latest.label} (${latest.id}) has ${latest.leftPercent}% left, holds at ${latest.thresholdLeft}% left`, pauseWindow: latest?.id ?? null, resumeAt: latest === undefined ? null : new Date(Date.parse(latest.resetsAt ?? "") + DEFAULT_LIMITS.buffer * MIN).toISOString() };
  };
  const readings: DemoReadings = {
    paused: reading("Claude_Everix", ["worker.story", "researcher"], ["claude-opus-5-5", "claude-sonnet-5-5"], "paused", [98, 4.15]),
    lasts: reading("codex", ["coordinator", "worker.task"], ["gpt-6-luna"], "lasts", [25, 1.5]),
    reset: reading("Claude_Side", ["worker.story"], ["claude-sonnet-5-5"], "reset", [4, 0.6]),
    fast: reading("Claude_Backup", ["worker.story"], ["claude-opus-5-5"], "fast", [30, 2]),
    stale: reading("Claude_Work", ["worker.story"], ["claude-sonnet-5-5"], "stale", [60, 2.75], 95),
    room: reading("Claude_Fresh", ["worker.task"], ["claude-sonnet-5-5"], "room", [0, 0]),
  };
  const cursor: ProviderReading = { instanceId: "cursor", roles: ["reviewer"], models: ["grok-4.6"], verdict: "unknown", reason: `${NOT_MEASURED} (unsupported)`, checkedAt: null, windows: [], pauseWindow: null, resumeAt: null, blindSince: null };
  const { paused, lasts, reset, fast, stale, room } = readings;
  return { ...buildView([paused, lasts, reset, fast, stale, room, cursor], limits, t3, pauses, now), pace: demoPace(readings, mode, now) };
}

/**
 * What `braid board --demo` serves: `demoSignals` and two more samples (0084/G). A question the PM forwarded, with its
 * context and the PM's note, and an answer whose wake didn't go (Decided and the Requests tab: "answer not delivered", Retry).
 */
export function demoShown(now: Date = new Date()): ReadSignals {
  const at = (minutes: number): string => new Date(now.getTime() - minutes * MIN).toISOString();
  const sig = demoSignals(now);
  const note = "Data, so yours: I recommend keeping a day";
  const asked = newRecord({ id: "0002/A", kind: "decision", text: "Keep search queries in the log for a week?", context: "The index keeps **no history** today. A week of queries would help tuning, and holds what people typed.", at: at(11), thread: null, code: "q-f001", to: "pm", pm: "demo-pm-1" });
  const forwarded: Request = { ...asked, to: "user", forwarded: at(9), note, events: [...asked.events, { event: "forwarded", at: at(9), by: "pm", text: note }] };
  const answered = newRecord({ id: "0004/A", kind: "question", text: "Show the tax line on the invoice page?", at: at(90), thread: "demo-coordinator", code: "q-f002" });
  const unsent: Request = { ...answered, state: "answered", events: [...answered.events, { event: "answered", at: at(80), by: "user", text: "Yes, under the subtotal." }, { event: "reminded", at: at(79), by: "board", text: "answer not delivered to the asking thread", reason: "send failed" }] };
  // The Held lane (0086/D): 0001 held by the user, with its PR to merge and a question the PM forwarded; 0005 held by a PM for
  // its programme. 0025 (above) is paused for a limit.
  const cookie = newRecord({ id: "0001/B", kind: "decision", text: "Keep the session in a cookie or in the database?", at: at(40), thread: "demo-coordinator", code: "q-f003", to: "pm", pm: "demo-pm-1" });
  const held: Request = { ...cookie, to: "user", forwarded: at(38), events: [...cookie.events, { event: "forwarded", at: at(38), by: "pm" }] };
  const mine = holdRecord("0001", { words: "Freeze for the T3 restart: nothing may write", who: "user", waitsFor: "the T3 restart", thread: "demo-coordinator-thread", at: new Date(at(3)) });
  const theirs = holdRecord("0005", { words: "iOS beta waits until the App Store account is approved", who: "pm", waitsFor: "the App Store account", thread: "demo-pm-3", at: new Date(at(235)) }, "ios-beta");
  // 0001's hold is being counted (0086/E, frame 4c): the reviewer answered Held, the worker and the coordinator still work, and the
  // PM was told; the hold text to a researcher didn't go.
  const link = (id: string): string => `https://app.t3.codes/threads/demo/${id}`;
  const targets: PauseTarget[] = [
    { thread: "demo-coordinator", kind: "coordinator", item: "0001", link: link("demo-coordinator") },
    { thread: "demo-worker-1b", kind: "worker", item: "0001/B", link: link("demo-worker-1b") },
    { thread: "demo-reviewer-1a", kind: "reviewer", item: "0001/A", link: link("demo-reviewer-1a") },
    { thread: "demo-researcher-1b", kind: "researcher", item: "0001/B", link: null },
    { thread: "demo-pm-1", kind: "pm", item: "0001", link: null },
  ];
  const counting = { sent: at(2), outcome: "pausing" as const, answered: 0, total: 4, got: ["demo-reviewer-1a"], failed: ["demo-researcher-1b"], noAnswer: [], reason: null };
  // 0038 is in working-product's line and held on its own by its PM: it shows in Held, keeps its place folded in the line, and stays
  // held when the programme is released (0180). The programme itself is held by its plan's `hold:` line (demoPlans).
  const inLine = holdRecord("0038", { words: "Waits for the staging database to be rebuilt", who: "pm", waitsFor: "the staging rebuild", thread: "demo-pm-1", at: new Date(at(25)) });
  const pauses = new Map([...(sig.pauses ?? []), [inLine.braid, inLine], [mine.braid, { ...mine, targets, replies: counting }], [theirs.braid, { ...theirs, targets: [{ thread: "demo-coordinator-5", kind: "coordinator" as const, item: "0005", link: null }, { thread: "demo-worker-5a", kind: "worker" as const, item: "0005/A", link: null }], replies: { sent: at(234), outcome: "paused" as const, answered: 2, total: 2, got: ["demo-coordinator-5", "demo-worker-5a"], failed: [], noAnswer: [], reason: null } }]]);
  // 0010's PR is handed over, so To Review keeps a card of its own now that 0001 is held.
  const handover = newRecord({ id: "0010/A", kind: "review", text: "review PR #19 at 0000019", pr: 19, head: demoHead(19), at: at(50), thread: "demo-coordinator", code: "q-f004" });
  // Threads waiting on the user in T3 (0086/K): 0009/B's worker on a permission prompt (0003/A's keeps the generic agent question), and inbox-sweep's 0006 coordinator on a
  // question asked in T3, which the programme card names ("The PM needs you").
  const approval = newRecord({ id: "0009/B", kind: "action", text: "A worker waits for your approval in T3", context: `**Who:** braid 0009 Sample reports · worker of 0009/B\n\nStopped since ${at(26).slice(0, 10)} ${at(26).slice(11, 16)} UTC.\n\nOpen the thread in T3 ↗: approve or answer it there; braid never approves. The board closes this request when T3 no longer shows it.`, at: at(26), thread: "demo-4", code: "q-f005", words: "amber kettle", doneWhen: "t3:demo-4" });
  const inT3 = newRecord({ id: "0006", kind: "action", text: "Which audit events should be kept longer than 90 days?", context: `**Who:** PM of inbox-sweep · braid 0006 Sample audit log · coordinator\n\nStopped since ${at(7).slice(0, 10)} ${at(7).slice(11, 16)} UTC.\n\nOpen the thread in T3 ↗: approve or answer it there; braid never approves. The board closes this request when T3 no longer shows it.`, at: at(7), thread: "demo-6", code: "q-f006", words: "quiet harbor", doneWhen: "t3:demo-6/req-1" });
  // 0034 runs despite working-product's hold: the user chose "Only 0034" (0180).
  const holdFacts = { ...NO_FACTS, despite: new Map([["0034", new Map([["working-product", now.getTime() - 20 * MIN]])]]) };
  // Snoozes (0183/C): a question of 0002 snoozed to next Monday (its card keeps its lane and says so), a merge request and a T3
  // approval snoozed to tomorrow, the programme release-notes snoozed with its PM's question, and a question of 0006 back from a
  // snooze that ended ten minutes ago.
  const snoozedQ = newRecord({ id: "0002/A", kind: "question", text: "Should the search page remember its last query?", at: at(60), thread: "demo-coordinator", code: "q-f007", words: "still meadow" });
  const snoozedMerge = newRecord({ id: "0035", kind: "review", text: "review PR #23 at 0000023", pr: 23, head: demoHead(23), at: at(70), thread: "demo-co-0035", code: "q-f008", words: "paper lantern" });
  const snoozedT3 = newRecord({ id: "0002/C", kind: "action", text: "A reviewer waits for your approval in T3", context: `**Who:** braid 0002 Sample search · reviewer of 0002/C\n\nOpen the thread in T3 ↗: approve or answer it there; braid never approves.`, at: at(15), thread: "demo-7", code: "q-f009", words: "copper finch", doneWhen: "t3:demo-7" });
  const notes = newRecord({ id: "pm/release-notes", kind: "decision", text: "Write the release notes per braid, or one page per release?", at: at(100), thread: "demo-pm-6", code: "q-f010", words: "velvet comet", by: "pm", options: ["Per braid", "One page per release"] });
  const back = newRecord({ id: "0006", kind: "decision", text: "Keep the spike's benchmark scripts in the repository?", at: at(180), thread: "demo-coordinator", code: "q-f011", words: "silver otter" });
  const ago = (minutes: number): string => new Date(now.getTime() - minutes * MIN).toISOString();
  const ahead = (days: number): string => {
    const d = new Date(now.getTime() + days * 86_400_000);
    d.setHours(9, 0, 0, 0);
    return d.toISOString();
  };
  const snoozes = new Map([
    ["q-f007", { at: ago(30), by: "user" as const, until: ahead(7 - ((now.getDay() + 6) % 7)), via: "board" as const }],
    ["q-f008", { at: ago(25), by: "user" as const, until: ahead(1), via: "board" as const }],
    ["q-f009", { at: ago(10), by: "user" as const, until: ahead(1), via: "board" as const }],
    ["pm/release-notes", { at: ago(90), by: "user" as const, until: ahead(3), via: "cli" as const }],
    ["q-f011", { at: ago(1440), by: "user" as const, until: ago(10), via: "board" as const }],
  ]);
  const snoozedOnes = [snoozedQ, snoozedMerge, snoozedT3, back];
  return { ...sig, pauses, holdFacts, snoozes, requests: new Map([...sig.requests, [forwarded.id, forwarded], [handover.id, handover]]), open: [...(sig.open ?? []), forwarded, held, handover, approval, inT3, ...snoozedOnes], programmes: [...(sig.programmes ?? []), notes], closed: [unsent, ...(sig.closed ?? [])] };
}

/**
 * What `braid board --demo` adds so the Questions panel shows every kind of row (0205/C): `demoShown` with a few alarms that have
 * climbed (two to you, two still with an agent), a silent PM, a weekly limit and an accepted PR nobody asked the merge of.
 */
export function demoRows(sig: ReadSignals = demoShown()): ReadSignals {
  const now = sig.now;
  const at = (minutes: number): string => new Date(now.getTime() - minutes * MIN).toISOString();
  /** By alarm name: minutes since the fault began, and since its coordinator and PM were told. */
  const faults: Readonly<Record<string, readonly [since: number, coordinator: number | null, pm: number | null]>> = {
    "0045-A-checks": [95, 80, 65],
    "0043-A-stall": [70, 60, 45],
    "pm-site-search-stall": [40, null, 30],
    "0044-A-merge": [80, null, 70],
    "0011-coordinator-long-demo-6": [25, null, 6],
    "0027-resume": [17, 7, null],
  };
  const climb: NonNullable<ReadSignals["climb"]> = (f) => {
    const found = faults[f.name];
    if (found === undefined) {
      return null;
    }
    const [since, coordinator, pm] = found;
    const seen: Record<string, string> = {};
    for (const [role, minutes] of [["coordinator", coordinator], ["pm", pm]] as const satisfies readonly (readonly [Role, number | null])[]) {
      if (minutes !== null) {
        seen[toldKey(f, role)] = at(minutes);
      }
    }
    // A sample fault has a coordinator and a PM to tell, whatever the demo's T3 lists.
    return climbOf({ ...f, since: at(since), agents: f.selfPm === true ? [{ role: "pm", thread: "demo-pm-2" }] : [{ role: "coordinator", thread: "demo-coordinator" }, { role: "pm", thread: "demo-pm-1" }] }, seen, now);
  };
  const weekly: Pause = {
    braid: "0042", provider: "Claude_Sample", window: "seven_day", label: "Weekly", usedPercent: 98, resetsAt: at(-3 * 1440), resumeAt: at(-3 * 1440 - 5), task: null, thread: "", by: "board", at: at(50),
    targets: [{ thread: "demo-coordinator-42", kind: "coordinator", item: "0042" }],
    replies: { sent: at(50), outcome: "paused", answered: 1, total: 1, got: ["demo-coordinator-42"], failed: [], noAnswer: [], reason: null },
  };
  const accepted = { id: "0044/A", events: [{ kind: "accepted" as const, at: at(80), head: demoHead(24), review: "", thread: null }] };
  return {
    ...sig,
    climb,
    pauses: new Map([...(sig.pauses ?? []), [weekly.braid, weekly]]),
    lifecycle: new Map([...(sig.lifecycle ?? []), [accepted.id, accepted]]),
    alarm: (id, reason, holds, fault) => (holds === true && fault !== undefined && faults[fault.name] !== undefined ? at(faults[fault.name]?.[0] ?? 0) : sig.alarm(id, reason, holds, fault)),
  };
}

/** `demoGithub`, the accepted PR `demoRows` waits on the merge of and the failing one of its alarm. */
export function demoRowsGithub(): Github {
  const gh = demoGithub();
  return { ...gh, prs: new Map([...gh.prs, ["0044/A", pr(24, "open", "passing")], ["0045/A", pr(25, "open", "failing")]]) };
}

/** `demoT3` with the idle PM of the silent programme `demoRowsPlans` adds. */
export function demoRowsT3(down = false, now: Date = new Date()): T3 {
  const t3 = demoT3(down, now);
  const idle = (n: string): [string, T3Coordinator] => [n, { id: `demo-co-${n}`, link: `https://t3.example/thread/demo-co-${n}`, provider: "Claude_Everix", model: "claude-opus-5-5" }];
  return down ? t3 : { ...t3, idleCoordinators: new Map([...(t3.idleCoordinators ?? []), idle("0043"), idle("0044"), idle("0045")]), states: new Map([...(t3.states ?? []), ["demo-pm-7", "idle"]]), links: new Map([...(t3.links ?? []), ["demo-pm-7", "https://t3.example/thread/demo-pm-7"]]) };
}

/** `demoPlans` and a programme whose PM says nothing: nothing of it runs and it asked for nothing. */
export function demoRowsPlans(now: Date = new Date()): PlanRead[] {
  const silent = planOf("site-search", "pm/site-search", plan(["programme: site-search", "title: Site search", "goal: Search over the help pages", "thread: demo-pm-7", "limit: 1", "state: running", "next: P1 search index", "rows:", "  - P1 | - | Search index | planned"]));
  return [...demoPlans(now), { ...silent, context: DEMO_AUTONOMY }];
}

/** The requests and broke alarms of the demo, as of `now`: every kind of request, both alarms. Nothing is read or written. */
export function demoSignals(now: Date = new Date()): ReadSignals {
  const at = (minutes: number): string => new Date(now.getTime() - minutes * MIN).toISOString();
  let n = 0;
  const request = (id: string, kind: Request["kind"], text: string, minutes: number, extra: Partial<NewRequest> = {}): Request => newRecord({ id, kind, text, at: at(minutes), thread: null, code: `q-d${String((n += 1)).padStart(3, "0")}`, ...extra });
  /** A request that ended `minutes` ago: answered by the user or the PM, withdrawn, or met. */
  const closed = (id: string, text: string, opened: number, ended: number, end: { state: "answered" | "withdrawn" | "met"; by: "user" | "pm" | "coordinator" | "board"; text?: string; reason?: string }, extra: Partial<NewRequest> = {}): Request => {
    const r = request(id, "question", text, opened, extra);
    return { ...r, state: end.state, events: [...r.events, { event: end.state, at: at(ended), by: end.by, ...(end.text === undefined ? {} : { text: end.text }), ...(end.reason === undefined ? {} : { reason: end.reason }) }] };
  };
  const requests: Request[] = [
    request("0001/B", "review", "review PR #12 at 0000012", 120, { pr: 12, head: demoHead(12), thread: "demo-coordinator" }),
    request("0003/B", "decision", "Decide: approve the PDF layout (approve-layout)", 60, { key: "approve-layout" }),
    request("0003/C", "review", "review PR #17 at 0000011", 180, { pr: 17, head: demoHead(17) }),
    request("0004/B", "question", "Which rounding rule should refunds use, half-up or banker's?", 35, { context: "Refunds are rounded to cents. The invoices round **half-up**; banker's rounding would make a refund differ from its invoice by a cent now and then.", options: ["Half-up, as the invoices do", "Banker's rounding"] }),
    request("0006", "decision", "Decide: which spike option to build (spike-direction)", 120, { key: "spike-direction" }),
    request("0007", "plan", "Approve the plan: 3 strands, A to C", 20, {
      context: "Sample import needs three pieces, in order:\n\n- **A** the parser\n- **B** the mapper\n- **C** the report page\n\nAbout 900 lines in 14 files. Nothing runs until you answer.",
      options: ["Approve the plan as it is", "Approve, but drop strand C (the report page)", "Don't start yet: I want to read the plan"],
    }),
    // A strand's question the PM answers first: its strand row keeps its lane and shows the teal "The PM is handling" line, with 🧭; the braid card only counts it in its chip.
    request("0009/A", "question", "Should the report totals include refunds?", 3, { to: "pm", pm: "demo-pm-1" }),
  ];
  // 0004/B has three open requests: the question above, this one and the PM's.
  requests.push(request("0004/B", "question", "Does a refund of a partly paid order go to the card or to credit?", 20));
  const asks: Request[] = [request("0004/B", "action", "install the runner on the build machine", 8, { by: "pm" })];
  // A request to another braid's coordinator: not the user's; the asking braid's card shows it quietly, with its "done when".
  // The wait was reminded once, and 0002's coordinator gave an estimate: the Requests tab lists both.
  const wait = request("0009", "question", "Can search ship before reports?", 120, { to: "0002", doneWhen: "braid:0002" });
  const waits: Request[] = [
    {
      ...wait,
      eta: at(-90),
      events: [...wait.events, { event: "reminded", at: at(60), by: "board", text: "sent to the 0002 coordinator" }, { event: "eta", at: at(50), by: "coordinator", text: at(-90), reason: "after strand 0002/C merges" }],
    },
  ];
  const ended: Request[] = [
    closed("0004/A", "Which tax table should it load?", 300, 280, { state: "answered", by: "user", text: "B: the 2026 table." }),
    closed("0009", "Should totals include refunds?", 240, 235, { state: "answered", by: "pm", text: "Yes, net of refunds.", reason: "the goal says totals as the customer sees them" }),
    closed("0004/B", "Which locale for the invoice dates?", 200, 190, { state: "withdrawn", by: "coordinator", text: "the brief already says en-GB" }),
    closed("0003/A", "Wait for the search index", 1500, 1400, { state: "met", by: "board", text: "PR #31 merged" }, { to: "0002", doneWhen: "pr:31" }),
  ];
  // `launch-v1` was closed by the user (its close request, read as Finished with who and when); `docs-site` has every row done and offers Close.
  ended.push(closed("pm/launch-v1", "launch-v1 is finished: close it?", 120, 100, { state: "answered", by: "user", text: "A. Close" }, { by: "pm", thread: "demo-pm-4", key: "programme-close", options: ["Close", "Not yet"] }));
  const programmes: Request[] = [
    request("pm/working-product", "decision", "Should the export ship before billing? A. Yes: export first, billing after B. No: billing first C. Both at once, with the limit raised to 3", 12, { by: "pm", thread: "demo-pm-1" }),
    request("pm/working-product", "question", "Run the inbox sweep now, or after billing?", 5, { by: "pm", thread: "demo-pm-1" }),
  ];
  // Closed without an answer: one dismissed, one acknowledged; both read under Decided.
  ended.push(closed("0004/B", "Should refunds show on the invoice PDF?", 330, 320, { state: "withdrawn", by: "user", text: DISMISSED }));
  const seen = closed("0006", "The spike's notes are in its report; read them when you like.", 400, 380, { state: "answered", by: "user", text: ACKNOWLEDGED });
  ended.push({ ...seen, kind: "look" });
  // Decided lists a programme's answered requests too: no item's Requests tab does.
  ended.push(closed("pm/working-product", "Should billing wait for the export?", 900, 880, { state: "answered", by: "user", text: "A. Yes: export first, billing after" }, { by: "pm", thread: "demo-pm-1" }));
  // A sprinter's fix handed over for your merge (0134); made last, so the other samples keep their codes.
  requests.push(request("0029", "review", "merge PR #20 at 0000014", 8, { pr: 20, head: demoHead(20), thread: "demo-sprinter-29" }));
  // The queued braids (0145), made after the others so their codes stay: three for the PM's go (0033's until time passed), one on the PM.
  const until = (minutes: number): string => new Date(now.getTime() + minutes * MIN).toISOString();
  const queued = (id: string, text: string, minutes: number, ahead: number): Request => request(id, "question", text, minutes, { to: "self", doneWhen: `time:${until(ahead)}`, queue: { for: "pm", until: until(ahead) }, thread: `demo-co-${id}`, pm: "demo-pm-1" });
  waits.push(queued("0031", "the PM's go for strand 0031/B when a slot frees", 180, 20 * 60), queued("0032", "the PM's go at the build slot", 300, 5 * 1440), queued("0033", "after the demo, the PM's order", 1440, -30));
  requests.push(request("0034", "review", "review PR #22 at 0000016", 25, { pr: 22, head: demoHead(22), thread: "demo-co-0034", to: "pm", pm: "demo-pm-1" }));
  // Requests for the Questions panel's grouping and filters (0166/A): a request of 0006 (programme inbox-sweep) that its PM hasn't answered for three hours (it escalates to you), and an FYI.
  requests.push(request("0006", "question", "Should the audit log keep failed sign-ins for a year?", 190, { to: "pm", pm: "demo-pm-2", context: "Failed sign-ins are about 2% of the sample events. A year of them doubles the log.", options: ["Keep them a year", "Keep them 90 days"] }));
  requests.push(request("0009", "look", "Report totals now include refunds (the PM decided).", 110));
  // A programme whose braids are all done, nothing in its line: its PM's own question stops it (0183/B, "stops programme" only when true).
  programmes.push(request("pm/docs-site", "decision", "Publish the docs site now, or wait for the search page?", 45, { by: "pm", thread: "demo-pm-5", options: ["Publish now", "Wait for the search page"], context: "Every row of docs-site is done. The search page of 0005 would make the site easier to use, and isn't planned yet." }));
  const began: Readonly<Record<string, number>> = { "0002/B": 14, "0004/A": 25, "demo/inbox-sweep pm": 14 };
  return {
    now,
    requests: new Map(requests.map((r) => [r.id, r])),
    asks: new Map(asks.map((r) => [r.id, r])),
    open: [...requests, ...asks].sort((a, b) => b.at.localeCompare(a.at)),
    programmes,
    waits,
    closed: ended,
    pauses: new Map(demoPauses(now).map((p) => [p.braid, p])),
    // 0040 was dropped (in Done, marked): its event on the record branch says why and when.
    lifecycle: new Map([["0040", { id: "0040", events: [{ kind: "dropped" as const, at: new Date(now.getTime() - 3.5 * 86_400_000).toISOString(), why: "Replaced by the CSV export of 0003", thread: null }] }]]),
    alarm: (id, _reason, holds) => (holds === true && began[id] !== undefined ? at(began[id] ?? 0) : null),
    doneAt: (folder) => {
      const days = DONE_DAYS[/^braids\/(\d{4})-/.exec(folder)?.[1] ?? ""];
      return days === undefined ? null : new Date(now.getTime() - days * 86_400_000).toISOString();
    },
    commit() {},
  };
}

/** Sample inbox entries: leftovers from different sources (one passed over once) and ideas, one long. */
export function demoInbox(): InboxData {
  return {
    note: null,
    leftovers: [
      { kind: "leftover", id: "2026-11-18-k3fa", title: "`braid note --from` rejects \"review 0012/A\" with a trailing space", text: "Found in the review of PR #118. `parseFrom` trims nothing, so a pasted `review 0012/A ` fails with \"unknown source\". Where: `src/commands/inbox.ts`. Why it matters: the coordinator pastes sources from chat.", from: "review 0012/A", ref: ["PR #118 comment on inbox.ts:41"], age: "2h", passed: 0, planning: null },
      { kind: "leftover", id: "2026-11-17-p9zx", title: "Windows: `braid inbox show` prints the item folder with backslashes", text: "The report of 0020/A names it under Open. Output is correct but docs/cli.md shows forward slashes; pick one and say so.", from: "0020/A", ref: [], age: "1d", passed: 0, planning: null },
      { kind: "leftover", id: "2026-11-16-r7ab", title: "README install section still says Node 24", text: "Seen while writing the PR body of #124. The engines field says `>=26.13.0 <27`.", from: "PR #124", ref: [], age: "2d", passed: 0, planning: null },
      { kind: "leftover", id: "2026-11-12-m2qe", title: "Board: the Merge confirmation lists checks in a random order", text: "From `For later items:` of 0009/C. Sort by name so the same PR always reads the same.", from: "0009/C", ref: ["PR #96"], age: "6d", passed: 1, planning: null },
    ],
    ideas: [
      { kind: "idea", id: "2026-11-18-q1wd", title: "A \"what changed since I looked\" view", text: "When I come back after a day, I want one place that says which braids moved lane since my last visit, newest first.\n\n- Not a notification feed: it is read when I open the board.\n- Could be a mark on the cards instead of a page.\n\nUnsure whether the board should remember my last visit (a cookie) or `braid recap` should.", from: null, ref: [], age: "40m", passed: 0, planning: null },
      { kind: "idea", id: "2026-11-15-w8nn", title: "Run two workers at once on independent strands", text: "Strands without a dependency between them could run in parallel. The board would show two wrenches on the braid.", from: null, ref: [], age: "3d", passed: 0, planning: null },
      { kind: "idea", id: "2026-11-10-t5cc", title: "Phone board: swipe between lanes", text: "The phone layout stacks the lanes; swiping would be faster.", from: null, ref: [], age: "8d", passed: 0, planning: null },
    ],
  };
}

/** `braid board --demo-not-ready`: a project with problems, for the note above the lanes. */
export function demoProblems(): Problem[] {
  return [
    { key: "no-braids", reason: "it has backlog/ but no braids/", todo: "run braid import-backlog" },
    { key: "braid-md", reason: "BRAID.md has no gate, ci in its front matter", todo: "add gate, ci to BRAID.md" },
    { key: "github", reason: "GitHub can't be read (gh is not logged in; run gh auth login)", todo: GITHUB_TODO },
  ];
}

// The second and third sample projects of `braid board --demo` (docs/board.md, "Several projects"): a small
// project with a question waiting and a PR in review, and one that isn't ready for braid.

const API_FILES: Readonly<Record<string, string>> = {
  "braids/0001-rate-limits/brief.md": brief("0001", "Rate limits per key", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0001-rate-limits/A-counter/brief.md": brief("0001/A", "Request counter", "Done", "order: 1\n"),
  "braids/0001-rate-limits/B-headers/brief.md": brief("0001/B", "Limit headers", "In Progress", "order: 2\n"),
  "braids/0002-token-rotation/brief.md": brief("0002", "Token rotation", "In Progress", "labels:\n  - tier:S\n"),
  "braids/0003-openapi-docs/brief.md": brief("0003", "OpenAPI docs", "To Do", "labels:\n  - tier:S\n"),
  "braids/0004-health-check/brief.md": brief("0004", "Health check endpoint", "Done", "labels:\n  - tier:S\n"),
};

/** The `api` sample project's braids. */
export function apiTree(): Tree {
  return filesTree(API_FILES);
}

export function apiBraids(): Braid[] {
  return loadTree(apiTree());
}

export function apiGithub(): Github {
  return {
    status: { state: "ok" },
    prs: new Map([
      ["0001/A", pr(41, "merged", "passing")],
      ["0002", pr(43, "open", "passing")],
      ["0004", pr(40, "merged", "passing")],
    ]),
  };
}

/** T3 runs no agent of the `api` project; its PM thread runs. */
export function apiT3(): T3 {
  return { status: { state: "ok" }, threads: new Map(), states: new Map([["api-pm-1", "running"]]), links: new Map([["api-pm-1", "https://t3.example/thread/api-pm-1"]]) };
}

const plan = (fields: readonly string[], log: readonly string[] = []): string =>
  `---\n${fields.join("\n")}\n---\n\n# PM plan\n\nThe decisions and the change log, for people.\n${log.length === 0 ? "" : `\n## Change log\n\n${log.map((l) => `- ${l}\n`).join("")}`}`;

/** The presets the demo's autonomy controls offer (0173/B); the demo reads no repository. */
const DEMO_AUTONOMY: AutonomyContext = {
  fallback: "steady",
  presets: [
    { name: "careful", summary: "Asks you before each merge and each next item", mergesMain: false },
    { name: "steady", summary: "Merges strands itself; merges into main are yours", mergesMain: false },
    { name: "free", summary: "Merges into main too and logs its decisions; security comes to you", mergesMain: true },
  ],
};

/**
 * The demo's programmes: `working-product` asks you (its request is in `demoSignals`), `inbox-sweep` is stalled (its PM is
 * idle and none of its braids runs), `ios-beta` is held (its braid 0005 shows paused), `launch-v1` was closed by the user (the Finished group;
 * its braids carry the 🧭 tag in Done), `docs-site` has every row done and offers Close.
 */
/** The launch records of working-product's sprinters (0134): they tie 0028 to 0030 to its programme. */
const SPRINTERS = ["0028", "0029", "0030"].map((braid) => ({ braid, thread: `demo-sprinter-${braid.slice(2)}` }));

export function demoPlans(now: Date = new Date()): PlanRead[] {
  const records = SPRINTERS.map((s) => ({ id: s.braid, thread: s.thread, at: new Date(now.getTime() - 60 * MIN).toISOString(), role: "sprinter" as const, pm: "demo-pm-1" }));
  return tieSprinters(demoPlanFiles(now), records, (b) => b === "0030").map((p) => ({ ...p, context: DEMO_AUTONOMY }));
}

function demoPlanFiles(now: Date): PlanRead[] {
  const since = new Date(now.getTime() - 95 * MIN).toISOString();
  return [
    planOf("inbox-sweep", "pm/inbox-sweep", plan(["programme: inbox-sweep", "title: Inbox sweep", "goal: Turn the inbox ideas into braids or close them", "thread: demo-pm-2", "limit: 2", "state: running", "next: P3 audit trail, after 0012", "rows:", "  - P1 | 0006 | Sample audit log | running", "  - P2 | 0012 | Sample CSV import | planned", "  - P3 | - | Audit trail | planned"])),
    planOf("ios-beta", "pm/ios-beta", plan(["programme: ios-beta", "title: iOS beta", "goal: An iOS beta on TestFlight", "thread: demo-pm-3", "limit: 1", "state: held", `hold: ${since} wait until the App Store account is approved`, "rows:", "  - P1 | 0005 | Sample themes | running", "  - P2 | - | TestFlight build | planned"])),
    planOf("launch-v1", "pm/launch-v1", plan(["programme: launch-v1", "title: Launch v1", "goal: The first public release", "thread: demo-pm-4", "state: running", "rows:", "  - P1 | 0014 | Sample reports v2 | done", "  - P2 | 0015 | Sample billing v2 | done"])),
    planOf("release-notes", "pm/release-notes", plan(["programme: release-notes", "title: Release notes", "goal: Release notes for every release", "thread: demo-pm-6", "state: running", "rows:", "  - P1 | - | Release notes page | planned", "  - P2 | 0041 | Sample invoice layout | running", "  - P3 | 0042 | Sample help pages | running"])),
    planOf("docs-site", "pm/docs-site", plan(["programme: docs-site", "title: Docs site", "goal: A searchable documentation site", "thread: demo-pm-5", "state: running", "rows:", "  - P1 | 0016 | Sample search v2 | done", "  - P2 | 0017 | Sample login v2 | done", `autonomy: free until ${new Date(now.getTime() - 30 * MIN).toISOString()} then steady`], [`${now.toISOString().slice(0, 10)}: autonomy: none → free until ${new Date(now.getTime() - 30 * MIN).toISOString()} then steady, by the user`])),
    planOf(
      "working-product",
      "pm/working-product",
      plan([
        "programme: working-product",
        "title: Working product",
        "goal: A working product per the specs: sign in, search, export and bill",
        "thread: demo-pm-1",
        "limit: 3",
        "state: running",
        "next: P4 Packaging, after 0003 merges",
        "digest: 20:03 · 1 done · 3 running · 7 PM decisions since 18:31",
        "rows:",
        "  - P0 | 0008 | Sample mail | done",
        "  - P1 | 0001 | Sample login flow | running",
        "  - P2 | 0002 | Sample search | running",
        "  - P3 | 0003 | Sample export | running",
        "  - P5 | 0004 | Sample billing | running",
        "  - P4 | - | Packaging for Windows | planned",
        "  - P6 | - | Settings and first run | planned",
        "  - P7 | 0031 | Sample settings tabs | running",
        "  - P8 | 0032 | Sample nightly build | running",
        "  - P9 | 0033 | Sample onboarding tour | running",
        "  - P10 | 0034 | Sample upload retry | running",
        "  - P11 | 0035 | Sample saved searches | queued",
        "  - P12 | 0036 | Sample bulk edit | queued",
        "  - P13 | 0038 | Sample staging data refresh | queued",
        "  - P14 | 0037 | Sample keyboard shortcuts | queued",
        "  - P15 | 0039 | Sample offline mode | backlog",
        "  - P16 | 0040 | Sample legacy export | dropped",
        "  - P17 | 0013 | Sample audit trail | running",
        // Held for a usage pause (0180): one line, nothing on the braids. 0013, still running, was put at the front by the hold; 0037 came after it.
        `hold: ${new Date(now.getTime() - 35 * MIN).toISOString()} usage pause: the weekly limit is nearly used up (held by the user; waits for the reset on Monday 09:00)`,
        "queue:",
        `  - 0013 ${new Date(now.getTime() - 35 * MIN).toISOString()}`,
        `  - 0035 ${new Date(now.getTime() - 50 * MIN).toISOString()}`,
        `  - 0036 ${new Date(now.getTime() - 40 * MIN).toISOString()}`,
        `  - 0038 ${new Date(now.getTime() - 30 * MIN).toISOString()}`,
        `  - 0037 ${new Date(now.getTime() - 20 * MIN).toISOString()}`,
        `autonomy: free until ${new Date(now.getTime() + 3 * 60 * MIN).toISOString()} then steady`,
      ], [`2026-12-15: autonomy: free until 2026-12-15T12:00:00+01:00 → none, by the PM`, `${now.toISOString().slice(0, 10)}: autonomy: none → free until ${new Date(now.getTime() + 3 * 60 * MIN).toISOString()} then steady, by the user`]),
    ),
  ];
}

/** The `api` project's programmes: one with the same slug as the demo project's (they stay apart), and a plan that doesn't parse. */
export function apiPlans(): PlanRead[] {
  return [
    planOf("broken-plan", "origin/pm/broken-plan", plan(["programme: broken-plan", "title: Broken plan", "goal: A plan the PM wrote wrong", "state: paused"])),
    planOf("working-product", "pm/working-product", plan(["programme: working-product", "title: Working API", "goal: The public API, limited and documented", "thread: api-pm-1", "limit: 2", "state: running", "next: P3 OpenAPI docs, after 0002 merges", "rows:", "  - P0 | 0004 | Health check endpoint | done", "  - P1 | 0001 | Rate limits per key | running", "  - P2 | 0002 | Token rotation | running", "  - P3 | 0003 | OpenAPI docs | planned", "  - P4 | 0006 | Usage export | queued", "  - P5 | - | Billing hooks | planned", "queue:", "  - 0006"])),
  ];
}

/** `api`: a question on 0001/B and 0002's PR handed over for review. */
export function apiSignals(now: Date = new Date()): ReadSignals {
  const at = (minutes: number): string => new Date(now.getTime() - minutes * MIN).toISOString();
  const requests: Request[] = [
    newRecord({ id: "0001/B", kind: "question", text: "Send Retry-After in seconds or as a date?", at: at(15), thread: null, code: "q-a001", options: ["Seconds", "An HTTP date"], context: "`Retry-After` may be either. Seconds need no clock on the client." }),
    newRecord({ id: "0002", kind: "review", text: "review PR #43 at 000002b", at: at(50), thread: "api-coordinator", code: "q-a002", pr: 43, head: demoHead(43) }),
  ];
  return {
    now,
    requests: new Map(requests.map((r) => [r.id, r])),
    alarm: () => null,
    doneAt: (folder) => (folder.startsWith("braids/0004-") ? new Date(now.getTime() - 2 * 86_400_000).toISOString() : null),
    commit() {},
  };
}

/** What only the `api` member adds for the Questions panel: a braid whose strands depend on each other, and one Done strand. */
const API_PANEL_FILES: Readonly<Record<string, string>> = {
  ...API_FILES,
  "braids/0005-search/brief.md": brief("0005", "Search", "In Progress", "labels:\n  - tier:M\n"),
  "braids/0005-search/A-index/brief.md": brief("0005/A", "Search index", "In Progress", "order: 1\n"),
  "braids/0005-search/B-query/brief.md": brief("0005/B", "Search query", "To Do", "order: 2\ndependencies:\n  - 0005/A\n"),
  "braids/0005-search/C-page/brief.md": brief("0005/C", "Search page", "To Do", "order: 3\ndependencies:\n  - 0005/A\n"),
  "braids/0005-search/D-accents/brief.md": brief("0005/D", "Accented letters", "In Progress", "order: 4\n"),
  "braids/0005-search/E-spike/brief.md": brief("0005/E", "Spike: search engines", "Done", "order: 5\n"),
  // In working-product's line (0183/B): its coordinator's question folds under Not active until it starts.
  "braids/0006-usage-export/brief.md": brief("0006", "Usage export", "To Do", "labels:\n  - tier:S\n"),
  // A brief braid can't read (0150): a status it doesn't accept. Its card is marked, and the project's note lists the error.
  "braids/0003-openapi-docs/A-spec/brief.md": brief("0003/A", "Spec page", "In Review", "order: 1\n"),
};

export function apiPanelTree(): Tree {
  return filesTree(API_PANEL_FILES);
}

/** `apiSignals` and the Questions panel's other ranks: escalated, several items, nothing waiting (a Done strand), a look; and Decided with the PM's reason. */
export function apiPanelSignals(now: Date = new Date()): ReadSignals {
  const base = apiSignals(now);
  const at = (minutes: number): string => new Date(now.getTime() - minutes * MIN).toISOString();
  const ask = (code: string, words: string, id: string, kind: Request["kind"], text: string, minutes: number, extra: Partial<NewRequest> = {}): Request => newRecord({ id, kind, text, at: at(minutes), thread: "api-coordinator", code, words, ...extra });
  const open = [
    ask("q-9d3h", "brave fox", "0005/D", "question", "Should search match accented letters (café finds cafe)?", 24, { to: "pm", pm: "api-pm-1", context: "The index stores words as typed. Folding accents changes the index and the query, and means one rebuild.", options: ["Yes: fold accents in the index and the query", "No: exact letters only", "Only for French and German"] }),
    ask("q-7k2m", "calm otter", "0005/A", "decision", "Keep the search index in memory or in a file?", 9, { context: "The API runs as one process today. A file lets a restart skip the rebuild, and is one more thing to back up.", options: ["In memory, rebuilt at start", "In a file beside the database"] }),
    ask("q-2fhn", "quiet lark", "0005/E", "question", "Keep the spike's benchmark scripts in the repository?", 190),
    ask("q-1m9x", "gold seal", "0003", "look", "Token rotation goes next; the OpenAPI docs wait unless you say otherwise.", 300),
    ask("q-4e6t", "dusty owl", "0001", "look", "The rate-limit headers are live on the test site.", 40),
  ];
  // The PM's questions say what they are about (0183/B): a strand, a braid, a plan row with no braid yet, or only the programme;
  // one about a braid never started folds under Not active, one it can't start without (--before-start) stays with "can't start".
  const pm = (code: string, words: string, text: string, minutes: number, extra: Partial<NewRequest> = {}): Request => newRecord({ id: "pm/working-product", by: "pm", kind: "decision", text, at: at(minutes), thread: "api-pm-1", code, words, ...extra });
  const programmes = [
    pm("q-6a1b", "plain heron", "Should the limit headers give the window in seconds?", 6, { about: "0001/B", options: ["Seconds", "An HTTP date"] }),
    pm("q-6a2c", "warm pebble", "Rotate tokens on each deploy, or once a day?", 14, { about: "0002", kind: "question" }),
    pm("q-6a3d", "green kite", "Should billing hooks come before the usage export?", 22, { about: "P5" }),
    pm("q-6a4e", "still brook", "Publish the API changelog weekly, or with each release?", 30),
    pm("q-6a5f", "late finch", "OpenAPI 3.1 or 3.0 for the docs?", 70, { about: "P3" }),
    pm("q-6a6g", "round acorn", "Which host for the docs: the repository's pages or the website?", 55, { about: "0003", beforeStart: true, kind: "question" }),
  ];
  open.push(ask("q-6a7h", "soft drum", "0006", "question", "Export usage per key, or per account?", 80));
  const answered = (r: Request, minutes: number, by: "user" | "pm", text: string, reason?: string): Request => ({ ...r, state: "answered", events: [...r.events, { event: "answered", at: at(minutes), by, text, ...(reason === undefined ? {} : { reason }) }] });
  return {
    ...base,
    requests: new Map([...base.requests, ...open.map((r) => [r.id, r] as const)]),
    programmes,
    closed: [
      answered(ask("q-2c4v", "swift moth", "0002", "question", "How long does an old token keep working?", 1100), 1050, "user", "24 hours, and log each use"),
      answered(ask("q-5r8k", "mellow ibis", "0001/B", "question", "Should a limited request count against the key?", 200), 190, "pm", "No: only accepted requests count.", "the goal says limits protect the backend, which a refused request never reaches"),
      answered(ask("q-3i2b", "tiny tractor", "pm/working-product", "decision", "Should the docs ship before token rotation?", 400, { by: "pm", thread: "api-pm-1" }), 380, "user", "No: rotation first"),
    ],
  };
}

/** `api`: braid check reports the strand of `API_PANEL_FILES` whose status it doesn't accept (0150). */
export function apiProblems(): Problem[] {
  return [{ key: "check", reason: `braid check reports 1 error (first: braids/0003-openapi-docs/A-spec/brief.md: status must be one of ${STATUSES.join(", ")}; got: In Review)`, todo: "run braid check and fix them" }];
}

/** `notes`: a project still on Backlog.md, with an incomplete BRAID.md. */
export function notesProblems(): Problem[] {
  return demoProblems().filter((p) => p.key !== "github");
}

export const EMPTY_INBOX: InboxData = { note: null, leftovers: [], ideas: [] };
