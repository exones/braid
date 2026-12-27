// The pace on the page (0135/C, docs/board.md "The pace"): the headline, the week's line with its forecast, the places and the last
// changes, as the approved mockup (pace-panel.html in the item's folder). The words and numbers are in src/board/pace-view.ts.
import { useContext, useEffect, useState } from "react";
import { aimWords, askedWords, changeWords, dayTime, evenUse, forecastWords, headline, lastsWords, placesNotes, speedWords, type PaceBoard, type PaceProviderView, type PaceTone, type PaceWindowView } from "../../src/board/pace-view.ts";
import type { PaceSettings } from "../../src/pace/state.ts";
import type { GoesBack } from "../../src/pace/order.ts";
import { usedWhole } from "../../src/braids/percent.ts";
import { postAction } from "./api.ts";
import { RefreshContext } from "./Close.tsx";
import { toast } from "./Lanes.tsx";

export const PACE_PILL: Readonly<Record<PaceTone, string>> = {
  ok: "bg-teal-100 text-teal-800",
  warn: "bg-amber-100 text-amber-800",
  over: "bg-red-100 text-red-800",
  pause: "bg-sky-100 text-sky-800",
  plain: "bg-slate-100 text-slate-700",
  frozen: "bg-slate-100 text-slate-600",
};
export const PACE_CHIP: Readonly<Record<PaceTone, string>> = {
  ok: "border-slate-200 bg-white",
  plain: "border-slate-200 bg-white",
  warn: "border-amber-300 bg-amber-50",
  over: "border-red-300 bg-red-50 text-red-900",
  pause: "border-sky-300 bg-sky-50 text-sky-900",
  frozen: "border-dashed border-slate-300 bg-white text-slate-500",
};
const PACE_FILL: Readonly<Record<PaceTone, string>> = { ok: "bg-slate-400", plain: "bg-slate-400", frozen: "bg-slate-300", warn: "bg-amber-600", over: "bg-red-600", pause: "bg-sky-600" };

/** A window on a chip: `Week 46% left` with a bar of what is left under it; the tick is where agents are paused, the blue point what even use would leave now (0135/N). */
export function ChipWindow({ w, tone, now }: { w: PaceWindowView; tone: PaceTone; now: Date }) {
  const even = evenUse(w, now);
  return (
    <span className="flex w-[100px] flex-col gap-0.5">
      <span className="text-[11px] tabular-nums">
        {w.monthly ? "Month" : w.kind === "session" ? "Session" : "Week"} {Math.round(w.left)}% left
      </span>
      <span className="relative block h-[5px] rounded-sm bg-slate-200">
        <span className={`absolute inset-y-0 left-0 rounded-sm ${PACE_FILL[tone]}`} style={{ width: `${Math.min(100, Math.max(0, w.left))}%` }} />
        <span className="absolute -inset-y-0.5 w-0.5 rounded-sm bg-slate-700" style={{ left: `${w.thresholdLeft}%` }} />
        {even !== null && <span data-even={Math.round(100 - even)} className="absolute top-[3px] size-[7px] -translate-x-1/2 rotate-45 border border-white bg-blue-600" style={{ left: `${Math.min(100, Math.max(0, 100 - even))}%` }} />}
      </span>
    </span>
  );
}

const LEFT = 34;
const RIGHT = 594;
const DAY = 24 * 3_600_000;
const yOf = (used: number): number => 150 - used * 1.35;

/** The window's line of percent used, the aim, the reset and the forecast's range at the present speed. */
function Chart({ w, now }: { w: PaceWindowView; now: Date }) {
  if (w.startsAt === null || w.resetsAt === null) {
    return null;
  }
  const start = Date.parse(w.startsAt);
  const reset = Date.parse(w.resetsAt);
  const x = (at: number): number => LEFT + Math.min(1, Math.max(0, (at - start) / (reset - start))) * (RIGHT - LEFT);
  const line = w.line.filter(([at]) => at >= start);
  const [at, used] = line[line.length - 1] ?? [Math.min(reset, now.getTime()), w.used];
  const days = Math.max(1, Math.ceil((reset - start) / DAY / 7));
  const ticks = Array.from({ length: Math.ceil((reset - start) / (days * DAY)) }, (_, i) => start + i * days * DAY);
  // The "even use" label stands on the half of its line that "now" and the forecast's words leave free, on the side away from the used line.
  const label = (at - start) / (reset - start) > 0.5 ? 0.3 : 0.75;
  const behind = used < (w.aim * (at - start)) / (reset - start);
  // Where the forecast at one speed leaves the picture: the reset, or 100% before it.
  const end = (high: number): readonly [number, number] => (high <= 100 ? [reset, high] : [at + ((100 - used) / (high - used)) * (reset - at), 100]);
  const cone = (() => {
    if (w.forecast === null) {
      return null;
    }
    const low = end(w.forecast.low);
    const high = end(w.forecast.high);
    const corner = high[1] === 100 && low[1] < 100 ? [[reset, 100] as const] : [];
    return [[at, used] as const, high, ...corner, low].map(([t, v]) => `${x(t)},${yOf(v)}`).join(" ");
  })();
  const text = "fill-slate-500 text-[11px] max-[480px]:text-[17px]";
  const dark = "fill-slate-700 text-[11px] font-semibold max-[480px]:text-[17px]";
  return (
    <svg viewBox="0 0 604 174" role="img" aria-label={`${usedWhole(w.used)}% used; ${forecastWords(w, now)}`} className="mt-1 block w-full" data-pace-chart>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={RIGHT} y1={yOf(v)} y2={yOf(v)} className="stroke-slate-200" />
          <text x={LEFT - 4} y={yOf(v) + 4} textAnchor="end" className="fill-slate-500 text-[11px] max-[480px]:text-[13px]">{v}%</text>
        </g>
      ))}
      {ticks.map((t, i) => (i === ticks.length - 1 && ticks.length > 1 ? null : <text key={t} x={x(t)} y={169} className={i > 0 && i === ticks.length - 2 ? `${text} max-[480px]:hidden` : text}>{days === 1 ? dayTime(t).slice(0, 3) : `${new Date(t).getDate()}.${new Date(t).getMonth() + 1}.`}</text>))}
      <line x1={LEFT} x2={RIGHT} y1={yOf(w.aim)} y2={yOf(w.aim)} strokeDasharray="4 3" className="stroke-slate-600" />
      <text x={LEFT + 4} y={yOf(w.aim) + 15} className={dark}>aim {Math.round(w.aim)}%</text>
      <line x1={x(start)} y1={yOf(0)} x2={x(reset)} y2={yOf(w.aim)} data-even-line className="stroke-teal-600" />
      <text x={x(start + (reset - start) * label)} y={yOf(w.aim * label) + (behind ? -8 : 16)} className="fill-teal-700 text-[11px] max-[480px]:text-[15px]">even use</text>
      <line x1={RIGHT} x2={RIGHT} y1={yOf(100)} y2={yOf(0)} className="stroke-slate-600" />
      <text x={RIGHT} y={169} textAnchor="end" className={text}>reset {dayTime(reset)}</text>
      {cone !== null && <polygon points={cone} data-forecast className="fill-blue-600 opacity-20" />}
      {cone !== null && <text x={Math.min(x(at) + 10, 430)} y={yOf(used) + 18} className="fill-slate-500 text-[11px] max-[480px]:hidden">forecast at the present speed</text>}
      <polyline points={line.map(([t, v]) => `${x(t)},${yOf(v)}`).join(" ")} fill="none" strokeWidth="2" strokeLinejoin="round" className="stroke-blue-600" />
      <circle cx={x(at)} cy={yOf(used)} r="4.5" strokeWidth="2" className="fill-blue-600 stroke-white" />
      <text x={x(at) + (x(at) < 130 ? 8 : -8)} y={yOf(used) - 9} textAnchor={x(at) < 130 ? "start" : "end"} className={dark}>{usedWhole(w.used)}% used</text>
    </svg>
  );
}

const Fact = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div className="rounded-md bg-slate-50 px-2 py-1">
    <span className="block text-[11px] text-slate-500">{name}</span>
    <b className="text-[13px] tabular-nums">{children}</b>
  </div>
);

const RULES: readonly { readonly value: GoesBack; readonly name: string; readonly says: string }[] = [
  { value: "started", name: "Started first", says: "The one that started last goes back first." },
  { value: "done", name: "Closest to done", says: "The one with the most strands left goes back first; of equals, the one started last." },
];

/** The one setting of the pace the page changes (0135/N): who goes back first when too many braids are at work, for the whole computer. */
export function GoesBackSetting({ rule, project }: { rule: GoesBack; project: string | null }) {
  const refresh = useContext(RefreshContext);
  const [busy, setBusy] = useState(false);
  // The choice stays shown until the board read after it brings the new rule, or the action is refused.
  const [picked, setPicked] = useState<GoesBack | null>(null);
  useEffect(() => setPicked(null), [rule]);
  const choose = (value: GoesBack): void => {
    setBusy(true);
    setPicked(value);
    postAction("pace-goes-back", { ...(project === null ? {} : { project }), value })
      .then(refresh, (err: unknown) => {
        setPicked(null);
        toast(`Who goes back first: ${err instanceof Error ? err.message : "failed"}`, true);
      })
      .finally(() => setBusy(false));
  };
  return (
    <fieldset data-goes-back-setting className="mb-2 rounded-lg border border-blue-600 px-2.5 pb-2 text-xs">
      <legend className="px-1 text-[13px]">Too many at work: who goes back first?</legend>
      {RULES.map((r) => (
        <label key={r.value} className="flex cursor-pointer items-start gap-2 py-1 max-md:min-h-11">
          <input type="radio" name="goes-back" value={r.value} checked={(picked ?? rule) === r.value} disabled={busy} onChange={() => choose(r.value)} className="mt-0.5" />
          <span>
            <b className="block text-[13px]">{r.name}</b>
            <span className="text-slate-600">{r.says}</span>
          </span>
        </label>
      ))}
      <p className="mt-1 text-[11.5px] text-slate-500">Applies to every project on this computer.</p>
    </fieldset>
  );
}

/** Asks T3 for a new reading at once (the board's `pace-read` action). */
export function ReadAgain({ provider, project }: { provider: string; project: string | null }) {
  const refresh = useContext(RefreshContext);
  const [busy, setBusy] = useState(false);
  const ask = (): void => {
    setBusy(true);
    postAction<{ ok: boolean; said: string }>("pace-read", { ...(project === null ? {} : { project }), provider })
      .then(
        (r) => {
          toast(`${provider}: ${r.said}`, !r.ok);
          refresh();
        },
        (err: unknown) => toast(`Read again: ${err instanceof Error ? err.message : "failed"}`, true),
      )
      .finally(() => setBusy(false));
  };
  return (
    <button type="button" disabled={busy} onClick={ask} title="Ask T3 to read this provider’s usage now" className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs hover:border-blue-600 disabled:cursor-default disabled:opacity-60 max-md:min-h-11">
      {busy ? "Reading…" : "Read again"}
    </button>
  );
}

export type Titles = (project: string, id: string) => string | null;

/** A provider's pace: the window that decides, the places with what takes them, what came of asking T3, and the last changes. */
export function PaceSection({ p, w, board, settings, watching, page, titles, now }: { p: PaceProviderView; w: PaceWindowView; board: PaceBoard; settings: PaceSettings; watching: string | null; page: string | null; titles: Titles; now: Date }) {
  const asked = askedWords(p, settings, now);
  const free = p.places === null ? 0 : Math.max(0, p.places - p.taken.length);
  return (
    <div data-pace={p.instanceId}>
      <p data-pace-head className="mt-1.5 text-[15px] font-semibold">{headline(p, w, settings.room, now)}</p>
      <Chart w={w} now={now} />
      <div className="mt-1.5 grid grid-cols-3 gap-1.5 max-[480px]:grid-cols-1">
        <Fact name="Speed now">{speedWords(w, now)}</Fact>
        <Fact name="Lasts until the reset at">{lastsWords(w)}</Fact>
        <Fact name="Forecast">{forecastWords(w, now)}</Fact>
      </div>
      {watching !== null && (
        <p data-watching className="mt-2 rounded-md border-l-[3px] border-sky-600 bg-sky-50 px-2 py-1 text-xs text-sky-900">
          Watching: {watching} measures {p.instanceId} and sets its places. This one only shows them.
        </p>
      )}
      {p.places !== null && (
        <div data-places className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <b className="text-[13px]">Places: {p.places}</b>
          {p.taken.map((t) => (
            <span key={`${t.project}/${t.id}`} title={titles(t.project, t.id) ?? undefined} className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5">
              {t.project === page ? "" : `${t.project} `}{t.id}
            </span>
          ))}
          {Array.from({ length: free }, (_, i) => <span key={i} className="rounded-md border border-dashed border-slate-400 px-1.5 py-0.5 text-slate-500">free</span>)}
        </div>
      )}
      {[...placesNotes(p, now, page, board.mode === "on"), ...(asked === null ? [] : [asked]), aimWords(w, settings)].map((line) => <p key={line} className="mt-1 text-xs text-slate-600">{line}</p>)}
      <Changes p={p} w={w} board={board} settings={settings} />
    </div>
  );
}

function Changes({ p, w, board, settings }: { p: PaceProviderView; w: PaceWindowView; board: PaceBoard; settings: PaceSettings }) {
  if (!p.runsWorkers) {
    return null;
  }
  if (p.changes.length === 0) {
    return <p className="mt-1.5 text-[11px] text-slate-500">{board.traced ? "No change in the last two weeks." : "The changes and why are kept while tracing is on (braid trace on)."}</p>;
  }
  return (
    <table data-changes className="mt-1.5 w-full border-collapse text-xs">
      <tbody>
        {p.changes.map((r) => (
          <tr key={`${r.at} ${r.event}`} className="border-t border-slate-100 align-top">
            <td className="py-0.5 pr-3 whitespace-nowrap tabular-nums text-slate-500">{dayTime(r.at)}</td>
            <td className="w-full py-0.5">{changeWords(r, w.aim, settings.room)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
