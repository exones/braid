// Dates and times as the board page writes them, in one format everywhere: 24-hour local time. Pure (no Node.js).
const pad = (n: number): string => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A day without its time, as `clock` writes it: `Nov 23`. */
export const dayWords = (d: Date): string => `${MONTHS[d.getMonth()] ?? ""} ${d.getDate()}`;

/** Local time as `21:05`, with the date (`Nov 23 21:05`) when it isn't today's. */
export function clock(iso: string, now: Date): string {
  const d = new Date(iso);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === now.toDateString() ? time : `${dayWords(d)} ${time}`;
}

/** How old a read is, `40 s`, `5 min`, `3 h`; empty when there is none. */
export function ageOf(ms: number | null): string {
  if (ms === null) {
    return "";
  }
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
}
