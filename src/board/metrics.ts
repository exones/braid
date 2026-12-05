// The Metrics page's data (0132/B): effective usage per day stacked by role for one programme, read from the trace database.
// Read-only; with tracing off or no database it says how to turn tracing on. `GET /api/metrics?programme=<slug|all>&days=<n>`.
import { braidHome } from "../notify/config.js";
import { readTrace } from "../trace/config.js";
import { dailyByRole, openReadOnly, programmesIn, type MetricsView } from "../trace/stats.js";

export const METRIC_DAYS = [7, 14, 30, 90] as const;
export const ALL_PROGRAMMES = "all";
export type { MetricsView };

const empty = (now: Date, note: string | null, on: boolean): MetricsView => ({ on, note, programmes: [], programme: null, since: now.toISOString(), until: now.toISOString(), roles: [], days: [], total: 0, unpriced: [] });

/** The page's view: the range is the last `days` local days including today; `programme` omitted is the most recently active one. */
export function metricsView(programme: string | null, days: number, home: string = braidHome(), now: Date = new Date()): MetricsView {
  const config = readTrace(home);
  if (config === null || !config.enabled) {
    return empty(now, "Tracing is off. Turn it on with `braid trace on`; the board then collects the calls every 5 minutes and this page fills in.", false);
  }
  const opened = openReadOnly(config.path);
  if ("unavailable" in opened) {
    return empty(now, `${opened.unavailable}. Run \`braid trace collect\` or wait for the board's next collect.`, true);
  }
  try {
    const programmes = programmesIn(opened.db);
    const chosen = programme === ALL_PROGRAMMES ? null : (programme ?? programmes[0] ?? null);
    const range = METRIC_DAYS.includes(days as (typeof METRIC_DAYS)[number]) ? days : 7;
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (range - 1));
    const until = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const data = dailyByRole(opened.db, { since, until, programme: chosen ?? undefined });
    return { on: true, note: null, programmes, programme: chosen, since: since.toISOString(), until: until.toISOString(), ...data };
  } finally {
    opened.db.close();
  }
}
