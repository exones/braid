// The pace on the page (0135/B, docs/board.md "The pace"): the bar, the slots, the recent decisions and a launch waiting for a slot,
// as the approved mockups (docs/design/board-mockups/pace-*.html). The words and numbers are in src/board/pace-view.ts.
import { aimWords, barOf, BAND_WORDS, decisionLines, oldestOf, ordinal, slotSquares, slotWords, shortWords, toneOfBand, unslottedWords, waitedText, windowWords, type PaceBoard, type PaceProviderView, type PaceTone, type PaceWindowView, type DecisionLine } from "../../src/board/pace-view.ts";
import { resetText } from "../../src/board/limits-view.ts";
import { clock } from "../../src/board/pause.ts";
import type { TaggedCard } from "./api.ts";

const FILL: Readonly<Record<PaceTone, string>> = { under: "bg-teal-600", on: "bg-slate-500", over: "bg-amber-600", far: "bg-red-600", pause: "bg-sky-600" };
export const PACE_PILL: Readonly<Record<PaceTone | "frozen" | "slot" | "plain", string>> = {
  under: "bg-teal-100 text-teal-800",
  on: "bg-slate-100 text-slate-700",
  over: "bg-amber-100 text-amber-800",
  far: "bg-red-100 text-red-800",
  pause: "bg-sky-100 text-sky-800",
  frozen: "bg-slate-100 text-slate-600",
  slot: "bg-violet-100 text-violet-800",
  plain: "bg-slate-100 text-slate-700",
};
export const PACE_CHIP: Readonly<Record<PaceTone | "frozen", string>> = {
  under: "border-slate-200 bg-white",
  on: "border-slate-200 bg-white",
  over: "border-amber-300 bg-amber-50",
  far: "border-red-300 bg-red-50 text-red-900",
  pause: "border-sky-300 bg-sky-50 text-sky-900",
  frozen: "border-dashed border-slate-300 bg-white text-slate-500",
};

const Pill = ({ tone, children }: { tone: keyof typeof PACE_PILL; children: React.ReactNode }) => <span className={`rounded-full px-2 text-[11px] font-semibold whitespace-nowrap ${PACE_PILL[tone]}`}>{children}</span>;

/** The bar: what is left before the aim, shrinking from the right; the marker is the time left; the striped stub is the cushion to the pause. */
export function PaceBar({ w, tone, big = false, dim = false }: { w: PaceWindowView; tone?: PaceTone; big?: boolean; dim?: boolean }) {
  const b = barOf(w);
  const h = big ? "h-3.5" : "h-[7px]";
  return (
    <span className="flex w-full items-center" data-pace-bar={tone ?? toneOfBand(w.band)}>
      <span className={`relative flex-none border-l-[3px] border-red-800 ${h} ${big ? "w-[30px]" : "w-3.5"}`} style={{ background: "repeating-linear-gradient(135deg,#fecaca 0 2px,#fff 2px 4px)" }}>
        <span className="absolute inset-y-0 right-0 bg-red-400/40" style={{ width: `${b.cushion}%` }} />
      </span>
      <span className={`relative block flex-1 rounded-r-sm border-l border-slate-600 bg-slate-200 ${h} ${dim ? "opacity-40" : ""}`}>
        <span data-fill={Math.round(b.fill)} className={`absolute inset-y-0 left-0 rounded-r-sm ${FILL[tone ?? toneOfBand(w.band)]}`} style={{ width: `${b.fill}%` }} />
        <span data-marker={Math.round(b.marker)} className="absolute -inset-y-[3px] -ml-px w-[3px] rounded-sm bg-slate-900 ring-1 ring-white" style={{ left: `${b.marker}%` }} />
      </span>
    </span>
  );
}

/** A window on a chip: `Week 46% left` with its pace bar under it. */
export function ChipWindow({ w, tone, dim }: { w: PaceWindowView; tone: PaceTone | undefined; dim: boolean }) {
  return (
    <span className="flex w-[100px] flex-col gap-0.5">
      <span className="text-[11px] tabular-nums">
        {w.kind === "session" ? "Session" : w.kind === "weekly" ? "Week" : "Month"} {Math.round(w.left)}% left
      </span>
      <PaceBar w={w} {...(tone === undefined ? {} : { tone })} dim={dim} />
    </span>
  );
}

const SQUARE: Readonly<Record<"used" | "free" | "extra" | "unknown", string>> = {
  used: "border-violet-600 bg-violet-600",
  free: "border-violet-600",
  extra: "border-amber-600 bg-amber-600",
  unknown: "border-dashed border-slate-400",
};

const Squares = ({ p, now }: { p: PaceProviderView; now: Date }) => (
  <>
    {slotSquares(p, now).map((s, i) => (
      <span key={i} data-slot={s} className={`inline-block h-3.5 w-[22px] rounded-sm border-[1.5px] ${SQUARE[s]}`} />
    ))}
  </>
);

/** One window of the panel: the bar and the line that adds up, its reset and, for a short window, what it does. */
export function PaceWindowRow({ w, sets, tone, dim, lastRead, now }: { w: PaceWindowView; sets: boolean; tone: PaceTone | undefined; dim: boolean; lastRead: string | null; now: Date }) {
  const words = windowWords(w);
  const short = shortWords(w);
  return (
    <div className="mt-2 grid grid-cols-[92px_1fr] items-center gap-x-2 gap-y-0.5 text-xs min-[1000px]:grid-cols-[92px_minmax(0,380px)_1fr]" data-pace-window={w.id}>
      <span>
        {w.label}
        {sets && <span className="mt-0.5 block"><Pill tone="plain">sets the pace</Pill></span>}
      </span>
      <PaceBar w={w} {...(tone === undefined ? {} : { tone })} big dim={dim} />
      <span className="min-[1000px]:hidden" />
      <span className="text-[11px] text-slate-600">
        {words.lead} · <b>{words.gap}</b>
        <span className="block text-slate-500">
          {lastRead ?? resetText(w.resetsAt, w.used === 0 && w.resetsAt === null, now)}
          {short !== null && ` · ${short}`}
        </span>
      </span>
    </div>
  );
}

/** Below a provider's windows: the aim, another board's note, the slots, the launches waiting and the recent decisions. */
export function PaceSection({ p, board, paused, watching, titles, now }: { p: PaceProviderView; board: PaceBoard; paused: boolean; watching: string | null; titles: (braid: string) => string | null; now: Date }) {
  const mode = board.mode ?? "shadow";
  const real = p.waiting;
  const oldest = oldestOf(real);
  const lines = decisionLines(p, board);
  return (
    <div data-pace={p.instanceId}>
      {p.windows.length > 0 && <p className="mt-2 text-[11px] text-slate-500">{aimWords(p.windows)} (<code className="rounded bg-slate-100 px-1 font-mono">braid limits set</code>).</p>}
      {watching !== null && (
        <p data-watching className="mt-2 rounded-md border-l-[3px] border-sky-600 bg-sky-50 px-2 py-1 text-xs text-sky-900">
          Watching: {watching} moves the slots for {p.instanceId}. This one only shows them.
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
        <b>Slots</b> <Squares p={p} now={now} /> <span data-slot-words>{slotWords(p, mode, paused, now)}</span>
      </div>
      {real.length > 0 && oldest !== null && (
        <div className="mt-2 text-xs" data-waiting>
          <b>{mode === "shadow" ? "Would wait for a slot" : "Waiting for a slot"}: {real.length}</b> · oldest {waitedText(oldest, now)} · only workers and reviewers ever wait
          <table className="mt-1 w-full border-collapse text-xs">
            <tbody>
              {real.map((w) => (
                <tr key={`${w.project}/${w.braid}/${w.strand}`} className="border-t border-slate-100 align-top">
                  <td className="py-0.5 pr-2">{ordinal(w.place)}</td>
                  <td className="py-0.5 pr-2"><b>{w.strand === null ? w.braid : `${w.braid}/${w.strand.split("/").at(-1)}`}</b> {w.title} · {w.role}</td>
                  <td className="py-0.5 pr-2 text-slate-500">{[w.project, w.programme].filter((x) => x !== null).join(" · ")}</td>
                  <td className="py-0.5 pr-2">{w.stage}</td>
                  <td className="py-0.5 pr-2">{p.pace.band === null ? "" : <Pill tone={toneOfBand(p.pace.band)}>{BAND_WORDS[toneOfBand(p.pace.band)]}</Pill>}</td>
                  <td className="py-0.5 whitespace-nowrap">{waitedText(w.since, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {p.unslottedShare !== null && <p className="mt-1.5 text-[11px] text-slate-500">{unslottedWords(p.unslottedShare)}</p>}
      <Decisions provider={p.instanceId} lines={lines} board={board} titles={titles} />
    </div>
  );
}

const itemText = (item: NonNullable<DecisionLine["item"]>, title: string | null): React.ReactNode => (
  <>
    <b>{item.strand === null ? item.braid : `${item.braid}/${item.strand}`}</b> {title ?? ""} {item.role === null ? "" : `· ${item.role}`}
  </>
);

function Decisions({ provider, lines, board, titles }: { provider: string; lines: readonly DecisionLine[]; board: PaceBoard; titles: (braid: string) => string | null }) {
  return (
    <div className="mt-2 text-xs" data-decisions>
      <b>Recent decisions · {provider}</b> {board.mode === "shadow" ? <Pill tone="plain">shadow: nothing waits</Pill> : <Pill tone="slot">on</Pill>}
      {lines.length === 0 ? (
        <p className="text-[11px] text-slate-500">{board.traced ? "No decision in the last 24 h." : "The decision log is kept when tracing is on (braid trace on)."}</p>
      ) : (
        <table className="mt-1 w-full border-collapse">
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="border-t border-slate-100 align-top">
                <td className="py-0.5 pr-2 whitespace-nowrap tabular-nums">{clock(new Date(l.at).toISOString(), new Date(l.at))}</td>
                <td className="py-0.5 pr-2"><Pill tone={l.tone}>{l.pill}</Pill></td>
                <td className="py-0.5 pr-2">{l.item === null ? "" : itemText(l.item, titles(l.item.braid))}</td>
                <td className="py-0.5">{l.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {lines.length > 0 && <p className="text-[11px] text-slate-500">The full log: <code className="rounded bg-slate-100 px-1 font-mono">braid pace log</code> (kept when tracing is on).</p>}
    </div>
  );
}

const slotLines = (w: NonNullable<TaggedCard["slotWait"]>, now: Date): [string, string] => [
  `${ordinal(w.place)} in line · waiting ${waitedText(w.since, now)}`,
  `${w.provider}${w.band === null ? "" : ` · ${BAND_WORDS[toneOfBand(w.band)]}`} · ${w.stage}`,
];

/** A card's lines for its launch in the pace queue: violet for a real wait, a badge for a shadow one. */
export function SlotWaitLines({ braid, now }: { braid: TaggedCard; now: Date }) {
  const w = braid.slotWait;
  if (w === undefined) {
    return null;
  }
  if (w.shadow) {
    return <div className="mt-1" data-slot-wait="shadow"><Pill tone="slot">shadow: would have waited for a slot</Pill></div>;
  }
  const [place, more] = slotLines(w, now);
  return (
    <div className="mt-1 text-xs" data-slot-wait>
      <Pill tone="slot">⧗ waiting for a slot</Pill>
      <div className="mt-0.5">{w.strand === null ? "" : <b>{w.strand}: </b>}{place}</div>
      <div className="text-[11px] text-slate-500">{more}</div>
    </div>
  );
}

/** The card's details: what waits, why and what happens next. */
export function SlotWaitDetails({ wait, now }: { wait: NonNullable<TaggedCard["slotWait"]>; now: Date }) {
  if (wait.shadow) {
    return null;
  }
  return (
    <div className="mt-2 rounded-md border border-dashed border-violet-500 bg-violet-50 px-2.5 py-1.5 text-[13px]" data-slot-details>
      <div>
        <Pill tone="slot">⧗ waiting for a slot</Pill> <b>{ordinal(wait.place)} in line</b> on {wait.provider}
        {wait.band === null ? "" : ` (${BAND_WORDS[toneOfBand(wait.band)]})`} · waiting {waitedText(wait.since, now)}
      </div>
      <div className="mt-0.5">
        Wants: a <b>{wait.role}</b>{wait.stage === "finishing" ? " for its open PR" : wait.strand === null ? "" : ` for ${wait.strand}`} · {wait.stage}
        {wait.programme === null ? "" : ` · programme ${wait.programme}`}
      </div>
      <p className="mt-0.5 text-xs text-slate-500">Starts by itself: when a slot frees, the board wakes the coordinator that asked. After 12 h of waiting it goes first. To stop it from starting, hold the braid.</p>
    </div>
  );
}
