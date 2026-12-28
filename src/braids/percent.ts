// Percents as the board and the CLI show them (0074/E): whole numbers. Cursor reports unrounded values (70.496946…) that overflowed the chip.
// Pure (no Node.js), so the page uses it too. Decisions (over, near) are made on the raw value, never on this text.

/** `73` for 73.21908396946564; `0` for NaN. */
export const percent = (n: number): string => String(Number.isFinite(n) ? Math.round(n) : 0);

/** The percent used as T3's own usage panel shows it: the rounded percent left taken from 100, so 88.66 reads 89 and 88.5 reads 88. */
export const usedWhole = (used: number): number => 100 - Math.round(100 - Math.max(0, Math.min(100, Number.isFinite(used) ? used : 0)));

/** A threshold as printed: not rounded to a whole number (`3.5`), without float noise. */
export const thresholdText = (n: number): string => String(Number(n.toFixed(2)));

/** The percent left of a percent used (0086/B), never under 0; float noise is cut so that 99.8 used leaves exactly 0.2. */
export const leftOf = (used: number): number => Math.max(0, Math.round((100 - used) * 1e6) / 1e6);
