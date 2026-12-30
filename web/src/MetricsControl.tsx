// The Control view (0132/G): did a change help? A saved baseline against the last days of the same length, one row per metric with the
// daily range (min to max) before and after, the median as a dot, and the verdict (better, worse or can't decide). The numbers are
// `braid stats compare`'s own (the same functions); the verdict only says better or worse when the change is beyond the baseline's
// own day-to-day spread (braid-experimenter rules).
import { useEffect, useMemo, useState } from "react";
import { metricsHash, type MetricsRoute } from "../../src/board/route.ts";
import { useControl, type ControlView, type Tick } from "./api.ts";
import { fmt, useTip } from "./MetricsKit.tsx";

type Comparison = NonNullable<ControlView["comparison"]>;
type Metric = Comparison["metrics"][number];

// A narrow drawing (480 wide) so a phone shows it near its size: per metric a label row (name left, verdict right), then the two ranges full width.
const W = 480;
const LX = 8;
const RX = 472;
const ROW = 84;

/** A figure as `braid stats compare` prints it. */
export function figure(v: number | null, unit: Metric["unit"]): string {
  if (v === null) {
    return "-";
  }
  return unit === "points" ? `${v >= 10 ? v.toFixed(1) : v.toFixed(2)} pt` : unit === "usage" ? fmt(v) : unit === "ratio" ? `${v.toFixed(2)}x` : `${(v * 100).toFixed(1)}%`;
}

const mark = (v: Metric["verdict"]): string => (v === "better" ? "✓ better" : v === "worse" ? "✗ worse" : "≈ can’t decide");
const colour = (v: Metric["verdict"]): string => (v === "better" ? "var(--good)" : v === "worse" ? "var(--crit)" : "var(--ink2)");

function Rows({ c }: { c: Comparison }) {
  const tip = useTip();
  const H = 36 + c.metrics.length * ROW;
  return (
    <div className="scroll fit">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Before and after ranges" onPointerDown={tip.clear} onPointerLeave={tip.clear}>
        <text x={0} y={18}>gray: before · blue: after (min to max, dot = median)</text>
        {c.metrics.map((m, i) => {
          const y = 52 + i * ROW;
          if (m.before.n + m.after.n === 0) {
            return <g key={m.id}><text x={0} y={y}>{m.label}</text><text x={W} y={y} textAnchor="end" style={{ fill: colour(m.verdict) }}>{mark(m.verdict)}</text><text x={LX} y={y + 24} style={{ fill: "var(--ink2)" }}>no figures</text></g>;
          }
          // The scale runs over the two ranges with a margin, not from zero: a rate at 97% to 99% would be one dot otherwise.
          const all = [m.before.min, m.before.max, m.after.min, m.after.max].filter((v): v is number => v !== null);
          const lo0 = Math.min(...all);
          const hi0 = Math.max(...all);
          const pad = (hi0 - lo0) * 0.15 || Math.abs(hi0) * 0.15 || 1;
          const lo = lo0 - pad;
          const sx = (v: number) => LX + ((RX - LX) * (v - lo)) / (hi0 + pad - lo);
          return (
            <g key={m.id} data-metric={m.id} data-verdict={m.verdict}>
              <text x={0} y={y}>{m.label}</text>
              <text x={W} y={y} textAnchor="end" style={{ fill: colour(m.verdict) }}>{mark(m.verdict)}</text>
              {([[m.before, "var(--axis)", 20, "before"], [m.after, "var(--s1)", 38, "after"]] as const).map(([s, stroke, dy, name]) =>
                s.median === null || s.min === null || s.max === null ? (
                  <text key={name} x={LX} y={y + dy + 4} style={{ fill: "var(--ink2)" }}>{name}: no figures</text>
                ) : (
                  <g key={name} {...tip.bind(<><b>{m.label}</b><br />{name}: median {figure(s.median, m.unit)}, range {figure(s.min, m.unit)} to {figure(s.max, m.unit)}, {s.n} days</>)}>
                    <line x1={sx(s.min)} x2={sx(s.max)} y1={y + dy} y2={y + dy} style={{ stroke }} strokeWidth={6} strokeLinecap="round" />
                    <circle cx={sx(s.median)} cy={y + dy} r={5} style={{ fill: stroke, stroke: "var(--surface)" }} strokeWidth={2} />
                  </g>
                ),
              )}
            </g>
          );
        })}
      </svg>
      {tip.node}
    </div>
  );
}

function Detail({ c }: { c: Comparison }) {
  const side = (s: Metric["before"], unit: Metric["unit"]) => (s.median === null ? "no figures" : `${figure(s.median, unit)} (${figure(s.min, unit)} to ${figure(s.max, unit)}; ${s.n} d)`);
  return (
    <div className="scroll">
      <table aria-label="Comparison">
        <thead><tr><th>Metric</th><th style={{ textAlign: "right" }}>Before: median (range)</th><th style={{ textAlign: "right" }}>After: median (range)</th><th style={{ textAlign: "right" }}>After / before</th><th>Verdict</th></tr></thead>
        <tbody>
          {c.metrics.map((m) => (
            <tr key={m.id}>
              <td>{m.label}</td>
              <td style={{ textAlign: "right" }}>{side(m.before, m.unit)}</td>
              <td style={{ textAlign: "right" }}>{side(m.after, m.unit)}</td>
              <td style={{ textAlign: "right" }}>{m.ratio === null ? "-" : `${m.ratio.toFixed(2)}x`}</td>
              <td title={m.why}>{m.verdict}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const dayOf = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const periodText = (p: Comparison["before"]): string => `${dayOf(p.since)} to ${dayOf(new Date(Date.parse(p.until) - 1).toISOString())}, ${p.days} days (${p.weekdays} weekdays, ${p.weekends} weekend days)`;

export function ControlTab({ route, tick }: { route: MetricsRoute; tick: Tick }) {
  // While the board is still reading the item records for the first time, the answer says so: ask again shortly.
  const [again, setAgain] = useState(0);
  const shifted = useMemo(() => ({ n: tick.n + again, fresh: tick.fresh }), [tick.n, tick.fresh, again]);
  const loaded = useControl(route.baseline, shifted);
  const pending = loaded.state === "ready" && loaded.data.itemsPending;
  useEffect(() => {
    if (!pending) {
      return;
    }
    const timer = window.setTimeout(() => setAgain((n) => n + 1), 1500);
    return () => window.clearTimeout(timer);
  }, [pending, again]);
  if (loaded.state === "loading") {
    return <p className="sub mt-3">Loading…</p>;
  }
  if (loaded.state === "error") {
    return <p className="mt-3 rounded-lg bg-red-50 p-4 text-red-800">{loaded.message}</p>;
  }
  const view = loaded.data;
  const c = view.comparison;
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
        {view.baselines.length > 0 && (
          <label className="flex items-center gap-1.5">
            Baseline
            <select value={view.selected ?? ""} onChange={(e) => { location.hash = metricsHash(route.programme, route.days, { ...route, tab: "control", baseline: e.target.value }); }} aria-label="Baseline">
              {view.baselines.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
            </select>
          </label>
        )}
        {c !== null && <span className="chip on">After: the last {c.after.days} whole days</span>}
      </div>
      {view.note !== null && <p role="note" className="card note">{view.note}</p>}
      {c !== null && (
        <>
          <p className="sub mt-2 text-xs">Baseline: {periodText(c.before)}{c.before.programme === null ? "" : `, programme ${c.before.programme}`}. After: {periodText(c.after)}.</p>
          {c.unlike.length > 0 && <p role="note" className="card note">The periods differ ({c.unlike.join("; ")}): no verdict is given, every row says can’t decide.</p>}
          {c.caveats.map((n) => <p key={n} role="note" className="note">Note: {n}.</p>)}
          <div className="card">
            <Rows c={c} />
            <p className="note">
              Each row: the daily range (min to max) before and after, with the median, on its own scale. The verdict compares the change with the day-to-day noise: “better” or “worse” only when the ranges don’t overlap and the median moves beyond the baseline’s own spread and by more than 5%, with at least 5 days with a figure on each side; otherwise “can’t decide” (braid-experimenter rules). Usage per day is in {c.usageUnit}{c.usageUnit === "effective usage" ? "" : " (a point can cost more usage in one window than in another)"}, usage per merged strand in effective usage. The same numbers: <code>braid stats compare "{c.baseline}"</code>.
            </p>
          </div>
          <Detail c={c} />
          <ul className="note mt-2 list-disc pl-5">
            {c.metrics.map((m) => <li key={m.id}><b>{m.label}</b>: {m.verdict}: {m.why}</li>)}
          </ul>
        </>
      )}
    </>
  );
}

