// The widths of the board's desktop layout (0183/B; the approved mockups of 0183/A): the programmes panel, the Questions panel
// between it and the lanes, and the lanes' minimum. Pure and free of Node imports, so the page and the tests share them.

/** The programmes panel open, and either side panel folded to its rail. */
export const PROGRAMMES_WIDTH = 320;
export const RAIL_WIDTH = 56;

/** The Questions panel: its smallest, first and largest width. Double-click or Enter on its edge brings the first back. */
export const QUESTIONS_MIN = 360;
export const QUESTIONS_FIRST = 480;
export const QUESTIONS_MAX = 720;

/** Below this panel width a question's row takes two lines, so its question stays readable. */
export const TWO_LINES_BELOW = 520;

/** The edge's keys: ←/→ move it this much, with Shift the larger step. */
export const KEY_STEP = 16;
export const SHIFT_STEP = 64;

/** An open lane's minimum width, a folded lane's strip, the gap between lanes and the lanes' padding left and right together. */
export const LANE_MIN = 160;
export const LANE_STRIP = 48;
export const LANE_GAP = 10;
export const LANES_PAD = 24;

/** What the lanes need at least: `open` lanes of `LANE_MIN` and `folded` strips, with their gaps and padding. Wider than the room left, they scroll sideways. */
export function lanesMin(open: number, folded: number): number {
  const lanes = open + folded;
  return open * LANE_MIN + folded * LANE_STRIP + Math.max(0, lanes - 1) * LANE_GAP + LANES_PAD;
}

/** Whether both side panels can stay open: the programmes panel, the Questions panel at its smallest and the lanes' minimum fit the window (D0183.4). */
export const bothFit = (window: number, lanes: number): boolean => PROGRAMMES_WIDTH + QUESTIONS_MIN + lanes <= window;

/** The largest the Questions panel may be: `QUESTIONS_MAX`, and never more than leaves the lanes their minimum; never below `QUESTIONS_MIN`. */
export const questionsMax = (window: number, left: number, lanes: number): number => Math.max(QUESTIONS_MIN, Math.min(QUESTIONS_MAX, window - left - lanes));

/**
 * The Questions panel's width: the remembered one (`stored`, as local storage keeps it), else the first width, cut to what fits
 * between `left` (the programmes panel or its rail, 0 without it) and the lanes' minimum. Unreadable, missing or out of range
 * values never make the panel wider than the window allows or narrower than its smallest.
 */
export function questionsWidth(stored: string | null, window: number, left: number, lanes: number): number {
  const asked = stored === null || stored.trim() === "" ? Number.NaN : Number(stored);
  const want = Number.isFinite(asked) ? Math.round(asked) : QUESTIONS_FIRST;
  return Math.min(questionsMax(window, left, lanes), Math.max(QUESTIONS_MIN, want));
}

/** The width after a key on the edge (a `separator`): ←/→ by `KEY_STEP` (Shift: `SHIFT_STEP`), Home the smallest, End the largest, Enter the first; null for any other key. */
export function keyWidth(width: number, key: string, shift: boolean, max: number): number | null {
  const step = shift ? SHIFT_STEP : KEY_STEP;
  const to = key === "ArrowLeft" ? width - step : key === "ArrowRight" ? width + step : key === "Home" ? QUESTIONS_MIN : key === "End" ? max : key === "Enter" ? QUESTIONS_FIRST : null;
  return to === null ? null : Math.min(max, Math.max(QUESTIONS_MIN, to));
}
