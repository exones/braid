// The Metrics page (0132/B): effective usage per day stacked by role, for one programme (the mockup's section 1). Data from
// `/api/metrics`, which reads the trace database; with tracing off the page says how to turn it on.
import { useState } from "react";
import { metricsHash, metricsRoute } from "../../src/board/route.ts";
import { useMetrics, type MetricsView, type Tick } from "./api.ts";

const ROLE_COLOUR: Readonly<Record<string, string>> = {
  pm: "#6a4ce2",
  coordinator: "#257de0",
  worker: "#00b894",
  reviewer: "#f47230",
  researcher: "#f2a600",
  sprinter: "#ee7fac",
  checker: "#008a17",
  unknown: "#9ca3af",
};
export const roleColour = (role: string): string => ROLE_COLOUR[role] ?? "#64748b";

/** Effective usage with a unit: 1.2k, 3.4M. */
export function fmt(n: number): string {
  return n >= 1e9 ? `${(n / 1e9).toFixed(2)}G` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n));
}

/** A round top for the y axis and its ticks. */
export function niceTicks(max: number): number[] {
  if (max <= 0) {
    return [0, 1];
  }
  const step0 = max / 4;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= step0) ?? 10) * mag;
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) {
    ticks.push(v);
    if (v >= max) {
      break;
    }
  }
  return ticks;
}

const W = 1000;
const H = 260;
const LEFT = 56;
const BOTTOM = 28;
const TOP = 8;
const RANGES = [7, 14, 30, 90] as const;

function Chart({ view }: { view: MetricsView }) {
  const [hover, setHover] = useState<number | null>(null);
  const ticks = niceTicks(Math.max(0, ...view.days.map((d) => d.total)));
  const top = ticks[ticks.length - 1] ?? 1;
  const plotH = H - BOTTOM - TOP;
  const slot = (W - LEFT) / Math.max(1, view.days.length);
  const bar = Math.min(60, slot * 0.7);
  const y = (v: number) => TOP + plotH - (v / top) * plotH;
  const picked = hover === null ? null : view.days[hover];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Effective usage per day by role" className="block h-auto w-full overflow-visible" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={LEFT} x2={W} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
            <text x={LEFT - 8} y={y(t) + 5} textAnchor="end" fontSize="15" fill="#64748b">{fmt(t)}</text>
          </g>
        ))}
        {view.days.map((d, i) => {
          const x = LEFT + i * slot + (slot - bar) / 2;
          let acc = 0;
          return (
            <g key={d.day} data-day={d.day} onMouseEnter={() => setHover(i)}>
              <rect x={LEFT + i * slot} y={TOP} width={slot} height={plotH} fill="transparent" />
              {view.roles.map((r) => {
                const v = d.roles[r] ?? 0;
                if (v <= 0) {
                  return null;
                }
                const y0 = y(acc);
                acc += v;
                return <rect key={r} x={x} y={y(acc)} width={bar} height={Math.max(0, y0 - y(acc) - 1)} rx="2" fill={roleColour(r)} />;
              })}
              {(view.days.length <= 14 || i % Math.ceil(view.days.length / 12) === 0) && (
                <text x={x + bar / 2} y={H - 8} textAnchor="middle" fontSize="15" fill="#64748b">{d.day.slice(5)}</text>
              )}
              <title>{`${d.day}: ${fmt(d.total)}`}</title>
            </g>
          );
        })}
      </svg>
      {picked != null && hover !== null && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-0 z-10 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: `${Math.min(80, ((LEFT + hover * slot + slot / 2) / W) * 100)}%` }}
        >
          <b>{picked.day}</b> · {fmt(picked.total)}
          {view.roles.filter((r) => (picked.roles[r] ?? 0) > 0).map((r) => (
            <div key={r}>
              <i className="mr-1.5 inline-block size-2.5 rounded-sm align-[-1px]" style={{ background: roleColour(r) }} />
              {r} {fmt(picked.roles[r] ?? 0)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The page body for a loaded view. */
export function MetricsBody({ view, programme, days }: { view: MetricsView; programme: string | null; days: number }) {
  if (view.note !== null) {
    return <p role="note" className="mt-3 rounded-lg border border-slate-300 bg-white p-4 text-[13px] text-slate-700">{view.note}</p>;
  }
  const chosen = view.programme ?? "all";
  const go = (p: string, d: number) => {
    location.hash = metricsHash(p, d);
  };
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
        <label className="flex items-center gap-1.5">
          Programme
          <select value={chosen} onChange={(e) => go(e.target.value, days)} className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5" aria-label="Programme">
            {view.programmes.map((p) => <option key={p} value={p}>{p}</option>)}
            <option value="all">all programmes</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Range
          <select value={days} onChange={(e) => go(programme ?? chosen, Number(e.target.value))} className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5" aria-label="Range">
            {RANGES.map((r) => <option key={r} value={r}>Last {r} days</option>)}
          </select>
        </label>
        <span className="text-slate-500">Effective usage {fmt(view.total)} in the range</span>
      </div>
      <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4">
        {view.roles.length === 0 ? (
          <p className="text-[13px] text-slate-500">No calls in this range{view.programme === null ? "" : ` for ${view.programme}`}. The board collects every 5 minutes while tracing is on.</p>
        ) : (
          <>
            <div className="mb-1.5 flex flex-wrap gap-3.5 text-xs text-slate-500" aria-label="Legend">
              {view.roles.map((r) => (
                <span key={r}>
                  <i className="mr-1.5 inline-block size-2.5 rounded-sm align-[-1px]" style={{ background: roleColour(r) }} />
                  {r}
                </span>
              ))}
            </div>
            <Chart view={view} />
          </>
        )}
        <p className="mt-1.5 text-xs text-slate-500">Stacked by role, per day. Effective usage is tokens weighted by each model’s price ratios (Sonnet uncached input = 1); it is not a share of the weekly window yet.</p>
        {view.unpriced.length > 0 && (
          <p role="note" className="mt-1 text-xs text-amber-800">Unpriced, counted at the default weights: {view.unpriced.map((u) => `${u.model} (${u.calls} calls)`).join(", ")}.</p>
        )}
      </div>
      <table className="mt-3 w-full max-w-[640px] border-collapse text-[13px] tabular-nums" aria-label="Daily totals">
        <thead>
          <tr className="text-left text-slate-500"><th className="py-1 font-medium">Day</th><th className="py-1 text-right font-medium">Effective usage</th></tr>
        </thead>
        <tbody>
          {view.days.map((d) => (
            <tr key={d.day} className="border-t border-slate-200"><td className="py-1">{d.day}</td><td className="py-1 text-right">{fmt(d.total)}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** The Metrics page. */
export function MetricsPage({ hash, tick }: { hash: string; tick: Tick }) {
  const route = metricsRoute(hash) ?? { programme: null, days: 7 };
  const loaded = useMetrics(route.programme, route.days, tick);
  return (
    <main className="mx-auto max-w-[1100px] p-5">
      <h1 className="text-xl font-bold">Metrics</h1>
      <p className="text-xs text-slate-500">What the work costs, from the trace database (<code>braid trace on</code>). The same numbers: <code>braid stats --by day</code>.</p>
      {loaded.state === "loading" && <p className="mt-3 text-slate-500">Loading…</p>}
      {loaded.state === "error" && <p className="mt-3 rounded-lg bg-red-50 p-4 text-red-800">{loaded.message}</p>}
      {loaded.state === "ready" && <MetricsBody view={loaded.data} programme={route.programme} days={route.days} />}
    </main>
  );
}
