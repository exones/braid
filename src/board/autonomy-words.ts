// The words of a programme's autonomy on the board (0173/B): the card's chip, the control and the change-log lines. Pure, so the
// page and the tests share it; times are shown in the reader's time zone.

const day = (d: Date): string => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const hhmm = (d: Date): string => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const sameDay = (a: Date, b: Date): boolean => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** `18:00` on the day of `now`, else `18 Dec 09:00`. */
export function shortTime(iso: string, now: Date): string {
  const at = new Date(iso);
  return sameDay(at, now) ? hhmm(at) : `${day(at)} ${hhmm(at)}`;
}

/** What the card's chip says after the preset's name, which the chip shows in bold. */
export function chipRest(a: { readonly stored: { readonly preset: string } | null; readonly effective: { readonly from: string; readonly changesAt: string | null; readonly next: string | null; readonly passed: string | null } }, now: Date): string {
  const e = a.effective;
  if (e.changesAt !== null) {
    return `until ${shortTime(e.changesAt, now)} · then ${e.next ?? ""}`;
  }
  if (e.passed !== null) {
    return `· ${a.stored?.preset ?? ""} ended ${shortTime(e.passed, now)}`;
  }
  return e.from === "default" ? "· project default" : "";
}

/** `free until 2026-12-19T18:00:00+01:00 then steady` as `free until 18:00, then steady`, with the date when it isn't the entry's day. */
function shortValue(value: string, entry: Date): string {
  return value.replace(/ until (\S+)/, (_m, iso: string) => ` until ${Number.isNaN(Date.parse(iso)) ? iso : shortTime(iso, entry)}`).replace(" then ", ", then ");
}

/** A change-log line of the plan as what happened: `15 Dec: free until 12:00 ended, by the PM`. A line of another shape is shown as written. */
export function changeWords(line: string): string {
  const m = /^(\d{4})-(\d\d)-(\d\d): autonomy: (.+) → (.+), by (the user|the PM)$/.exec(line);
  if (m === null) {
    return line;
  }
  const [, y, mo, d, before = "", after = "", who] = m;
  const entry = new Date(Number(y), Number(mo) - 1, Number(d), 12);
  const what = after === "none" ? `${shortValue(before, entry)} ended` : `set to ${shortValue(after, entry)}${before === "none" ? "" : ` (was ${shortValue(before, entry)})`}`;
  return `${day(entry)}: ${what}, by ${who === "the PM" ? "the PM" : "you"}`;
}
