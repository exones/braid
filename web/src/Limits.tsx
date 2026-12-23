// The provider limits on the page (docs/board.md, "Provider limits"): the header chips, the phone strip and the limits panel.
import type { ReactNode } from "react";
import { Dialog } from "radix-ui";
import { percent, thresholdText } from "../../src/braids/percent.ts";
import { clock } from "../../src/board/pause.ts";
import { actingText, agentsText, badgeText, blindReason, chipNote, chipText, chipTitle, meterOf, resetText, STATE_TONE, repliesLine } from "../../src/board/limits-view.ts";
import { t3codeUrl } from "../../src/board/marks.ts";
import { BAND_WORDS, chipPace, chipSlots, modeWords, toneOfBand, type PaceBoard, type PaceProviderView, type PaceTone } from "../../src/board/pace-view.ts";
import { ChipWindow, PACE_CHIP, PACE_PILL, PaceSection, PaceWindowRow } from "./Pace.tsx";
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

/** A provider's chip: its name, what is left of Session and Weekly on one line and what its state adds. It opens the limits panel. */
/** The pace of a provider on the page, when the board has one and its mode shows it. */
const paceOf = (pace: PaceBoard | null, id: string): PaceProviderView | null => (pace === null || pace.mode === null || pace.mode === "off" ? null : (pace.providers.find((v) => v.instanceId === id) ?? null));

/** The windows a chip draws: of each kind, the one with the least left. */
const chipWindows = (v: PaceProviderView): PaceProviderView["windows"] =>
  (["session", "weekly", "monthly"] as const).flatMap((kind) => {
    const of = v.windows.filter((w) => w.kind === kind);
    return of.length === 0 ? [] : [of.reduce((a, w) => (w.left < a.left ? w : a))];
  });

function Chip({ p, pace, now, onOpen }: { p: ProviderView; pace: PaceBoard | null; now: Date; onOpen: () => void }) {
  const paused = p.state === "paused";
  const v = paceOf(pace, p.instanceId);
  const paced = p.state === "blind" ? null : chipPace(v, pace?.mode ?? null, { state: p.state, note: chipNote(p, now) }, now);
  const unmeasuredPace = pace !== null && pace.mode !== null && pace.mode !== "off" && p.state === "unmeasured";
  const tone = STATE_TONE[p.state];
  const note = unmeasuredPace ? "not measured · no pace, never waits" : chipNote(p, now);
  if (v !== null && paced !== null) {
    const barTone: PaceTone | undefined = paced.tone === "pause" ? "pause" : undefined;
    const windows = chipWindows(v);
    const slots = chipSlots(v, paused, now);
    const pill = paced.note ?? "";
    return (
      <button
        type="button"
        onClick={onOpen}
        title={chipTitle(p, now)}
        aria-label={`${p.instanceId}: ${[...windows.map((w) => `${w.label} ${Math.round(w.left)}% left`), slots ?? "", pill].filter((s) => s !== "").join(", ")}. Open the limits`}
        data-limits-chip={p.state}
        data-pace-tone={paced.tone}
        className={`inline-flex flex-none items-center gap-2 whitespace-nowrap rounded-lg border px-2 py-0.5 text-xs max-md:min-h-11 max-md:px-3 ${PACE_CHIP[paced.tone]}`}
      >
        <b>{p.instanceId}</b>
        {windows.map((w) => <ChipWindow key={w.id} w={w} tone={barTone} dim={paced.tone === "frozen"} />)}
        {slots !== null && <span>{slots}</span>}
        <span className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL[paced.tone]}`}>{pill}</span>
      </button>
    );
  }
  if (unmeasuredPace) {
    return (
      <button type="button" onClick={onOpen} title={chipTitle(p, now)} aria-label={`${p.instanceId}: ${note}. Open the limits`} data-limits-chip={p.state} className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-0.5 text-xs max-md:min-h-11 max-md:px-3 ${TONE_CHIP[tone]}`}>
        <b>{p.instanceId}</b>
        <span className="rounded-full bg-slate-100 px-2 text-[11px] font-semibold text-slate-600">{note}</span>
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

function WindowRow({ w, state, now }: { w: WindowReading; state: ProviderView["state"]; now: Date }) {
  return (
    <div className="mt-1.5">
      <div className="grid grid-cols-[92px_1fr_40px] items-center gap-2 text-xs max-md:grid-cols-[84px_1fr_36px]">
        <span>{w.label}</span>
        <Track w={w} state={state} height="h-[7px]" />
        <b className="text-right tabular-nums">{percent(w.leftPercent)}%</b>
      </div>
      <div className="text-[11px] text-slate-500">
        {percent(w.leftPercent)}% left · holds at {thresholdText(w.thresholdLeft)}% left · {resetText(w.resetsAt, w.reset, now)}
      </div>
    </div>
  );
}

function ProviderBlock({ p, pace, watching, titles, now }: { p: ProviderView; pace: PaceBoard | null; watching: string | null; titles: (braid: string) => string | null; now: Date }) {
  const tone = STATE_TONE[p.state];
  const agents = agentsText(p);
  const paused = p.state === "paused";
  const v = paceOf(pace, p.instanceId);
  const barTone: PaceTone | undefined = paused ? "pause" : undefined;
  const lastRead = v !== null && v.frozen && v.pace.checkedAt !== null ? `last read ${clock(v.pace.checkedAt, now)}` : null;
  // The windows the pace can't draw (no reset or length) keep today's row; with a stale cache the pace may still have them.
  const plain = p.windows.filter((w) => v === null || !v.windows.some((x) => x.id === w.id));
  return (
    <section className="border-t border-slate-100 py-2.5 first:border-t-0" data-provider={p.instanceId}>
      <div className="flex flex-wrap items-center gap-2">
        <b>{p.instanceId}</b>
        {!(p.state === "ok" && v !== null && v.pace.band !== null) && <span className={`rounded-full px-2 text-[11px] font-semibold ${TONE_BADGE[tone]}`}>{badgeText(p, now)}</span>}
        {v !== null && !paused && v.pace.band !== null && <span className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL[toneOfBand(v.pace.band)]}`}>{BAND_WORDS[toneOfBand(v.pace.band)]}</span>}
        {v !== null && v.frozen && <span className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL.over}`}>frozen</span>}
        {v !== null && pace?.mode === "shadow" && <span data-shadow-pill className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL.plain}`}>shadow</span>}
        <span className="flex-1" />
        <span className="text-xs text-slate-500">
          {p.roles.length === 0 ? "used by a running agent" : p.roles.join(", ")}
          {v !== null && v.ageMinutes !== null && ` · reading ${Math.round(v.ageMinutes)} min old`}
        </span>
      </div>
      {v !== null && v.frozen && (
        <p className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1 text-xs text-amber-900">
          Frozen: the last reading is {Math.round(v.ageMinutes ?? 0)} min old. The slots stay at {v.slots ?? "?"} until T3 reads again.
        </p>
      )}
      {v?.windows.map((w) => <PaceWindowRow key={w.id} w={w} sets={w.id === v.pace.window} tone={barTone} dim={v.frozen} lastRead={lastRead} now={now} />)}
      {plain.map((w) => <WindowRow key={w.id} w={w} state={p.state} now={now} />)}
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
      {v !== null && pace !== null && <PaceSection p={v} board={pace} paused={paused} watching={watching} titles={titles} now={now} />}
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

/** The board that moves a paced provider's slots, when it isn't this one (`actingText` then leaves the provider to its note). */
const watchingOf = (view: LimitsView, id: string): string | null => {
  const line = view.acting?.find((l) => l.state === "watching" && !l.key.startsWith("repo-") && l.label === id);
  return line === undefined ? null : (line.by ?? "another board").replace(/ acts$/, "");
};

/** The limits panel: every provider with its windows, roles and agents. A side panel on the desktop, full-screen on the phone. */
export function LimitsPanel({ view, now, onClose, titles = () => null }: { view: LimitsView; now: Date; onClose: () => void; titles?: (braid: string) => string | null }) {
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
          className={`fixed right-5 top-[52px] z-40 flex max-h-[calc(100vh-70px)] ${pace !== null && pace.providers.length > 0 ? "w-[min(940px,calc(100vw-40px))]" : "w-[520px]"} flex-col overflow-auto rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_10px_25px_rgba(0,0,0,0.18)] max-md:inset-0 max-md:max-h-none max-md:w-auto max-md:rounded-none max-md:border-0`}
        >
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
              braid can’t read <code className={code}>pace.json</code>: no pace, every launch goes ahead. The file is left as it is; <code className={code}>braid pace</code> says why.
            </p>
          )}
          {pace !== null && pace.mode !== null && (
            <p className="mb-2 text-xs text-slate-600" data-pace-mode={pace.mode}>
              <span className={`rounded-full px-2 text-[11px] font-semibold ${PACE_PILL[pace.mode === "on" ? "slot" : "plain"]}`}>pace: {pace.mode}</span>{" "}
              {pace.mode === "shadow" ? <>braid shows what it would do. No launch waits. <code className={code}>braid pace on</code> makes it real.</> : modeWords(pace.mode)}
            </p>
          )}
          {view.note !== null && <p className="mb-2 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1 text-xs text-amber-900">{view.note}</p>}
          {(actingText(view) ?? []).map((line) => (
            <p key={line} data-acting className="mb-2 text-xs text-slate-600">
              {line}
            </p>
          ))}
          {view.providers.map((p) => <ProviderBlock key={p.instanceId} p={p} pace={pace} watching={paceOf(pace, p.instanceId) === null ? null : watchingOf(view, p.instanceId)} titles={titles} now={now} />)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
