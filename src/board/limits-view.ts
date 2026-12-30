// The words of the limits chips and panel (docs/board.md, "Provider limits"). Pure (no Node.js), so the page uses it too.
import { percent, thresholdText } from "../braids/percent.js";
import { clock, noAnswerItem } from "./pause.js";
import type { ChipState, LimitsView, ProviderView } from "./limits.js";
import type { WindowReading } from "../braids/limits.js";

const MIN = 60_000;

/** `14 min`, `3 h`: how long ago `iso` was, as the chip and panel say it. */
export function agoText(iso: string, now: Date): string {
  const min = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / MIN));
  return min < 60 ? `${min} min` : `${Math.round(min / 60)} h`;
}

/** `in 52 min`, `in 3 h`, `in 2 d`. */
function inText(ms: number): string {
  const min = Math.max(0, Math.round(ms / MIN));
  return min < 60 ? `in ${min} min` : min < 2880 ? `in ${Math.round(min / 60)} h` : `in ${Math.round(min / 1440)} d`;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** `07:05` today, `Thu 07:05` within the next six days (a weekly reset), else the date as `clock` gives it. */
export function whenText(iso: string, now: Date): string {
  const days = (Date.parse(iso) - now.getTime()) / 86_400_000;
  const d = new Date(iso);
  if (d.toDateString() !== now.toDateString() && days > 0 && days < 6) {
    return `${DAYS[d.getDay()] ?? ""} ${clock(iso, d).slice(-5)}`;
  }
  return clock(iso, now);
}

/** Whether the window a pause waits for is a weekly one: by the reading when it has the window, else by the record's window id. */
const isWeekly = (p: ProviderView): boolean => p.windows.find((w) => w.id === p.pauseWindow)?.kind === "weekly" || (p.pauseWindow !== null && /seven_day|week/i.test(p.pauseWindow));

/** The note on a chip, after the name: what the state says beyond the meters; empty for ok and near. */
export function chipNote(p: ProviderView, now: Date): string {
  switch (p.state) {
    case "unmeasured":
      return "not measured";
    case "unknown":
      return p.checkedAt === null ? "no reading yet" : `no reading for ${agoText(p.checkedAt, now)}`;
    case "blind":
      return p.blindSince === null ? "blind" : `blind since ${clock(p.blindSince, now)}`;
    case "over":
      return p.replies?.outcome === "pausing" ? "pausing…" : "over";
    case "paused": {
      if (p.replies?.outcome === "pausing") {
        return "pausing…";
      }
      return `${isWeekly(p) ? "weekly · " : "paused · "}resumes ${p.resumeAt === null ? "?" : whenText(p.resumeAt, now)}`;
    }
    default:
      return "";
  }
}

/** Why a blind provider can't be read, and what to do: the cache's last update and the restart. */
export function blindReason(p: ProviderView, now: Date): string {
  return p.blindSince === null ? (p.reason ?? "no usable reading") : `cache not updated since ${clock(p.blindSince, now)}; restart T3`;
}

/** The badge in the panel: the state in words, with the resume time when paused. */
export function badgeText(p: ProviderView, now: Date): string {
  return p.state === "paused" ? chipNote(p, now) : p.state === "unmeasured" ? "not measured" : p.state === "unknown" ? "unknown" : p.state;
}

/** How close above its threshold (percentage points left) a window is called near. */
export const NEAR_POINTS = 10;

/** Whether a window is within `NEAR_POINTS` above its threshold, or past it. */
export const isNear = (w: WindowReading): boolean => w.leftPercent <= w.thresholdLeft + NEAR_POINTS;

/** One window's meter: what is left (`85%`), the filled share and the threshold tick (both percent of the track), and its colour. */
export interface Meter {
  readonly text: string;
  readonly share: number;
  readonly tick: number;
  readonly tone: "slate" | "amber" | "red" | "sky";
}

/**
 * The bar starts full and shrinks from right to left to the tick (0086/B). Only the window concerned turns red (at or below its
 * threshold) or amber (near it); on a paused provider every bar stays sky (the pause is handled).
 */
export function meterOf(w: WindowReading, state: ChipState): Meter {
  const tone = state === "paused" ? "sky" : w.over ? "red" : isNear(w) ? "amber" : "slate";
  return { text: `${percent(w.leftPercent)}%`, share: Math.min(100, Math.max(0, w.leftPercent)), tick: w.thresholdLeft, tone };
}

/** The chip's numbers in one line: `S 85% · W 20%`; empty without windows. */
export function chipText(p: ProviderView): string {
  const part = (label: string, w: ProviderView["session"]): string[] => (w === null ? [] : [`${label} ${percent(w.leftPercent)}%`]);
  return [...part("S", p.session), ...part("W", p.weekly)].join(" · ");
}

/** The chip's hover text: the numbers in words. */
export function chipTitle(p: ProviderView, now: Date = new Date()): string {
  if (p.state === "blind") {
    return `${p.instanceId}: limits ${chipNote(p, now)}: ${blindReason(p, now)}. Nothing pauses on ${p.instanceId} until it reads again.`;
  }
  const part = (of: string, w: ProviderView["session"]): string[] =>
    w === null ? [] : [`${p.instanceId}: ${percent(w.leftPercent)}% left of the ${of}, holds at ${thresholdText(w.thresholdLeft)}% left, ${w.resetsAt === null ? "no reset shown" : w.reset ? "reset" : `resets ${whenText(w.resetsAt, now)}`}`];
  const lines = [...part("session", p.session), ...part("week", p.weekly)];
  return lines.length === 0 ? `${p.instanceId}: ${p.reason ?? p.state}` : lines.join("\n");
}

/** `resets 13:50 (in 52 min)` for a window. */
export function resetText(resetsAt: string | null, reset: boolean, now: Date): string {
  return resetsAt === null ? "no reset shown" : reset ? "reset" : `resets ${whenText(resetsAt, now)} (${inText(Date.parse(resetsAt) - now.getTime())})`;
}

/** The state's tone: which colours the chip, bar and badge take. */
export const STATE_TONE: Readonly<Record<ChipState, "slate" | "amber" | "red" | "sky" | "dashed" | "orange">> = { ok: "slate", near: "amber", over: "red", paused: "sky", unknown: "dashed", blind: "orange", unmeasured: "dashed" };

/** The agents line of a provider: the paused braids and the running agents, or what is known when none. */
export function agentsText(p: ProviderView): { readonly paused: string; readonly running: string } {
  const list = (state: "paused" | "running"): string => {
    const items = p.agents.filter((a) => a.state === state).map((a) => `${a.project === null ? "" : `${a.project}: `}${a.id}${state === "running" ? ` (${a.role})` : ""}`);
    return items.length === 0 ? "none" : items.join(", ");
  };
  return { paused: list("paused"), running: list("running") };
}

/**
 * Which board acts (0074/B): "This board acts for the pauses, resumes and wakes." when it holds every key, else one line per key
 * another board holds: "Watching: the board on port <p> (pid <n>) acts for <what>." Null when the board pauses nothing.
 * Just after a board's start a lease may not be taken yet, and the pace then says "No board acts for it": nothing is claimed here
 * meanwhile (0135/M).
 */
export function actingText(view: LimitsView): string[] | null {
  const lines = view.acting;
  if (lines === undefined) {
    return null;
  }
  const watching = lines.filter((l) => l.state === "watching");
  if (watching.length === 0) {
    const unheld = lines.some((l) => l.state !== "acting") || view.pace?.providers.some((p) => p.runsWorkers && !p.acting) === true;
    return unheld ? [] : ["This board acts for the pauses, resumes and wakes."];
  }
  // A paced provider's line is its blue note in its block ("… measures X"), not a line here.
  const paced = new Set(view.pace?.mode === "shadow" || view.pace?.mode === "on" ? view.pace.providers.map((p) => p.instanceId) : []);
  return watching.filter((l) => l.key.startsWith("repo-") || !paced.has(l.label)).map((l) => `Watching: ${l.by ?? "another board acts"} for ${l.key.startsWith("repo-") ? `the wakes and reminders of ${l.label}` : `the pause and resume of ${l.label}`}.`);
}

/** The panel's pause line: when the board sent its pause texts and what came of them; null without a board pause. */
export function repliesLine(p: ProviderView, now: Date): string | null {
  const s = p.replies;
  if (s === null) {
    return null;
  }
  const sent = `sent ${whenText(s.sent, now)}`;
  const what =
    s.outcome === "pausing"
      ? `counting the replies: ${s.got.length} of ${s.total} so far`
      : s.outcome === "failed"
        ? `failed: ${s.reason ?? "no send went through"}`
        : `${s.answered} of ${s.total} agents answered Paused:${s.noAnswer.length === 0 ? "" : `; no answer: ${s.noAnswer.map(noAnswerItem).join(", ")}`}`;
  return `Pause ${sent} by the board: ${what}.`;
}
