// The provider limits on the page (docs/board.md, "Provider limits"): the header chips, the phone strip and the limits panel.
import type { ReactNode } from "react";
import { Dialog } from "radix-ui";
import { percent, thresholdText, usedWhole } from "../../src/braids/percent.ts";
import { actingText, agentsText, badgeText, blindReason, chipNote, chipText, chipTitle, meterOf, resetText, STATE_TONE, repliesLine } from "../../src/board/limits-view.ts";
import { t3codeUrl } from "../../src/board/marks.ts";
import { chipPace, chipPlaces, evenWords, mainWindow, MODE_WORDS, paceLine, placesPill, spanOf, type PaceBoard, type PaceProviderView } from "../../src/board/pace-view.ts";
import { ChipWindow, GoesBackSetting, PACE_CHIP, PACE_PILL, PaceSection, ReadAgain, type Titles } from "./Pace.tsx";
import type { LimitsView, ProviderView, WindowReading } from "./api.ts";

const TONE_CHIP = {
  slate: "border-slate-200 bg-white",
  amber: "border-amber-300 bg-amber-50",
  red: "border-red-300 bg-red-50 text-red-900",
  sky: "border-sky-300 bg-sky-50 text-sky-900",
  dashed: "border-dashed border-slate-200 bg-white text-slate-500",
  orange: "border-2 border-orange-700 bg-orange-100 font-semibold text-orange-900",
} as const;
const TONE_FILL = { slate: "bg-slate-400", amber: "bg-amber-600", red: "bg-red-600", sky: "bg-sky-600" } as const;
const TONE_BADGE = {
  slate: "bg-green-100 text-green-800",
  amber: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800",
  sky: "bg-sky-100 text-sky-800",
  dashed: "bg-slate-100 text-slate-500",
  orange: "border border-orange-700 bg-orange-100 text-orange-900",
} as const;

/** A bar of what is left of one window: full at the start, shrinking from right to left to the threshold tick. */
function Track({ w, state, height }: { w: WindowReading; state: ProviderView["state"]; height: string }) {
  const meter = meterOf(w, state);
  return (
    <span className={`relative block rounded-sm bg-slate-200 ${height}`}>
      <span data-meter={meter.tone} className={`absolute inset-y-0 left-0 rounded-sm ${TONE_FILL[meter.tone]}`} style={{ width: `${meter.share}%` }} />
      <span className="absolute -inset-y-0.5 w-0.5 rounded-sm bg-slate-700" style={{ left: `${meter.tick}%` }} />
    </span>
  );
}

/** A window on a chip: `S 85%` with its bar under it. */
function Meter({ label, w, state }: { label: string; w: WindowReading; state: ProviderView["state"] }) {
  return (
    <span className="flex min-w-[40px] flex-col gap-0.5">
      <span className="text-[11px] tabular-nums">
        {label} {percent(w.leftPercent)}%
      </span>
      <Track w={w} state={state} height="h-[5px]" />
    </span>
  );
}

/** The pace of a provider on the page, when the board has one and its mode shows it. */
const paceOf = (pace: PaceBoard | null, id: string): PaceProviderView | null => (pace === null || pace.mode === null || pace.mode === "off" ? null : (pace.providers.find((v) => v.instanceId === id) ?? null));

/** The windows a chip draws: of each kind, the one with the least left. */
const chipWindows = (v: PaceProviderView): PaceProviderView["windows"] =>
  (["session", "week", "month"] as const).flatMap((span) => {
    const of = v.windows.filter((w) => spanOf(w) === span);
    return of.length === 0 ? [] : [of.reduce((a, w) => (w.left < a.left ? w : a))];
  });

/** A provider's chip: its name, what is left of its windows, its places and what its state adds. It opens the limits panel. */
function Chip({ p, pace, now, onOpen }: { p: ProviderView; pace: PaceBoard | null; now: Date; onOpen: () => void }) {
  const v = paceOf(pace, p.instanceId);
  const paced = p.state === "blind" ? null : chipPace(v, pace, { state: p.state, note: chipNote(p, now) });
  const tone = STATE_TONE[p.state];
  const note = chipNote(p, now);
  if (v !== null && paced !== null) {
    const windows = chipWindows(v);
    const places = chipPlaces(v);
    const pill = paced.note;
    return (
      <button
        type="button"
        onClick={onOpen}
        title={[chipTitle(p, now), ...windows.flatMap((w) => evenWords(w, now) ?? [])].join("\n")}
        aria-label={`${p.instanceId}: ${[...windows.map((w) => `${w.label} ${Math.round(w.left)}% left`), places ?? "", pill].filter((s) => s !== "").join(", ")}. Open the limits`}
        data-limits-chip={p.state}
        data-pace-tone={paced.tone}
        className={`inline-flex flex-none items-center gap-2 whitespace-nowrap rounded-lg border px-2 py-0.5 text-xs max-md:min-h-11 max-md:px-3 ${PACE_CHIP[paced.tone]}`}
      >
        <b>{p.instanceId}</b>
        {windows.map((w) => <ChipWindow key={w.id} w={w} tone={paced.tone} now={now} />)}
        {places !== null && <span>{places}</span>}
        <span className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL[paced.tone]}`}>{pill}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      title={chipTitle(p, now)}
      aria-label={`${p.instanceId}: ${[chipText(p), note === "" ? p.state : note].filter((s) => s !== "").join(", ")}. Open the limits`}
      data-limits-chip={p.state}
      className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-0.5 text-xs max-md:min-h-11 max-md:px-3 ${TONE_CHIP[tone]}`}
    >
      {p.state === "blind" && <span aria-hidden="true">⚠</span>}
      <b>{p.instanceId}</b>
      {(p.session !== null || p.weekly !== null) && (
        <span className="flex items-center gap-1.5">
          {p.session !== null && <Meter label="S" w={p.session} state={p.state} />}
          {p.session !== null && p.weekly !== null && <span aria-hidden="true">·</span>}
          {p.weekly !== null && <Meter label="W" w={p.weekly} state={p.state} />}
        </span>
      )}
      {note !== "" && <span className="text-[11px]">{note}</span>}
    </button>
  );
}

/** The header chips; they hide on the phone, where `LimitsStrip` shows them under the header. */
export function LimitChips({ view, now, onOpen }: { view: LimitsView; now: Date; onOpen: () => void }) {
  return <span className="flex min-w-0 flex-wrap items-center gap-1.5 max-md:hidden">{view.providers.map((p) => <Chip key={p.instanceId} p={p} pace={view.pace ?? null} now={now} onOpen={onOpen} />)}</span>;
}

/** On the phone the chips sit in a strip under the header, scrolling sideways; a tap opens the panel full-screen. */
export function LimitsStrip({ view, now, onOpen, lead }: { view: LimitsView | null; now: Date; onOpen: () => void; lead?: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 py-2 md:hidden">
      {lead}
      {[...(view?.providers ?? [])].sort((a, b) => Number(b.state === "blind") - Number(a.state === "blind")).map((p) => <Chip key={p.instanceId} p={p} pace={view?.pace ?? null} now={now} onOpen={onOpen} />)}
    </div>
  );
}

function WindowRow({ w, state, pace, now }: { w: WindowReading; state: ProviderView["state"]; pace: string | null; now: Date }) {
  return (
    <div className="mt-1.5">
      <div className="grid grid-cols-[92px_1fr_40px] items-center gap-2 text-xs max-md:grid-cols-[84px_1fr_36px]">
        <span>{w.label}</span>
        <Track w={w} state={state} height="h-[7px]" />
        <b className="text-right tabular-nums">{percent(w.leftPercent)}%</b>
      </div>
      <div className="text-[11px] text-slate-500">
        {percent(w.leftPercent)}% left · holds at {thresholdText(w.thresholdLeft)}% left · {resetText(w.resetsAt, w.reset, now)}
        {pace !== null && ` · ${pace}`}
      </div>
    </div>
  );
}

/** One provider of the panel: what its limits say, and its pace. */
export function ProviderBlock({ p, pace, watching, page, ask, titles, now }: { p: ProviderView; pace: PaceBoard | null; watching: string | null; page: string | null; ask: string | null; titles: Titles; now: Date }) {
  const tone = STATE_TONE[p.state];
  const agents = agentsText(p);
  const v = paceOf(pace, p.instanceId);
  const settings = pace?.settings ?? null;
  const main = v === null ? null : mainWindow(v);
  const pill = v === null || settings === null ? null : placesPill(v, main, settings, now);
  // The window the pace draws has its chart; the others keep a row, with their speed and forecast. A stale reading leaves them to the pace.
  const others = v === null ? [] : v.windows.filter((w) => w !== main);
  const paceLineOf = (id: string): string | null => {
    const w = others.find((x) => x.id === id);
    return w === undefined || v === null ? null : paceLine(w, now);
  };
  const rows = p.windows.filter((w) => w.id !== main?.id);
  return (
    <section className="border-t border-slate-100 py-2.5 [overflow-wrap:anywhere] first:border-t-0" data-provider={p.instanceId}>
      <div className="flex flex-wrap items-center gap-2">
        <b>{p.instanceId}{main !== null && ` · ${spanOf(main)}`}</b>
        {pill !== null && <span data-places-pill className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL[pill.tone]}`}>{pill.text}</span>}
        {(p.state !== "ok" || main === null) && <span className={`rounded-full px-2 text-[11px] font-semibold ${TONE_BADGE[tone]}`}>{badgeText(p, now)}</span>}
        <span className="flex-1" />
        <span className="text-xs text-slate-500">
          {p.roles.length === 0 ? "used by a running agent" : p.roles.join(", ")}
          {v !== null && v.ageMinutes !== null && ` · reading ${Math.round(v.ageMinutes)} min old`}
        </span>
        {v !== null && v.measured && settings?.refresh === true && <ReadAgain provider={p.instanceId} project={ask} />}
      </div>
      {v !== null && main !== null && pace !== null && settings !== null && <PaceSection p={v} w={main} board={pace} settings={settings} watching={watching} page={page} titles={titles} now={now} />}
      {rows.map((w) => <WindowRow key={w.id} w={w} state={p.state} pace={paceLineOf(w.id)} now={now} />)}
      {others.filter((w) => !rows.some((r) => r.id === w.id)).map((w) => (
        <p key={w.id} className="mt-1.5 text-xs text-slate-600">{w.label}: {usedWhole(w.used)}% used at the last reading.</p>
      ))}
      {p.state === "unmeasured" && <p className="mt-1.5 text-xs text-slate-600">T3 can’t read this provider’s usage; its agents are never paused for it.</p>}
      {p.state === "blind" && (
        <p data-blind="" className="mt-1.5 rounded-md border-l-[3px] border-orange-700 bg-orange-100 px-2 py-1 text-xs text-orange-900">
          Limits {chipNote(p, now)}: {blindReason(p, now)}. An unknown reading never pauses anything, so nothing pauses on {p.instanceId} until it reads again.
        </p>
      )}
      {p.state === "unknown" && <p className="mt-1.5 text-xs text-slate-600">{p.reason}. An unknown reading never pauses anything.</p>}
      {p.agents.length > 0 && (
        <p className="mt-1.5 text-xs text-slate-600">
          {agents.paused !== "none" && <>Paused: {agents.paused}. </>}
          Running on it: {agents.running}.
        </p>
      )}
      <RepliesLine p={p} now={now} />
    </section>
  );
}

/** The board's last pause on this provider: when it sent its texts and what came of them; amber when it didn't reach everyone, with each silent thread's link. */
function RepliesLine({ p, now }: { p: ProviderView; now: Date }) {
  const text = repliesLine(p, now);
  if (text === null) {
    return null;
  }
  const failed = p.replies?.outcome === "failed" || p.replies?.outcome === "partial";
  const silent = (p.replies?.noAnswer ?? []).filter((n) => n.link !== null);
  return (
    <p data-replies={p.replies?.outcome} className={`mt-1.5 rounded-md border-l-[3px] px-2 py-1 text-xs ${failed ? "border-amber-500 bg-amber-50 text-amber-900" : "border-sky-600 bg-sky-50 text-sky-900"}`}>
      {text}
      {silent.map((n) => (
        <span key={n.thread}>
          {" "}
          <a className="underline" href={t3codeUrl(n.link ?? "") ?? undefined}>
            Open {n.item}
          </a>
        </span>
      ))}
    </p>
  );
}

const code = "rounded bg-slate-100 px-1 font-mono text-[11px]";

function readAge(read: Date, now: Date): string {
  const s = Math.max(0, Math.round((now.getTime() - read.getTime()) / 1000));
  return s < 90 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
}

/** The board that measures a provider and sets its places, when it isn't this one (`actingText` then leaves the provider to its note). */
const watchingOf = (view: LimitsView, id: string): string | null => {
  const line = view.acting?.find((l) => l.state === "watching" && !l.key.startsWith("repo-") && l.label === id);
  return line === undefined ? null : (line.by ?? "another board").replace(/ acts$/, "");
};

/** The limits panel: every provider with its windows, roles and agents. A side panel on the desktop, full-screen on the phone. */
export function LimitsPanel({ view, now, onClose, project = null, ask = null, titles = () => null }: {
  view: LimitsView;
  now: Date;
  onClose: () => void;
  /** The one project the page serves, whose items need no project's name; null with several. */
  project?: string | null;
  /** A served project, for the board's action. */
  ask?: string | null;
  titles?: Titles;
}) {
  const pace = view.pace ?? null;
  return (
    <Dialog.Root open modal={false} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            // A click on a chip toggles the panel itself.
            if (e.target instanceof Element && e.target.closest("[data-limits-chip]") !== null) {
              e.preventDefault();
            }
          }}
          className={`fixed right-5 top-[52px] z-40 flex max-h-[calc(100vh-70px)] ${pace !== null && pace.providers.length > 0 ? "w-[min(700px,calc(100vw-40px))]" : "w-[520px]"} flex-col overflow-auto rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_10px_25px_rgba(0,0,0,0.18)] max-md:inset-0 max-md:max-h-none max-md:w-auto max-md:overflow-clip max-md:rounded-none max-md:border-0 max-md:p-0`}
        >
          {/* On the phone the panel fills the window, so it scrolls inside a box that clips: Chrome takes no such scroller for
              the page, and the address bar stays where it is (0217). From `md` up the panel itself scrolls, as before. */}
          <div className="max-md:flex max-md:h-full max-md:flex-col max-md:overflow-auto max-md:px-4 max-md:py-3.5 md:contents">
            <div className="flex items-center gap-2">
              <Dialog.Title className="text-[15px] font-semibold">Provider limits</Dialog.Title>
              {pace !== null && pace.error !== null && <span className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL.over}`}>no pace</span>}
              <span className="flex-1" />
              <Dialog.Close aria-label="Close the limits" title="Close (Esc)" className="flex size-7 items-center justify-center rounded-md border border-slate-200 bg-white hover:border-blue-600 max-md:size-11">✕</Dialog.Close>
            </div>
            <p className="mb-2 text-xs text-slate-500">
              From <code className={code}>braid limits</code> at each refresh (read {readAge(new Date(view.readAt), now)}). Holds at: session {thresholdText(view.limits.sessionLeft)}% left, weekly {thresholdText(view.limits.weeklyLeft)}% left, for this machine (<code className={code}>braid limits set</code>); buffer {view.limits.buffer} min (BRAID.md <code className={code}>limits</code>).
            </p>
            {pace !== null && pace.error !== null && (
              <p data-pace-error className="mb-2 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1 text-xs text-amber-900">
                braid can’t read <code className={code}>pace.json</code>: no speed, forecast or places. The file is left as it is; <code className={code}>braid pace</code> says why.
              </p>
            )}
            {pace !== null && pace.mode !== null && (
              <p className="mb-2 text-xs text-slate-600" data-pace-mode={pace.mode}>
                {pace.mode === "off" ? <>The pace is off (<code className={code}>braid pace shadow</code> turns it on).</> : MODE_WORDS[pace.mode]}
              </p>
            )}
            {pace?.settings != null && pace.mode !== null && <GoesBackSetting rule={pace.settings.goesBack} project={ask} />}
            {view.note !== null && <p className="mb-2 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1 text-xs text-amber-900">{view.note}</p>}
            {(actingText(view) ?? []).map((line) => (
              <p key={line} data-acting className="mb-2 text-xs text-slate-600">
                {line}
              </p>
            ))}
            {view.providers.map((p) => <ProviderBlock key={p.instanceId} p={p} pace={pace} watching={paceOf(pace, p.instanceId) === null ? null : watchingOf(view, p.instanceId)} page={project} ask={ask} titles={titles} now={now} />)}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
