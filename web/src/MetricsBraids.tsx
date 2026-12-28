// The By braid view (0132/F): who spends the usage and on what. One row per braid (a PM thread's programme is a row of its own), split by
// role, with the strands merged in the range, usage per merged strand, fix rounds and the share spent on cold re-reads; a click opens the
// row's strands and threads, and a thread opens its trace.
import { metricsHash, type MetricsRoute } from "../../src/board/route.ts";
import { useDrill, type Drill, type MetricsPageView, type Tick } from "./api.ts";
import { ItemNotes, Legend, RoleBar, fmt, roleColour, useTip } from "./MetricsKit.tsx";

type Filter = { programme: string | null; days: number; provider: string | null };

const share = (n: number): string => (n === 0 ? "0%" : n < 0.01 ? "<1%" : `${Math.round(n * 100)}%`);

/** The threads of a drill, heaviest first; the label opens the thread's trace. */
export function ThreadsTable({ drill, route }: { drill: Drill; route: MetricsRoute }) {
  if (drill.threads.length === 0) {
    return <p className="note">No threads with calls in this range.</p>;
  }
  return (
    <div className="scroll">
      <table aria-label="Threads">
        <thead><tr><th>Thread</th><th>Role</th><th style={{ textAlign: "right" }}>Effective</th><th style={{ textAlign: "right" }}>Calls</th><th style={{ textAlign: "right" }}>Cold re-reads</th></tr></thead>
        <tbody>
          {drill.threads.map((t) => (
            <tr key={t.thread}>
              <td><a href={metricsHash(route.programme, route.days, { ...route, tab: "trace", thread: t.thread, day: null })}>{t.label}</a></td>
              <td><i className="mr-1.5 inline-block size-2.5 rounded-sm align-[-1px]" style={{ background: roleColour(t.role) }} />{t.role}</td>
              <td style={{ textAlign: "right" }}>{fmt(t.effective)}</td>
              <td style={{ textAlign: "right" }}>{t.calls}</td>
              <td style={{ textAlign: "right" }}>{share(t.cold)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Opened({ group, filter, route, tick }: { group: string; filter: Filter; route: MetricsRoute; tick: Tick }) {
  const drill = useDrill(filter, group, tick);
  const tip = useTip();
  if (drill.state !== "ready") {
    return <p className="note">{drill.state === "loading" ? "Loading…" : drill.message}</p>;
  }
  const max = Math.max(1, ...drill.data.strands.map((s) => s.effective));
  return (
    <div className="card" aria-label={`${group} opened`}>
      <h3 className="mb-1 font-semibold">{group}</h3>
      {drill.data.strands.length > 0 && (
        <div className="scroll">
          <table aria-label="Strands">
            <thead><tr><th>Strand</th><th style={{ textAlign: "right" }}>Effective</th><th>Split by role</th><th style={{ textAlign: "right" }}>Calls</th></tr></thead>
            <tbody>
              {drill.data.strands.map((s) => (
                <tr key={s.key}>
                  <td>{s.key}</td>
                  <td style={{ textAlign: "right" }}>{fmt(s.effective)}</td>
                  <td><RoleBar roles={s.roles} total={s.effective} width={(s.effective / max) * 220} tip={tip} /></td>
                  <td style={{ textAlign: "right" }}>{s.calls}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h4 className="mb-1 mt-3 font-semibold">Threads</h4>
      <ThreadsTable drill={drill.data} route={route} />
      {tip.node}
    </div>
  );
}

export function Braids({ view, route, filter, tick }: { view: MetricsPageView; route: MetricsRoute; filter: Filter; tick: Tick }) {
  const tip = useTip();
  const max = Math.max(1, ...view.braids.map((b) => b.effective));
  const roles = [...new Set(view.braids.flatMap((b) => Object.keys(b.roles)))];
  return (
    <>
      <div className="card">
        {view.braids.length === 0 ? (
          <p className="note">No calls in this range.</p>
        ) : (
          <>
            <Legend label="Legend" items={roles.map((r) => ({ name: r, colour: roleColour(r) }))} />
            <div className="scroll">
              <table aria-label="By braid">
                <thead>
                  <tr><th>Braid</th><th style={{ textAlign: "right" }}>Effective</th><th>Split by role</th><th style={{ textAlign: "right" }}>Strands merged</th><th style={{ textAlign: "right" }}>Per strand</th><th style={{ textAlign: "right" }}>Fix rounds</th><th style={{ textAlign: "right" }}>Cold re-reads</th></tr>
                </thead>
                <tbody>
                  {view.braids.map((b) => (
                    <tr key={b.key} className={`pick ${route.group === b.key ? "on" : ""}`} onClick={() => (location.hash = metricsHash(route.programme, route.days, { ...route, tab: "braids", group: route.group === b.key ? null : b.key }))}>
                      <td style={{ whiteSpace: "nowrap" }}>{b.key}</td>
                      <td style={{ textAlign: "right" }}>{fmt(b.effective)}</td>
                      <td><RoleBar roles={b.roles} total={b.effective} width={(b.effective / max) * 220} tip={tip} /></td>
                      <td style={{ textAlign: "right" }}>{b.merged ?? "–"}</td>
                      <td style={{ textAlign: "right" }}>{b.perStrand === null ? "–" : fmt(b.perStrand)}</td>
                      <td style={{ textAlign: "right" }}>{b.fixRounds ?? "–"}</td>
                      <td style={{ textAlign: "right" }}>{share(b.cold)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="note">
          Click a braid to open its strands and threads. Strands merged: PRs merged in the range (from the briefs and GitHub; “–” {view.itemsPending ? "while those are still being read" : "when those can’t be read here"}). Per strand: the braid’s whole usage over the strands it merged. Fix rounds: reviews after the first, per item. Cold re-reads: the share of usage that re-wrote a large context after the cache expired.
        </p>
        <ItemNotes notes={view.itemNotes} />
        {tip.node}
      </div>
      {route.group !== null && <Opened group={route.group} filter={filter} route={route} tick={tick} />}
    </>
  );
}
