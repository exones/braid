// The Metrics page (0132/B, F): Overview, By braid and Thread trace, from `/api/metrics` and its drill and trace endpoints, which read the
// trace database. With tracing off the page says how to turn it on. The filters and the open view live in the address (`#/metrics?...`).
import { useEffect, useMemo, useState } from "react";
import { metricsHash, metricsRoute, type MetricsRoute } from "../../src/board/route.ts";
import { remoteNote } from "../../src/trace/remote-note.ts";
import { useMetrics, type MetricsPageView, type Tick } from "./api.ts";
import { Braids } from "./MetricsBraids.tsx";
import { ItemNotes, Legend, axisLabel, fmt, niceTicks, roleColour, useTip } from "./MetricsKit.tsx";
import { ControlTab } from "./MetricsControl.tsx";
import { TraceTab } from "./MetricsTrace.tsx";

const W = 1000;
const H = 260;
const LEFT = 64;
const BOTTOM = 28;
const TOP = 34;
const RANGES = [7, 14, 30, 90] as const;
const TABS = [
  ["overview", "Overview"],
  ["braids", "By braid"],
  ["trace", "Thread trace"],
  ["control", "Control"],
] as const;

/** Effective usage per day, stacked by role, with the markers above the bars. */
function DayChart({ view }: { view: MetricsPageView }) {
  const tip = useTip();
  const ticks = niceTicks(Math.max(0, ...view.days.map((d) => d.total)));
  const top = ticks[ticks.length - 1] ?? 1;
  const plotH = H - BOTTOM - TOP;
  const slot = (W - LEFT) / Math.max(1, view.days.length);
  const bar = Math.min(60, slot * 0.7);
  const y = (v: number) => TOP + plotH - (v / top) * plotH;
  const marksOf = (day: string) => view.markers.filter((m) => m.day === day);
  return (
    <div className="scroll">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Effective usage per day by role" onPointerDown={tip.clear} onPointerLeave={tip.clear}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={LEFT} x2={W} y1={y(t)} y2={y(t)} style={{ stroke: t === 0 ? "var(--axis)" : "var(--grid)" }} />
            <text x={LEFT - 8} y={y(t) + 5} textAnchor="end">{axisLabel(t)}</text>
          </g>
        ))}
        {view.days.map((d, i) => {
          const x = LEFT + i * slot + (slot - bar) / 2;
          const marks = marksOf(d.day);
          let acc = 0;
          return (
            <g key={d.day} data-day={d.day}>
              {view.roles.map((r) => {
                const v = d.roles[r] ?? 0;
                if (v <= 0) {
                  return null;
                }
                const y0 = y(acc);
                acc += v;
                return (
                  <rect key={r} x={x} y={y(acc)} width={bar} height={Math.max(1, y0 - y(acc) - 1)} rx="2" style={{ fill: roleColour(r) }} {...tip.bind(<><b>{d.day}</b> · {r} {fmt(v)} of {fmt(d.total)}</>)} />
                );
              })}
              <rect x={x} y={TOP} width={bar} height={plotH} fill="transparent" {...tip.bind(
                <>
                  <b>{d.day}</b> · {fmt(d.total)}
                  {view.roles.filter((r) => (d.roles[r] ?? 0) > 0).map((r) => (
                    <div key={r}><i className="mr-1.5 inline-block size-2.5 rounded-sm align-[-1px]" style={{ background: roleColour(r) }} />{r} {fmt(d.roles[r] ?? 0)}</div>
                  ))}
                  {marks.map((m) => <div key={m.at}>▼ {m.label}</div>)}
                </>,
              )} />
              {(view.days.length <= 14 || i % Math.ceil(view.days.length / 12) === 0) && <text x={x + bar / 2} y={H - 8} textAnchor="middle">{d.day.slice(5)}</text>}
              {marks.length > 0 && (
                <g data-marker={marks.map((m) => m.label).join("; ")}>
                  <line x1={x + bar / 2} x2={x + bar / 2} y1={TOP - 8} y2={TOP + 2} style={{ stroke: "var(--ink2)" }} />
                  <text x={x + bar / 2} y={TOP - 12} textAnchor={i > view.days.length - 3 ? "end" : "middle"}>▼ {marks.length > 1 ? `${marks[0]?.label} +${marks.length - 1}` : marks[0]?.label}</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {tip.node}
    </div>
  );
}

function Tiles({ view }: { view: MetricsPageView }) {
  return (
    <div className="tiles" aria-label="Figures of the range">
      {view.tiles.map((t) => (
        <div key={t.id} className="card tile" data-tile={t.id}>
          <div className="l">{t.label}</div>
          <div className="v">{t.value}</div>
          <div className="d">{t.detail}</div>
          {t.was !== null && <div className="d">before: <b>{t.was}</b>{t.wasNote !== null && <>, {t.wasNote}</>}</div>}
          {t.note !== null && <div className="d" role="note">no data: {t.note}</div>}
        </div>
      ))}
    </div>
  );
}

/** Usage by role for the range, the numbers of `braid stats --by role`, beside the ratio and the per-strand tiles. */
function RoleTable({ view }: { view: MetricsPageView }) {
  if (view.byRole.length === 0) {
    return null;
  }
  const num = { textAlign: "right" as const };
  const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
  return (
    <div className="scroll">
      <table aria-label="Usage by role" style={{ maxWidth: 640 }}>
        <thead>
          <tr>
            <th>Role</th>
            <th style={num}>Usage</th>
            <th style={num}>Share</th>
            {view.compare !== null && <><th style={num}>Before</th><th style={num}>Share before</th></>}
          </tr>
        </thead>
        <tbody>
          {view.byRole.map((r) => (
            <tr key={r.role} data-role={r.role}>
              <td>{r.role}</td>
              <td style={num}>{fmt(r.effective)}</td>
              <td style={num}>{pct(r.share)}</td>
              {view.compare !== null && <><td style={num}>{fmt(r.was?.effective ?? 0)}</td><td style={num}>{pct(r.was?.share ?? 0)}</td></>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Overview({ view }: { view: MetricsPageView }) {
  return (
    <>
      <Tiles view={view} />
      <ItemNotes notes={view.itemNotes} />
      <RoleTable view={view} />
      <div className="card">
        {view.roles.length === 0 ? (
          <p className="note">No calls in this range{view.programme === null ? "" : ` for ${view.programme}`}. The board collects every 5 minutes while tracing is on.</p>
        ) : (
          <>
            <Legend label="Legend" items={view.roles.map((r) => ({ name: r, colour: roleColour(r) }))} />
            <DayChart view={view} />
          </>
        )}
        <p className="note">
          Stacked by role, per day, in effective usage: tokens weighted by each model’s price ratios (Sonnet uncached input = 1). The first tile gives the same range in points of the Claude weekly allowance. Markers above the bars are your own (<code>braid trace mark "…"</code>) and pauses, resumes and holds.
        </p>
        {view.untagged.of > 0 && (
          <p role="note" className="note" data-untagged>
            No programme: {fmt(view.untagged.effective)} of the range’s {fmt(view.untagged.of)} ({((100 * view.untagged.effective) / view.untagged.of).toFixed(1)}%){view.programme === null ? "." : `, not in ${view.programme}’s figures.`}
          </p>
        )}
        {remoteNote(view.remote) !== null && <p role="note" className="note" data-remote>{remoteNote(view.remote)}.</p>}
        {view.unpriced.length > 0 && <p role="note" className="note">Unpriced, counted at the default weights: {view.unpriced.map((u) => `${u.model} (${u.calls} calls)`).join(", ")}.</p>}
      </div>
      <div className="scroll">
        <table aria-label="Daily totals" style={{ maxWidth: 640 }}>
          <thead><tr><th>Day</th><th style={{ textAlign: "right" }}>Effective usage</th></tr></thead>
          <tbody>
            {view.days.map((d) => (
              <tr key={d.day}><td>{d.day}</td><td style={{ textAlign: "right" }}>{fmt(d.total)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The page body for a loaded view. */
export function MetricsBody({ view, route, tick }: { view: MetricsPageView; route: MetricsRoute; tick: Tick }) {
  if (view.note !== null) {
    return <p role="note" className="card note">{view.note}</p>;
  }
  const chosen = view.programme ?? "all";
  const go = (change: Partial<MetricsRoute>) => {
    const next = { ...route, programme: route.programme ?? chosen, ...change };
    location.hash = metricsHash(next.programme, next.days, next);
  };
  const filter = { programme: view.programme ?? "all", days: route.days, provider: view.provider };
  return (
    <>
      <nav className="mt-2 flex flex-wrap gap-2" aria-label="Views">
        {TABS.map(([id, name]) => (
          <a key={id} href={metricsHash(route.programme, route.days, { ...route, tab: id })} className={`chip ${route.tab === id ? "on" : ""}`} aria-current={route.tab === id ? "page" : undefined}>{name}</a>
        ))}
      </nav>
      {route.tab !== "control" && (
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
        <label className="flex items-center gap-1.5">
          Programme
          <select value={chosen} onChange={(e) => go({ programme: e.target.value })} aria-label="Programme">
            {view.programmes.map((p) => <option key={p} value={p}>{p}</option>)}
            <option value="all">all programmes</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Range
          <select value={route.days} onChange={(e) => go({ days: Number(e.target.value) })} aria-label="Range">
            {RANGES.map((r) => <option key={r} value={r}>Last {r} days</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Compare with
          <select value={route.compare ? "previous" : "none"} onChange={(e) => go({ compare: e.target.value === "previous" })} aria-label="Compare with">
            <option value="none">nothing</option>
            <option value="previous">previous {route.days} days</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Provider
          <select value={view.provider ?? "all"} onChange={(e) => go({ provider: e.target.value === "all" ? null : e.target.value })} aria-label="Provider">
            <option value="all">all</option>
            {view.providers.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
      </div>
      )}
      {route.tab === "overview" && <Overview view={view} />}
      {route.tab === "braids" && <Braids view={view} route={route} filter={filter} tick={tick} />}
      {route.tab === "trace" && <TraceTab route={route} filter={filter} tick={tick} />}
      {route.tab === "control" && <ControlTab route={route} tick={tick} />}
    </>
  );
}

/** The Metrics page. */
export function MetricsPage({ hash, tick }: { hash: string; tick: Tick }) {
  const route = metricsRoute(hash) ?? ({ programme: null, days: 7, tab: "overview", compare: false, provider: null, group: null, thread: null, day: null, baseline: null } satisfies MetricsRoute);
  // While the board is still reading the item records for the first time, the answer says so: ask again shortly.
  const [again, setAgain] = useState(0);
  const shifted = useMemo(() => ({ n: tick.n + again, fresh: tick.fresh }), [tick.n, tick.fresh, again]);
  const loaded = useMetrics({ programme: route.programme, days: route.days, provider: route.provider, compare: route.compare }, shifted);
  const pending = loaded.state === "ready" && loaded.data.itemsPending;
  useEffect(() => {
    if (!pending) {
      return;
    }
    const timer = window.setTimeout(() => setAgain((n) => n + 1), 1500);
    return () => window.clearTimeout(timer);
  }, [pending, again]);
  return (
    <div className="metrics">
      <main className="mx-auto max-w-[1100px] p-5 max-md:px-4">
        <h1 className="text-xl font-bold">Metrics</h1>
        <p className="sub text-xs">What the work costs, from the trace database (<code>braid trace on</code>). The same numbers: <code>braid stats</code>.</p>
        {loaded.state === "loading" && <p className="sub mt-3">Loading…</p>}
        {loaded.state === "error" && <p className="mt-3 rounded-lg bg-red-50 p-4 text-red-800">{loaded.message}</p>}
        {loaded.state === "ready" && <MetricsBody view={loaded.data} route={route} tick={tick} />}
      </main>
    </div>
  );
}
