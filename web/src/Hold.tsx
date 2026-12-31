import { needsSomeone } from "../../src/board/question-list.ts";
// Hold and Go on a braid's card and a programme's card (0086/E, frames 4 and 5 of 0086/A's mockups): an icon-only Hold (⏸) with a
// small form (a reason is required, what it waits for is optional), the Holding box while the threads answer, and Go (▶) with one
// confirmation. The server records and sends (src/board/holding.ts); the page reads the board again after each.
import { Face, isRowItem, type RowItem } from "./Lanes.tsx";
import { createContext } from "react";
import type { TaggedCard, TaggedProgramme } from "./api.ts";
import { useContext, useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { Hinted } from "./Hint.tsx";
import type { Holding, HoldingThread } from "../../src/board/pause.ts";
import { useMark } from "./CardMark.tsx";
import { act } from "./sends.ts";
import { clock } from "../../src/board/time.ts";

const BUTTON = "flex size-6 items-center justify-center gap-1.5 rounded-md border max-md:size-auto max-md:min-h-11 max-md:min-w-11 max-md:px-4 max-md:text-sm max-md:font-semibold";
const SKY = "cursor-pointer border-sky-600 bg-sky-600 text-white hover:bg-sky-700";
const PLAIN = "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-600";
/** A button with words: the dialog's choices. */
const WIDE = "flex flex-none items-center gap-1.5 rounded-md border px-3 py-1 text-[13px] font-semibold disabled:cursor-wait disabled:opacity-60 max-md:min-h-11";

export const PauseIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6" y="4.5" width="4" height="15" rx="1" />
    <rect x="14" y="4.5" width="4" height="15" rx="1" />
  </svg>
);
export const PlayIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 4.5v15l13-7.5z" />
  </svg>
);

/** The small icon button, its words in the hint (a tooltip, or a long press on touch); `label` shows beside the icon on a phone (the header's Hold all). */
export function IconButton({ tip, tone, children, label }: { tip: string; tone: string; children: ReactNode; label?: string }) {
  return (
    <Hinted tip={tip}>
      <Dialog.Trigger asChild>
        <button type="button" aria-label={tip} onClick={(e) => e.stopPropagation()} className={`${BUTTON} ${tone} ${label === undefined ? "max-md:[&>svg]:size-5" : ""}`}>
          {children}
          {label !== undefined && <span className="md:hidden">{label}</span>}
        </button>
      </Dialog.Trigger>
    </Hinted>
  );
}

export function Shell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
      <Dialog.Content onClick={(e) => e.stopPropagation()} className="fixed left-1/2 top-1/2 z-50 w-[460px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xl">
        <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
        <Dialog.Description className="mb-3 text-slate-500">{sub}</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export const Alert = ({ children }: { children: ReactNode }) => <p role="alert" className="mt-3 rounded-md border-l-[3px] border-red-600 bg-red-50 px-2.5 py-1.5 text-[13px] text-red-900">{children}</p>;

/**
 * Hold (⏸): the form, then `hold` with `{ project, ...body, words, waitsFor }`. `tip` is the tooltip ("Hold: stop this braid's
 * threads"), `title` and `sub` the form's head.
 */
export function HoldButton({ project, tip, title, sub, body }: { project: string; tip: string; title: string; sub: string; body: object }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [waits, setWaits] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hold = async () => {
    if (busy) {
      return;
    }
    if (words.trim() === "") {
      setError("Give a reason: the threads are told it.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await postHold({ project, ...body, words, ...(waits.trim() === "" ? {} : { waitsFor: waits }) });
      setOpen(false);
      setWords("");
      setWaits("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <IconButton tip={tip} tone={PLAIN}><PauseIcon /></IconButton>
      <Shell title={title} sub={sub}>
        <label className="mt-1 block text-xs font-semibold" htmlFor="hold-words">Reason (required)</label>
        <input id="hold-words" autoFocus value={words} maxLength={500} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void hold(); }} className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-blue-600 focus:outline-none max-md:min-h-11" placeholder="e.g. Freeze for the T3 restart: nothing may write" />
        <label className="mt-2.5 block text-xs font-semibold" htmlFor="hold-waits">Waits for (optional)</label>
        <input id="hold-waits" value={waits} maxLength={500} onChange={(e) => setWaits(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void hold(); }} className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-blue-600 focus:outline-none max-md:min-h-11" placeholder="e.g. the T3 restart, the pricing call" />
        {error !== null && <Alert>{error}</Alert>}
        <div className="mt-4 flex justify-end gap-2">
          <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11">Cancel</Dialog.Close>
          <button type="button" disabled={busy} onClick={() => void hold()} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
            <PauseIcon /> {busy ? "Holding…" : "Hold"}
          </button>
        </div>
      </Shell>
    </Dialog.Root>
  );
}

// After a saved click nothing here asks for a whole new read: it would drop the quick one that shows the click (`deliver` asks for that),
// and can take a minute. The board reads again itself once the click is on the record.
/** Sends `hold` or `go` (0204/C): resolves once the board has saved it, or once it is kept while the board is away; a refusal is thrown, for the dialog. */
const post = (name: "hold" | "go") => ({ project, ...body }: { readonly project: string } & Record<string, unknown>): Promise<void> => act(project, name, body, () => undefined, true);
export const postHold = post("hold");
export const postGo = post("go");

/**
 * Go (▶): one confirmation, then `go` with `{ project, ...body }`. `alt`: a second Go the dialog offers (a braid held with its
 * programme: the programme's Go). It closes once the board has saved it; an agent T3
 * can't reach is named by an FYI.
 */
export function GoButton({ project, tip, title, sub, rows, body, alt, confirm = "Go" }: { project: string; tip: string; title: string; sub: string; rows: readonly (readonly [string, ReactNode])[]; body: object; alt?: { readonly label: string; readonly body: object }; confirm?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (b: object) => {
    setBusy(true);
    setError(null);
    try {
      await postGo({ project, ...b });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <IconButton tip={tip} tone={SKY}><PlayIcon /></IconButton>
      <Shell title={title} sub={sub}>
        <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate-500">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {error !== null && <Alert>{error}</Alert>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11">Cancel</Dialog.Close>
          {alt !== undefined && (
            <button type="button" disabled={busy} onClick={() => void go(alt.body)} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-white px-3 py-1 font-semibold text-sky-800 hover:bg-sky-50 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
              <PlayIcon /> {alt.label}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => void go(body)} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
            <PlayIcon /> {busy ? "Sending…" : confirm}
          </button>
        </div>
      </Shell>
    </Dialog.Root>
  );
}

export function ThreadLink({ t }: { t: HoldingThread }) {
  const name = t.kind === "pm" ? "PM" : `${t.item} ${t.kind}`;
  return t.link === null ? (
    <span className="mr-1 inline-block rounded border border-slate-200 bg-white px-1.5 text-[11.5px] text-slate-700">{name}</span>
  ) : (
    <a href={t.link} onClick={(e) => e.stopPropagation()} className="mr-1 inline-block rounded border border-slate-200 bg-white px-1.5 text-[11.5px] whitespace-nowrap text-blue-700 no-underline hover:underline max-md:min-h-11 max-md:pt-3">↗ {name}</a>
  );
}

/** Minutes since `iso`, as the card's small line says it. */
const ago = (iso: string): string => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return min < 1 ? "just now" : `${min} min ago`;
};

/**
 * The Holding box (frame 4c): how many of the told threads answered `Held:`, the ones still working with their links, and the ones
 * the board couldn't tell. Nothing once every thread answered and every send went (the held box says "3 of 3 answered").
 */
export function HoldingBox({ holding }: { holding: Holding }) {
  if (holding.fromPlan) {
    return null;
  }
  if (holding.sent === null) {
    return (
      <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-1.5 py-1 text-[12.5px] leading-snug text-amber-900">
        <b>Holding:</b> not sent yet
        <small className="mt-px block text-[11px] text-slate-500">no thread told yet: the acting board tells them at a refresh that reads T3</small>
      </div>
    );
  }
  const open = holding.still.length > 0 || holding.untold.length > 0;
  if (!open) {
    return null;
  }
  return (
    <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-1.5 py-1 text-[12.5px] leading-snug text-amber-900">
      <b>Holding:</b> {holding.answered} of {holding.total} thread{holding.total === 1 ? "" : "s"} answered Held
      {holding.still.length > 0 && (
        <div className="mt-0.5">
          Still working: {holding.still.map((t) => <ThreadLink key={t.thread} t={t} />)}
        </div>
      )}
      {holding.untold.length > 0 && (
        <div className="mt-0.5">
          Not told (send failed, tried again at each refresh): {holding.untold.map((t) => <ThreadLink key={t.thread} t={t} />)}
        </div>
      )}
      <small className="mt-px block text-[11px] text-slate-500">
        sent {ago(holding.sent)}{holding.counting ? " · a busy thread answers at its next turn" : ""}
      </small>
    </div>
  );
}

/* ---- a programme's hold as one switch (0180/B; mockups in braids/0180-…/A-…/mockups) ---- */

/** Since when a hold is on, as a programme's card and the dialogs say it: `since 13:05`, with the date on another day; a hold with no time says so. */
const sinceWords = (iso: string | null): string => (iso === null ? "since: not recorded" : `since ${clock(iso, new Date())}`);

/** Every braid and row the lanes show, for the dialogs that name a programme's line. */
export const LinesContext = createContext<{ readonly braids: readonly TaggedCard[]; readonly rows: readonly RowItem[] }>({ braids: [], rows: [] });

/** Whether a braid has begun: a Planned braid with nothing done hasn't. */
const started = (b: TaggedCard): boolean => !(b.status === "Planned" && b.done === 0);

/** What a programme's line looks like to its release: the braids still running, those held on their own, and the line in order. */
export function lineOfProgramme(braids: readonly TaggedCard[], rows: readonly RowItem[], project: string, slug: string) {
  const mine = braids.filter((b) => b.project === project && (b.programme === slug || b.queue?.programme === slug) && b.lane !== "Done");
  const running = mine.filter((b) => b.lane === "In Progress");
  const own = mine.filter((b) => b.lane === "Held" && b.pause?.hold !== undefined);
  const inLine = (c: TaggedCard | RowItem): boolean => c.project === project && c.queue?.programme === slug && c.queue.outside !== true;
  const line = [...mine.filter((b) => inLine(b) && !running.includes(b) && !own.includes(b)), ...rows.filter(inLine)].sort((a, b) => (a.queue?.place ?? 0) - (b.queue?.place ?? 0));
  return { running, own, line };
}

const BOX = "mt-1.5 rounded-md border-l-[3px] px-1.5 py-1 text-[12.5px] leading-snug";

/**
 * The marks of a card under a switch (0180, design point 3): Working "stopping for the hold" (it finishes its step, then waits first
 * in its programme's line), a card that waits for the user "you can answer now, the work goes on after the release", and "running despite the hold" on a
 * braid let run alone.
 */
export function SwitchMarks({ braid }: { braid: TaggedCard }) {
  const w = braid.heldWith;
  const d = braid.despite;
  const asked = needsSomeone(braid) && braid.need?.verb === "asked";
  // Recorded, and its agents not all told yet: nothing here reads as if it stood still (0204/C).
  const going = useMark(braid.project, w?.by === "programme" ? `pm/${w.programme ?? ""}` : "all");
  if (w !== undefined && going?.kind === "holding") {
    return braid.lane !== "In Progress" && !asked ? null : (
      <div role="note" className={`${BOX} border-sky-600 bg-sky-50 text-sky-900`}>
        <b className="inline-flex items-center gap-1"><PauseIcon /> Holding for {w.by === "all" ? "Hold all" : w.programme}: </b>{going.text}
      </div>
    );
  }
  return (
    <>
      {w !== undefined && braid.lane === "In Progress" && !asked && (
        <div role="note" className={`${BOX} border-sky-600 bg-sky-50 text-sky-900`}>
          <b className="inline-flex items-center gap-1"><PauseIcon /> Stopping for {w.by === "all" ? "Hold all" : "the hold"}</b>
          <small className="block text-[11.5px]">finishes its current step, then waits {w.programme === null ? "in Queued" : `first in the line of ${w.programme}`}</small>
          {w.holding !== undefined && w.holding.total > 0 && <small className="block text-[11.5px]">{w.holding.answered} of {w.holding.total} thread{w.holding.total === 1 ? "" : "s"} answered</small>}
        </div>
      )}
      {w !== undefined && asked && (
        <div role="note" className={`${BOX} border-sky-600 bg-sky-50 text-sky-900`}>
          <span className="inline-flex items-center gap-1"><PauseIcon /> {w.programme === null ? "Hold all is on" : w.all ? `Hold all is on and ${w.programme} is held` : `${w.programme} is held`}: you can answer now, the work goes on after {w.programme === null ? "Go all" : "the release"}</span>
        </div>
      )}
      {d !== undefined && braid.lane !== "Done" && (
        <div role="note" className={`${BOX} border-green-600 bg-green-50 text-green-900`}>
          <b className="inline-flex items-center gap-1"><PlayIcon /> {braid.lane === "In Progress" ? "Running" : "May run"} despite the hold</b>
          <small className="block text-[11.5px]">you chose “Only {braid.id}” at {clock(d.since, new Date())} · the next {d.programme === null ? "Hold all" : `hold of ${d.programme}`} stops it too</small>
        </div>
      )}
    </>
  );
}

/** Whether a card asks "continue how?" (design point 5): a braid of a programme held by its own hold alone, in Queued or stopping in Working. Under Hold all, Start and Continue stay off until Go all. */
export const asksHow = (b: TaggedCard): boolean => b.heldWith !== undefined && b.heldWith.by === "programme" && !b.heldWith.all && b.heldWith.programme !== null && (b.lane === "Queued" || b.lane === "In Progress");

/** What the two choices of "continue how?" send: `go` with `{ braid, only }`, or the programme's release with `first`. */
export const continueBodies = (b: Pick<TaggedCard, "id">, slug: string) => ({ only: { braid: b.id, only: true }, first: { programme: slug, first: b.id } });

const CHOICE = "mt-2 rounded-lg border border-slate-200 p-2.5";

/**
 * The choices of "continue how?" (0180, design point 5; mockup 2): "Only <n>" (the programme stays held, the braid runs despite it),
 * "Release <programme>, <n> first" (the hold ends, the braid goes to the front, the rest follow in order), or Cancel, which sends
 * nothing. It names the next braids of the line. Free of hooks, so a test can press its buttons.
 */
export function ContinueChoices({ braid, slug, braids, rows, busy, send, cancel }: { braid: TaggedCard; slug: string; braids: readonly TaggedCard[]; rows: readonly RowItem[]; busy: boolean; send: (body: object) => void; cancel: ReactNode }) {
  const { running, own, line } = lineOfProgramme(braids, rows, braid.project, slug);
  // A running braid stays in Working: the PM takes it from no line.
  const runs = braid.lane === "In Progress";
  const order = [...(runs ? [] : [braid]), ...line.filter((c) => c.id !== braid.id)];
  const shown = order.slice(0, 4);
  const more = order.length - shown.length;
  const bodies = continueBodies(braid, slug);
  const going = (runs ? [braid, ...running.filter((b) => b.id !== braid.id)] : running).map((b) => b.id);
  return (
    <>
      <div className={CHOICE}>
        <button type="button" disabled={busy} onClick={() => send(bodies.only)} className={`${WIDE} cursor-pointer border-sky-600 bg-white text-sky-800 hover:bg-sky-50`}><PlayIcon /> Only {braid.id}</button>
        <p className="mt-1.5 text-[13px] text-slate-600">{slug} stays held. {braid.id} {runs ? "runs, marked “running" : "may run, marked “may run"} despite the hold”, until the next hold.</p>
      </div>
      <div className={CHOICE}>
        <button type="button" disabled={busy} onClick={() => send(bodies.first)} className={`${WIDE} cursor-pointer ${SKY}`}><PlayIcon /> Release {slug}, {braid.id} first</button>
        <p className="mt-1.5 text-[13px] text-slate-600">The hold ends.{going.length === 0 ? " The" : ` ${going.join(", ")}, still running, just go${going.length === 1 ? "es" : ""} on; the`} PM takes {order.length === 0 ? "nothing else: its line is empty." : "the others in this order:"}</p>
        {(shown.length > 0 || own.length > 0) && (
          <ol aria-label={`The line of ${slug} after the release`} className="mt-1.5 list-none rounded-md bg-slate-50 p-2 text-[13px]">
            {shown.map((c, i) => (
              <li key={c.id} className="mb-1 flex gap-2">
                <span className={`inline-flex size-5 flex-none items-center justify-center rounded-full text-[11px] font-bold text-white ${i === 0 ? "bg-blue-600" : "bg-slate-900"}`}>{i + 1}</span>
                <span>
                  <b>{c.id}</b> {isRowItem(c) ? c.row.title : c.title}
                  {c === braid ? <small className="text-slate-500"> · this one</small> : !isRowItem(c) && started(c) && c.total > 0 ? <small className="text-slate-500"> · started {c.done}/{c.total}</small> : null}
                </span>
              </li>
            ))}
            {(more > 0 || own.length > 0) && (
              <li className="text-xs text-slate-500">
                {more > 0 ? `and ${more} more in the same order` : ""}
                {more > 0 && own.length > 0 ? " · " : ""}
                {own.length > 0 ? `${own.map((b) => b.id).join(", ")} stay${own.length === 1 ? "s" : ""} held on ${own.length === 1 ? "its" : "their"} own` : ""}
              </li>
            )}
          </ol>
        )}
      </div>
      <div className="mt-4 flex justify-end">{cancel}</div>
    </>
  );
}

/** Continue… on a started braid of a held programme, Start… on one not started: it opens "continue how?". The server decides; a refusal is shown and nothing moves. */
export function ContinueButton({ braid }: { braid: TaggedCard }) {
  const { braids, rows } = useContext(LinesContext);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const w = braid.heldWith;
  if (w === undefined || w.programme === null) {
    return null;
  }
  const slug = w.programme;
  const verb = started(braid) ? "Continue" : "Start";
  const send = async (body: object) => {
    setBusy(true);
    setError(null);
    try {
      await postGo({ project: braid.project, ...body });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const where = `${braid.title} · ${started(braid) ? `started${braid.total === 0 ? "" : ` ${braid.done}/${braid.total}`}` : "not started yet"}${braid.queue === null ? "" : `, position ${braid.queue.place}`}`;
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <Hinted tip={`${verb}…: ${slug} is held; choose how`}>
        <Dialog.Trigger asChild>
          <button type="button" aria-label={`${verb}…: ${slug} is held; choose how`} onClick={(e) => e.stopPropagation()} className="cursor-pointer rounded-md border border-blue-600 bg-white px-2 py-0.5 text-xs text-blue-700 hover:bg-blue-50 max-md:inline-flex max-md:min-h-11 max-md:min-w-11 max-md:items-center max-md:justify-center max-md:px-3">
            <Face label={`${verb}…`} icon={<PlayIcon />} />
          </button>
        </Dialog.Trigger>
      </Hinted>
      <Shell title={`${verb} ${braid.id} how?`} sub={`${where}. ${slug} is held ${sinceWords(w.since)}${w.words === null ? "" : `: “${w.words}”`}.`}>
        <ContinueChoices braid={braid} slug={slug} braids={braids} rows={rows} busy={busy} send={(b) => void send(b)} cancel={<Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11">Cancel</Dialog.Close>} />
        {error !== null && <Alert>{error}</Alert>}
      </Shell>
    </Dialog.Root>
  );
}

/** What Start's question on a programme says (mockup 2C of 0180): who goes on and in what order, who stays held, who is told. */
export function releaseRows(braids: readonly TaggedCard[], rows: readonly RowItem[], p: Pick<TaggedProgramme, "project" | "slug">): [string, string][] {
  const { running, own, line } = lineOfProgramme(braids, rows, p.project, p.slug);
  const first = line[0];
  const lineWords = line.length === 0 ? "" : `its line of ${line.length} braid${line.length === 1 ? "" : "s"} in the same order, ${first?.id ?? ""} first`;
  const goesOn = running.length === 0 ? lineWords || "its braids, as they were" : `${running.map((b) => b.id).join(", ")}, still running, stay${running.length === 1 ? "s" : ""} in Working${lineWords === "" ? "" : `; then ${lineWords}`}`;
  // A braid with a hold of its own stays held, and its coordinator hears nothing.
  const coordinators = braids.filter((b) => b.project === p.project && b.programme === p.slug && b.heldWith !== undefined && b.pause?.hold === undefined && b.coordinator !== null).length;
  return [
    ["Goes on", goesOn],
    ["Stays held", own.length === 0 ? "nothing else" : own.map((b) => `${b.id}, on its own${b.pause?.hold?.words == null ? "" : `: “${b.pause.hold.words}”`}`).join("; ")],
    ["Sends to", `the PM${coordinators === 0 ? "" : ` and ${coordinators} coordinator${coordinators === 1 ? "" : "s"}`}: a go text`],
  ];
}

/** Start on a held programme: what its question says and what it sends, the release of the programme's hold. */
export function startQuestion(p: TaggedProgramme & { held: NonNullable<TaggedProgramme["held"]> }, braids: readonly TaggedCard[], rows: readonly RowItem[]) {
  const h = p.held;
  return {
    project: p.project,
    tip: `Start: end the hold of ${p.slug}`,
    title: `Start ${p.slug}?`,
    sub: `Held ${sinceWords(h.since)}${h.words === null ? "" : `: “${h.words}”`}.`,
    rows: releaseRows(braids, rows, p),
    body: { programme: p.slug },
    confirm: "Start",
  };
}

/** Start (▶), in the place of a held programme's Hold. It asks once, as Go does. */
export function StartProgramme({ p }: { p: TaggedProgramme }) {
  const { braids, rows } = useContext(LinesContext);
  return p.held === null ? null : <GoButton {...startQuestion({ ...p, held: p.held }, braids, rows)} />;
}

/**
 * A held programme's hold, on its card and in its details: since when, by whom, the words and what it waits for. Long words are
 * cut to two lines until clicked.
 */
export function HeldNote({ p }: { p: TaggedProgramme }) {
  const [full, setFull] = useState(false);
  const h = p.held;
  const going = useMark(p.project, `pm/${p.slug}`)?.kind === "holding";
  if (h === null || going) {
    return null; // not "On hold" before its agents were told: its mark says how far it is
  }
  const cut = full ? "block whitespace-pre-line break-words" : "line-clamp-2 break-words";
  return (
    <div data-programme-held className={`${BOX} border-sky-600 bg-sky-50 text-sky-900`}>
      <b className="inline-flex items-center gap-1"><PauseIcon /> On hold</b>
      {h.since === null ? " (start time not recorded)" : ` ${sinceWords(h.since)} by ${h.who}`}
      {(h.words !== null || h.waitsFor !== null) && (
        <button type="button" aria-expanded={full} onClick={(e) => { e.stopPropagation(); setFull(!full); }} className="block w-full cursor-pointer text-left max-md:py-2">
          {h.words !== null && <span className={cut}>“{h.words}”</span>}
          {h.waitsFor !== null && <span className={cut}>waits for {h.waitsFor}</span>}
        </button>
      )}
    </div>
  );
}
