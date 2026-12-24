// The Thread trace view (0132/F): one thread call by call on one day. Top: what each call cost, split into cache read, uncached input, cache
// write and output. Bottom: the context size at each call, on the same time axis. Red bands are idle gaps longer than the cache's lifetime
// (the next call re-wrote the context); markers are hand-offs, fresh sessions, compactions.
import { metricsHash, type MetricsRoute } from "../../src/board/route.ts";
import { useDrill, useTrace, type Tick, type TraceCall, type TraceView } from "./api.ts";
import { markerRows } from "./markerRows.ts";
import { ThreadsTable } from "./MetricsBraids.tsx";
import { Legend, axisLabel, clock, fmt, niceTicks, span, useTip } from "./MetricsKit.tsx";

type Filter = { programme: string | null; days: number; provider: string | null };

const W = 1000;
const L = 64;
const R = 980;
const PARTS = [
  ["Cache read", "var(--s1)"],
  ["Uncached input", "var(--s2)"],
  ["Cache write", "var(--s3)"],
  ["Output", "var(--s4)"],
] as const;

function Trace({ trace, day }: { trace: TraceView; day: string }) {
  const tip = useTip();
  const calls = trace.calls;
  const t0 = calls[0]?.at ?? 0;
  const t1 = Math.max(t0 + 60_000, calls[calls.length - 1]?.at ?? 0);
  const X = (t: number) => L + ((Math.min(Math.max(t, t0), t1) - t0) / (t1 - t0)) * (R - L);
  const costOf = (c: TraceCall) => c.parts[0] + c.parts[1] + c.parts[2] + c.parts[3];
  const aTicks = niceTicks(Math.max(...calls.map(costOf)));
  const aTop = aTicks[aTicks.length - 1] ?? 1;
  const markers = trace.markers.filter((m) => m.at >= t0 && m.at <= t1).map((m) => ({ ...m, x: X(m.at), end: X(m.at) > R - 90 }));
  const rows = markerRows(markers);
  // Each further row of labels moves the chart down by a line.
  const extra = Math.max(0, ...rows) * 18;
  const A_T = 26 + extra;
  const A_B = 190 + extra;
  const ya = (v: number) => A_B - ((A_B - A_T) * v) / aTop;
  const cTicks = niceTicks(Math.max(...calls.map((c) => c.context)));
  const cTop = cTicks[cTicks.length - 1] ?? 1;
  const B_T = 10;
  const B_B = 140;
  const yb = (v: number) => B_B - ((B_B - B_T) * v) / cTop;
  const bands = calls.filter((c) => c.idle && c.gapMs !== null);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => t0 + (t1 - t0) * f);
  const axis = (h: number) => (
    <g>
      {ticks.map((t) => (
        <text key={t} x={X(t)} y={h + 14} textAnchor={t === t0 ? "start" : t === t1 ? "end" : "middle"}>{clock(t)}</text>
      ))}
    </g>
  );
  const bandsSvg = (top: number, bottom: number) =>
    bands.map((c) => (
      <rect key={c.at} data-idle={c.cold ? "cold" : "idle"} x={X(c.at - (c.gapMs ?? 0))} width={Math.max(2, X(c.at) - X(c.at - (c.gapMs ?? 0)))} y={top} height={bottom - top} style={{ fill: "var(--crit)", opacity: 0.14 }} {...tip.bind(<><b>idle {span(c.gapMs ?? 0)}</b>, past the cache lifetime{c.cold ? `; the next call re-wrote ${fmt(c.parts[2])} of effective usage as cache write` : ""}</>)} />
    ));
  const cold = calls.filter((c) => c.cold);
  return (
    <div className="card" data-day={day}>
      <Legend label="Legend" items={[...PARTS.map(([name, colour]) => ({ name, colour })), { name: "Idle past the cache lifetime", colour: "var(--crit)" }]} />
      <div className="scroll">
        <svg viewBox={`0 0 ${W} ${215 + extra}`} role="img" aria-label="Effective cost per call" onPointerDown={tip.clear} onPointerLeave={tip.clear}>
          {aTicks.map((v) => (
            <g key={v}>
              <line x1={L} x2={R} y1={ya(v)} y2={ya(v)} style={{ stroke: v === 0 ? "var(--axis)" : "var(--grid)" }} />
              <text x={L - 8} y={ya(v) + 5} textAnchor="end">{axisLabel(v)}</text>
            </g>
          ))}
          {bandsSvg(A_T, A_B)}
          {calls.map((c) => {
            let acc = 0;
            return (
              <g key={c.at}>
                {c.parts.map((v, j) => {
                  if (v <= 0) {
                    return null;
                  }
                  const y0 = ya(acc);
                  acc += v;
                  return <rect key={j} x={X(c.at) - 1.5} y={ya(acc)} width={3} height={Math.max(0.5, y0 - ya(acc))} style={{ fill: PARTS[j]?.[1] }} />;
                })}
                <rect x={X(c.at) - 3} y={A_T} width={6} height={A_B - A_T} fill="transparent" {...tip.bind(
                  <>
                    <b>{clock(c.at)}</b>{c.idle ? ` · after ${span(c.gapMs ?? 0)} idle` : c.gapMs === null ? "" : ` · ${span(c.gapMs)} after the previous`}
                    <br />cache read {fmt(c.parts[0])} · uncached {fmt(c.parts[1])} · cache write {fmt(c.parts[2])} · output {fmt(c.parts[3])} (effective)
                    <br />context {fmt(c.context)} · {c.model}
                  </>,
                )} />
              </g>
            );
          })}
          {markers.map((m, i) => (
            <g key={`${m.at}-${m.label}`} data-marker={m.label}>
              <line x1={m.x} x2={m.x} y1={A_T - 8 - (rows[i] ?? 0) * 18} y2={A_B} style={{ stroke: "var(--ink2)", strokeDasharray: "3 3" }} />
              <text x={m.x} y={A_T - 12 - (rows[i] ?? 0) * 18} textAnchor={m.end ? "end" : "start"}>▼ {m.label}</text>
            </g>
          ))}
          {axis(A_B)}
        </svg>
        <svg viewBox={`0 0 ${W} 165`} role="img" aria-label="Context size per call" onPointerDown={tip.clear} onPointerLeave={tip.clear}>
          {cTicks.map((v) => (
            <g key={v}>
              <line x1={L} x2={R} y1={yb(v)} y2={yb(v)} style={{ stroke: v === 0 ? "var(--axis)" : "var(--grid)" }} />
              <text x={L - 8} y={yb(v) + 5} textAnchor="end">{axisLabel(v)}</text>
            </g>
          ))}
          {bandsSvg(B_T, B_B)}
          <path d={calls.map((c, i) => `${i === 0 ? "M" : "L"}${X(c.at).toFixed(1)} ${yb(c.context).toFixed(1)}`).join(" ")} fill="none" style={{ stroke: "var(--s7)", strokeWidth: 2 }} />
          {trace.markers.filter((m) => m.at >= t0 && m.at <= t1).map((m) => (
            <line key={`${m.at}-${m.label}`} x1={X(m.at)} x2={X(m.at)} y1={B_T} y2={B_B} style={{ stroke: "var(--ink2)", strokeDasharray: "3 3" }} />
          ))}
          {axis(B_B)}
        </svg>
      </div>
      <p className="note">
        {calls.length} calls on {day}; {bands.length === 0 ? "no idle gap past the cache lifetime" : `${bands.length} idle gap${bands.length === 1 ? "" : "s"} past the cache lifetime (5 minutes, 1 hour when the call wrote the 1-hour tier), ${cold.length} of them re-wrote a large context`}.
        {trace.turns > 0 ? ` ${trace.turns} T3 per-turn rows are left out: they carry no per-call tokens, gaps or context.` : ""} Top: what each call cost, in effective usage. Bottom: the context size at that call. Red bands: idle gaps; the call after one re-read the whole context.
      </p>
      {tip.node}
    </div>
  );
}

export function TraceTab({ route, filter, tick }: { route: MetricsRoute; filter: Filter; tick: Tick }) {
  const trace = useTrace(route.thread, route.day, tick);
  const heaviest = useDrill(filter, null, tick, route.thread === null);
  if (route.thread === null) {
    return (
      <div className="card">
        <p className="note">Pick a thread to see it call by call: the heaviest threads of the range, or open a braid on the By braid view.</p>
        {heaviest.state === "ready" ? <ThreadsTable drill={heaviest.data} route={route} /> : <p className="note">{heaviest.state === "loading" ? "Loading…" : heaviest.message}</p>}
      </div>
    );
  }
  if (trace.state === "loading") {
    return <p className="sub mt-3">Loading…</p>;
  }
  if (trace.state === "error") {
    return <p className="mt-3 rounded-lg bg-red-50 p-4 text-red-800">{trace.message}</p>;
  }
  if ("note" in trace.data) {
    return <p role="note" className="card note">{trace.data.note}</p>;
  }
  const data = trace.data;
  const pick = (day: string) => (location.hash = metricsHash(route.programme, route.days, { ...route, tab: "trace", day }));
  const i = data.days.findIndex((d) => d.day === data.day);
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
        <a className="chip" href={metricsHash(route.programme, route.days, { ...route, tab: "trace", thread: null, day: null })}>All threads</a>
        <span className="chip on">{data.label}</span>
        <button type="button" className="chip" disabled={i <= 0} onClick={() => pick(data.days[i - 1]?.day ?? "")} aria-label="Previous day">‹</button>
        <select value={data.day ?? ""} onChange={(e) => pick(e.target.value)} aria-label="Day">
          {data.days.map((d) => <option key={d.day} value={d.day}>{d.day} ({d.calls} calls)</option>)}
        </select>
        <button type="button" className="chip" disabled={i < 0 || i >= data.days.length - 1} onClick={() => pick(data.days[i + 1]?.day ?? "")} aria-label="Next day">›</button>
      </div>
      {data.day === null ? <p className="card note">No per-call rows for this thread{data.turns > 0 ? `: its ${data.turns} rows are T3 per-turn totals, which carry no per-call tokens, gaps or context` : ""}.</p> : <Trace trace={data} day={data.day} />}
    </>
  );
}
