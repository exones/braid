// The words and numbers of the pace on the board (0135/B, docs/board.md "The pace"): the shapes the server sends and what the
// page prints from them, as the approved mockups (docs/design/board-mockups/pace-*.html). Pure (no Node.js): the page uses it.
import { countOf } from "../pace/count.js";
import type { LoggedRow } from "../pace/log.js";
import type { ChipState } from "./limits.js";
import type { PaceMode } from "../pace/state.js";
import type { Band, ProviderPace, WindowPace } from "../pace/window.js";

export interface PaceWindowView extends WindowPace {
  readonly label: string;
  /** Percent of the window used (0 after a passed reset) and left, as T3 shows them. */
  readonly used: number;
  readonly left: number;
  /** The percent left at which agents are paused. */
  readonly thresholdLeft: number;
  readonly resetsAt: string | null;
}

export type SlotRole = "worker" | "reviewer";
/** A launch's place in the queue (0135/C fills it on real data; the demo shows it until then). */
export type WaitStage = "finishing" | "continuing" | "starting";

export interface WaitingLaunch {
  readonly braid: string;
  readonly strand: string | null;
  readonly title: string;
  readonly project: string | null;
  readonly programme: string | null;
  readonly role: SlotRole;
  readonly stage: WaitStage;
  readonly place: number;
  readonly since: string;
  /** True in shadow: it would have waited, but it started. */
  readonly shadow: boolean;
}

/** Whether a card really waits for a slot: a shadow wait changes nothing on the board but the card's badge and the panel. */
export const waitsForSlot = (c: { readonly slotWait?: { readonly shadow: boolean } | undefined }): boolean => c.slotWait !== undefined && !c.slotWait.shadow;

export interface PaceProviderView {
  readonly instanceId: string;
  readonly pace: ProviderPace;
  /** Minutes since T3 checked; null when never. */
  readonly ageMinutes: number | null;
  readonly frozen: boolean;
  readonly slots: number | null;
  readonly inUse: number | null;
  readonly inUseAt: string | null;
  readonly reserved: number;
  readonly free: number | null;
  readonly acting: boolean;
  readonly paused: boolean;
  readonly unslottedShare: number | null;
  readonly resumedAt: string | null;
  readonly windows: readonly PaceWindowView[];
  /** The log's recent rows, newest first; empty with tracing off. */
  readonly decisions: readonly LoggedRow[];
  readonly waiting: readonly WaitingLaunch[];
}

export interface PaceBoard {
  /** Null when `pace.json` can't be read. */
  readonly mode: PaceMode | null;
  readonly error: string | null;
  readonly settings: { readonly aim: number; readonly staleMs: number; readonly reservationMs: number } | null;
  /** The machine's thresholds (percent left), the same for every project. */
  readonly thresholds: { readonly sessionLeft: number; readonly weeklyLeft: number };
  readonly readAt: string;
  /** Whether tracing is on (the decisions are kept only then). */
  readonly traced: boolean;
  readonly providers: readonly PaceProviderView[];
}

export type PaceTone = "under" | "on" | "over" | "far" | "pause";

export const toneOfBand = (band: Band): PaceTone => (band === "wildly-under" || band === "under" ? "under" : band === "on" ? "on" : band === "over" ? "over" : "far");

export const BAND_WORDS: Readonly<Record<PaceTone, string>> = { under: "under pace", on: "on pace", over: "over pace", far: "far over pace", pause: "paused" };

/** The printed pair: budget used and time gone, rounded, with the gap as their difference, so the line always adds up. */
export function printed(w: Pick<WindowPace, "budgetUsed" | "elapsed">): { readonly spent: number; readonly gone: number; readonly gap: number } {
  const spent = Math.round(w.budgetUsed);
  const gone = Math.round(w.elapsed);
  return { spent, gone, gap: gone - spent };
}

const points = (gap: number): string => `${Math.abs(gap)} point${Math.abs(gap) === 1 ? "" : "s"} ${gap > 0 ? "under" : "over"}`;

/** `on pace (2 points under)`, `10 points over`: how a gap reads. The band, when known, decides "on pace", so the words agree with the pill. */
export const gapWords = (gap: number, band?: Band | null): string =>
  gap === 0 ? "on pace, exactly on the clock" : (band === undefined || band === null ? Math.abs(gap) <= 5 : band === "on") ? `on pace (${points(gap)})` : points(gap);

/** What a window is called in a sentence. */
export const spanOf = (w: Pick<PaceWindowView, "kind" | "monthly">): string => (w.monthly === true ? "month" : w.kind === "weekly" ? "week" : "session");

export const percentText = (n: number): string => `${Math.round(n)}%`;

/** `46% left · used 58% of the week's budget (up to 93%), 48% of the week gone · ` and the gap (drawn bold). */
export function windowWords(w: PaceWindowView): { readonly lead: string; readonly gap: string } {
  const p = printed(w);
  const span = spanOf(w);
  return { lead: `${percentText(w.left)} left · used ${p.spent}% of the ${span}'s budget (up to ${Math.round(w.aim)}%), ${p.gone}% of the ${span} gone`, gap: gapWords(p.gap, w.band) };
}

/** The extra line of a window shorter than a day; null for a longer one. */
export const shortWords = (w: PaceWindowView): string | null => (!w.short ? null : w.gap > 0 && toneOfBand(w.band) === "under" ? "a short window only slows, never adds slots" : "short window: counts only when over pace");

/** The bar: what is left before the aim (percent of the track), the time left (the marker) and how much of the cushion is left. */
export function barOf(w: PaceWindowView): { readonly fill: number; readonly marker: number; readonly cushion: number } {
  const threshold = 100 - w.thresholdLeft;
  const cushion = threshold <= w.aim ? 0 : Math.min(1, Math.max(0, (threshold - w.used) / (threshold - w.aim)));
  return { fill: Math.min(100, Math.max(0, 100 - w.budgetUsed)), marker: Math.min(100, Math.max(0, 100 - w.elapsed)), cushion: 100 * cushion };
}

const minutesText = (ms: number): string => {
  const min = Math.max(0, Math.round(ms / 60_000));
  return min < 60 ? `${min} min` : `${Math.round(min / 60)} h`;
};
export const waitedText = (since: string, now: Date): string => minutesText(now.getTime() - Date.parse(since));

export const ordinal = (n: number): string => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

export const oldestOf = (waiting: readonly WaitingLaunch[]): string | null => waiting.reduce<string | null>((a, w) => (a === null || w.since < a ? w.since : a), null);

/** A reset "resumed": the slots restarted after a pause within the last quarter of an hour. */
export const resumedNow = (p: PaceProviderView, now: Date): boolean => p.resumedAt !== null && now.getTime() - Date.parse(p.resumedAt) < 15 * 60_000;

/** The age in a sentence: minutes below two hours, else hours. */
const ageText = (ms: number): string => (ms < 120 * 60_000 ? `${Math.max(0, Math.round(ms / 60_000))} min` : `${Math.round(ms / 3_600_000)} h`);

/** The limits state of the chip as today's chip words it (`chipNote`). */
export interface ChipLimits {
  readonly state: ChipState;
  readonly note: string;
}

/**
 * The chip's tone and pill; null when the provider has no pace. The limits state stays visible: paused, then a frozen reading,
 * then an unknown one, then over (or pausing) and near win over the pace band.
 */
export function chipPace(p: PaceProviderView | null, mode: PaceMode | null, limits: ChipLimits, now: Date): { readonly tone: PaceTone | "frozen"; readonly note: string | null } | null {
  if (p === null || mode === null || mode === "off" || p.windows.length === 0) {
    return null;
  }
  if (limits.state === "paused") {
    // The chip says "paused · resumes …" for a weekly pause too, as drawn.
    return { tone: "pause", note: limits.note.replace(/^weekly · /, "paused · ") };
  }
  if (p.frozen) {
    return { tone: "frozen", note: `frozen · reading ${Math.round(p.ageMinutes ?? 0)} min old` };
  }
  if (limits.state === "unknown") {
    return { tone: "frozen", note: limits.note };
  }
  if (limits.state === "over") {
    return { tone: "far", note: limits.note };
  }
  if (limits.state === "near") {
    return { tone: "over", note: "near" };
  }
  if (p.pace.band === null) {
    return null;
  }
  const shadow = mode === "shadow" ? " · shadow" : "";
  return { tone: toneOfBand(p.pace.band), note: resumedNow(p, now) ? "resumed" : `${BAND_WORDS[toneOfBand(p.pace.band)]}${shadow}` };
}

const slotCount = (n: number): string => `${n} slot${n === 1 ? "" : "s"}`;

/** ` (counted 3 h ago)` for an old count; empty with nothing counted. */
const countedWords = (ageMs: number | null): string => (ageMs === null ? "" : ` (counted ${ageText(ageMs)} ago)`);

/** The chip's slot words: `4 running · 3 slots`, `1 of 1 slot · 3 waiting`, `0 running` while paused; null with no slots yet. */
export function chipSlots(p: PaceProviderView, paused: boolean, now: Date): string | null {
  if (p.slots === null) {
    return null;
  }
  const { running, ageMs } = countOf(p.inUse, p.inUseAt, now);
  const nobody = p.acting ? "" : " · no board";
  if (paused) {
    return running === null ? `running unknown${countedWords(ageMs)}${nobody}` : `${running} running${nobody}`;
  }
  const base = running === null ? `${slotCount(p.slots)}, running unknown${countedWords(ageMs)}` : running > p.slots ? `${running} running · ${slotCount(p.slots)}` : `${running} of ${slotCount(p.slots)}`;
  const waiting = p.waiting.filter((w) => !w.shadow).length;
  return `${base}${waiting > 0 ? ` · ${waiting} waiting` : ""}${nobody}`;
}

/** The panel's words beside the slot squares; a provider no board acts for says so, as `braid pace` does. */
export function slotWords(p: PaceProviderView, mode: PaceMode, paused: boolean, now: Date): string {
  const nobody = p.acting ? "" : " No board acts for it: a launch grants.";
  return `${slotState(p, mode, paused, now)}${nobody}`;
}

function slotState(p: PaceProviderView, mode: PaceMode, paused: boolean, now: Date): string {
  if (p.slots === null) {
    return "No slots yet: no board has paced this provider.";
  }
  if (paused) {
    return "Paused: the slots don't move, and time under a pause doesn't count as waiting.";
  }
  const { running, ageMs } = countOf(p.inUse, p.inUseAt, now);
  if (running === null) {
    return `${slotCount(p.slots)}; the agents running are unknown${countedWords(ageMs)}.`;
  }
  const of = `${running} of ${p.slots} in use`;
  if (running > p.slots) {
    return mode === "shadow" ? `Would allow ${p.slots}; ${running} are running. Nothing waits.` : `${slotCount(p.slots)}, ${running} running: nobody is stopped. The next one starts when ${running - p.slots + 1} of them have finished.`;
  }
  if (resumedNow(p, now)) {
    return `${of}: the slots restart from the agents that resumed`;
  }
  const waiting = p.waiting.filter((w) => !w.shadow);
  const oldest = oldestOf(waiting);
  if (oldest !== null) {
    return `${of} · ${waiting.length} waiting · oldest ${waitedText(oldest, now)}`;
  }
  const reserved = p.reserved > 0 ? ` · ${p.reserved} reserved` : "";
  const free = p.slots - running - p.reserved;
  // At a threshold `braid launch` refuses (exit 3), so a spare slot starts nothing.
  if (free > 0 && !p.frozen && p.windows.some((w) => w.left <= w.thresholdLeft)) {
    return `${of}${reserved}: the limit is reached and no launch starts until the reset`;
  }
  return free > 0 ? `${of}${reserved} · ${free === 1 ? "one spare" : `${free} spare`}: a new launch starts at once` : `${of}${reserved}`;
}

/** The squares: `used`, `free`, `extra` (running beyond the slots) or `unknown` (no current count). */
export function slotSquares(p: PaceProviderView, now: Date): ("used" | "free" | "extra" | "unknown")[] {
  const slots = p.slots ?? 0;
  const { running } = countOf(p.inUse, p.inUseAt, now);
  if (running === null) {
    return Array.from({ length: slots }, () => "unknown" as const);
  }
  return Array.from({ length: Math.max(slots, running) }, (_, i) => (i >= slots ? "extra" : i < running ? "used" : "free"));
}

/** The line under the windows: the aim, the pause and the machine's thresholds. */
export function aimWords(windows: readonly PaceWindowView[]): string {
  const w = windows[0];
  if (w === undefined) {
    return "";
  }
  const left = [...new Set(windows.map((x) => x.thresholdLeft))];
  const same = left.length === 1;
  const paused = same ? `${Math.round(100 - (left[0] as number))}% used (${left[0]}% left), the machine's threshold for session and weekly` : windows.map((x) => `${x.label}: ${Math.round(100 - x.thresholdLeft)}% used (${x.thresholdLeft}% left)`).join(", ");
  return `The bar ends at the aim: ${[...new Set(windows.map((x) => Math.round(x.aim)))].join(" or ")}% used. Agents are paused at ${paused}`;
}

export const unslottedWords = (share: number): string => `Roles without a slot (coordinators, PMs, checkers, …) spent ${percentText(100 * share)} of this provider's tokens in the last 24 h (shown with tracing on).`;

/** The panel's line under its title: the mode. */
export function modeWords(mode: PaceMode): string {
  return mode === "shadow"
    ? "braid shows what it would do. No launch waits."
    : mode === "on"
      ? "A new worker or reviewer with no free slot waits for one (with 0135/C; until then no launch waits)."
      : "";
}

export interface DecisionLine {
  readonly at: number;
  readonly pill: string;
  readonly tone: PaceTone | "slot" | "plain";
  readonly item: { readonly braid: string; readonly strand: string | null; readonly role: string | null } | null;
  readonly text: string;
}

const windowSpan = (window: string | null): string => (window === null ? "window" : /month/i.test(window) ? "month" : /seven_day|week/i.test(window) ? "week" : "session");

/** `week: used 58% of its budget, 48% gone · 10 points over`; rows from before migration 3 give the gap only. */
function paceReason(r: LoggedRow, monthly: boolean): string {
  if (r.budgetUsed === null || r.elapsed === null) {
    return r.gap === null ? "" : gapWords(Math.round(r.gap), r.band as Band | null);
  }
  const p = printed({ budgetUsed: r.budgetUsed, elapsed: r.elapsed });
  return `${monthly ? "month" : windowSpan(r.window)}: used ${p.spent}% of its budget, ${p.gone}% gone · ${p.gap === 0 ? "on the clock" : points(p.gap)}${r.band === "considerably-over" ? ": far over" : ""}`;
}


const STAGE_PLACE = (r: LoggedRow): string => (r.rank === null ? "no free slot" : `${ordinal(r.rank)} in line${r.stage === null ? "" : ` (${r.stage})`}`);

/** One log row as the panel prints it. */
export function decisionLine(r: LoggedRow, mode: PaceMode, reservationMs: number, monthly = false): DecisionLine {
  const item = r.braid === null ? null : { braid: r.braid, strand: r.strand, role: r.role };
  const line = (pill: string, tone: DecisionLine["tone"], text: string): DecisionLine => ({ at: r.at, pill, tone, item, text });
  const running = r.inUse === null ? "" : ` (${r.inUse} running, ${slotCount(r.slotsBefore ?? 0)})`;
  switch (r.kind) {
    case "move": {
      const up = (r.slotsAfter ?? 0) > (r.slotsBefore ?? 0);
      const moved = `${r.slotsBefore ?? "?"} → ${slotCount(r.slotsAfter ?? 0)}`;
      return line(mode === "shadow" ? `would go ${moved}` : moved, up ? "under" : r.band === "considerably-over" ? "far" : "over", paceReason(r, monthly));
    }
    case "start":
      return line(`${slotCount(r.slotsAfter ?? 0)}`, "plain", "pacing starts from the agents running");
    case "resume":
      return line(`${slotCount(r.slotsAfter ?? 0)}`, "plain", "after the pause: the slots restart from the agents running");
    case "would-queue":
      return line("would wait", "slot", `no free slot${running}`);
    case "queued":
      return line("waiting for a slot", "slot", STAGE_PLACE(r));
    case "reserved":
      return line("woken", "plain", `a slot freed${r.rank === null ? "" : `; ${r.rank === 1 ? STAGE_PLACE(r).replace(/^1st/, "first") : STAGE_PLACE(r)}`}${r.waitMs === null ? "" : `, waited ${minutesText(r.waitMs)}`}`);
    case "served-by-age":
      return line("served by age", "over", `${r.waitMs === null ? "waited long" : `waited ${minutesText(r.waitMs)}`}, so it went first`);
    case "granted":
      return line("granted", "plain", "a slot was free");
    case "expired":
      return line("reservation expired", "plain", `granted, but no agent started within ${Math.round(reservationMs / 60_000)} min`);
    case "asker-idle":
      return line("reservation ended", "plain", "granted, but the asking thread went idle with no agent started");
    case "reading-drop":
      return line("reading drop", "plain", `usage fell ${r.usedBefore === null ? "sharply" : `${Math.round(r.usedBefore)}% → ${Math.round(r.usedAfter ?? 0)}%`} with no reset; ${r.slotsBefore === r.slotsAfter ? "slots unchanged until the next reading" : `slots ${r.slotsBefore ?? "?"} → ${r.slotsAfter ?? "?"}`}`);
    case "no-board":
      return line("granted", "plain", "no board was acting for the provider");
    case "unreadable":
      return line("granted", "plain", "the pace file couldn't be read");
    default:
      return line("granted", "plain", "the count of running agents was old");
  }
}

/** The recent decisions, newest first, with a "no move" line on top while the reading is frozen. */
export function decisionLines(p: PaceProviderView, board: PaceBoard): DecisionLine[] {
  const mode = board.mode ?? "shadow";
  const lines = p.decisions.map((r) => decisionLine(r, mode, board.settings?.reservationMs ?? 0, p.windows.some((w) => w.id === r.window && w.monthly === true)));
  if (p.frozen && p.ageMinutes !== null && board.settings !== null) {
    const at = Date.parse(board.readAt) - p.ageMinutes * 60_000 + board.settings.staleMs;
    return [{ at, pill: "no move", tone: "pause", item: null, text: `reading ${Math.round(p.ageMinutes)} min old: frozen, slots stay` }, ...lines];
  }
  return lines;
}
