// The six lanes' moves (0162/E, mockups in braids/0162-…/E-…/mockups): Queue, Unqueue, To backlog, Drop and Undo drop buttons; drag and
// drop between Not started and Queued and inside Queued; up/down on a phone; a toast saying what moved or why nothing did. Every move
// is a server action (src/board/lane-moves.ts) that runs the command of the same name, so a drop and the command make the same
// commit. Nothing moves on the page until the board is read again, so a refused or failed move leaves the card where it was.
import { waitsForSlot } from "../../src/board/pace-view.ts";
import { createContext, useContext, useState, useSyncExternalStore, type DragEvent, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import type { TaggedCard, TaggedQueueRow } from "./api.ts";
import { postAction } from "./api.ts";
import { canForceDrop } from "./dropForce.ts";
import { RefreshContext } from "./Close.tsx";
import { Alert, Shell } from "./Hold.tsx";
import { Hinted } from "./Hint.tsx";
import { BackIcon, BacklogIcon, DropIcon, QueueIcon, UndoIcon, UnqueueIcon } from "./Icons.tsx";
import { go } from "./App.tsx";
import { GroupContext, GroupHeading, groupKey, groupsOf, lineHoldOf, useFolded, type GroupScope, type LineHold } from "./Groups.tsx";

/* ---- the toast: what moved, or why nothing did ---- */

interface Toast {
  readonly id: number;
  readonly text: string;
  readonly err: boolean;
}
let toasts: readonly Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows `text` for a few seconds (longer for a refusal, which the user needs to read). */
export function toast(text: string, err = false): void {
  const id = ++seq;
  toasts = [...toasts, { id, text, err }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, err ? 9000 : 5000);
}

export function Toasts() {
  const list = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => toasts, () => toasts);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-[70] flex max-w-[min(440px,92vw)] flex-col gap-2">
      {list.map((t) => (
        <div key={t.id} className={`pointer-events-auto rounded-lg px-3 py-2 text-[13px] text-white shadow-lg ${t.err ? "bg-red-900" : "bg-slate-900"}`}>{t.text}</div>
      ))}
    </div>
  );
}

/** Runs a lane move on the server and says the result; true when it was made. A failure is shown and the card stays where it was. */
export async function move(verb: string, name: string, body: { readonly project: string } & Record<string, unknown>, refresh: () => void): Promise<boolean> {
  try {
    const r = await postAction<{ text?: string }>(name, body);
    toast(r.text === undefined || r.text === "" ? `${verb}: done` : r.text);
    refresh();
    return true;
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    // A move that got part of the way says so itself (0170/D): don't add that nothing moved.
    toast(why.includes("is recorded as Backlog") ? `${verb}: ${why}` : `${verb}: ${why}. The card is back where it was.`, true);
    return false;
  }
}

/* ---- buttons ---- */

const BTN = "cursor-pointer rounded-md border px-2 py-0.5 text-xs hover:border-blue-600 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:px-3 max-md:text-sm";
/** A card's action button: words from `md` up, its icon alone on a phone. */
const ACTION = "max-md:inline-flex max-md:min-w-11 max-md:items-center max-md:justify-center";

/** What a card's action button shows: `label` from `md` up, `icon` on a phone. */
export const Face = ({ label, icon }: { label: string; icon: ReactNode }) => (
  <>
    <span className="md:hidden">{icon}</span>
    <span className="max-md:hidden">{label}</span>
  </>
);
const PLAIN = `${BTN} border-slate-200 bg-white text-slate-700`;
const PRIMARY = `${BTN} border-slate-900 bg-slate-900 text-white`;
const DANGER = `${BTN} border-red-200 bg-white text-red-700 hover:border-red-600`;

export function MoveButton({ label, verb, name, body, primary = false, extra, icon, hint }: { label: string; verb: string; name: string; body: Record<string, unknown> & { project: string }; primary?: boolean; extra?: Record<string, unknown>; icon: ReactNode; hint: string }) {
  const refresh = useContext(RefreshContext);
  const [busy, setBusy] = useState(false);
  return (
    <Hinted tip={hint}>
      <button
        type="button"
        disabled={busy}
        aria-label={hint}
        className={`${primary ? PRIMARY : PLAIN} ${ACTION}`}
        onClick={(e) => {
          e.stopPropagation();
          setBusy(true);
          void move(verb, name, { ...body, ...extra }, refresh).finally(() => setBusy(false));
        }}
      >
        <Face label={label} icon={icon} />
      </button>
    </Hinted>
  );
}

/** Drop with a reason; a drop the command refuses without --force (work under way, or GitHub or T3 not read) says so and asks again. */
function DropButton({ project, id, title }: { project: string; id: string; title: string }) {
  const refresh = useContext(RefreshContext);
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const run = async () => {
    if (busy) {
      return;
    }
    if (why.trim() === "") {
      setError("Say why: the reason shows on the card in Done.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await postAction<{ text?: string }>("drop", { project, id, why, ...(force ? { force: true } : {}) });
      setOpen(false);
      setWhy("");
      setForce(false);
      toast(r.text ?? `${id} dropped`);
      refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setForce(canForceDrop(message));
      setError(message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); setForce(false); }}>
      <Hinted tip="Drop: stop this braid, with a reason">
        <Dialog.Trigger asChild>
          <button type="button" aria-label="Drop: stop this braid, with a reason" className={`${DANGER} ${ACTION}`} onClick={(e) => e.stopPropagation()}><Face label="Drop" icon={<DropIcon />} /></button>
        </Dialog.Trigger>
      </Hinted>
      <Shell title={`Drop ${id}?`} sub={`${title}. It moves to Done as dropped; Undo drop brings it back to Backlog.`}>
        <label className="block text-xs font-semibold" htmlFor={`drop-why-${id}`}>Why (required, one line, shown on the card)</label>
        <input id={`drop-why-${id}`} autoFocus value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void run(); }} className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-blue-600 focus:outline-none max-md:min-h-11" placeholder="e.g. replaced by 0305" />
        {error !== null && <Alert>{error}</Alert>}
        <div className="mt-4 flex justify-end gap-2">
          <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11">Cancel</Dialog.Close>
          <button type="button" disabled={busy} onClick={() => void run()} className="cursor-pointer rounded-md border border-red-700 bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
            {busy ? "Dropping…" : force ? "Drop anyway" : "Drop"}
          </button>
        </div>
      </Shell>
    </Dialog.Root>
  );
}

/**
 * The moves a Held card offers (0170/D): Queue and To backlog lift its own hold (its programme's stays). Neither for one
 * Hold all holds too; Queue only with a line to go into; To backlog not while a limit pause waits under the hold.
 */
export function heldMoves(braid: TaggedCard): { readonly queue: boolean; readonly backlog: boolean } {
  const p = braid.pause;
  if (braid.lane !== "Held" || p?.hold === undefined || p.record.heldAll !== undefined) {
    return { queue: false, backlog: false };
  }
  return { queue: braid.programme !== null && braid.status !== "Backlog", backlog: p.record.limit === undefined };
}

/** The buttons a card carries for its lane: Queue, To backlog and Drop on Planned and Held; Drop on Backlog; Unqueue on Queued; Drop elsewhere; Undo drop on a dropped card. */
export function MoveButtons({ braid }: { braid: TaggedCard }) {
  const p = braid.project;
  const id = braid.id;
  // A launch waiting for a slot moves by itself: only Hold applies.
  if (braid.lane === "Queued" && waitsForSlot(braid)) {
    return null;
  }
  if (braid.lane === "Done") {
    return braid.dropped === null ? null : <MoveButton label="Undo drop" verb="Undo drop" name="undrop" body={{ project: p, id }} icon={<UndoIcon />} hint="Undo drop: back to Backlog" />;
  }
  const planned = braid.lane === "To Do" && braid.section !== "Backlog";
  const held = heldMoves(braid);
  return (
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      {planned && <MoveButton label="Queue" verb="Queue" name="queue" body={{ project: p, id }} primary icon={<QueueIcon />} hint="Queue: put it in the line" />}
      {planned && <MoveButton label="To backlog" verb="To backlog" name="backlog" body={{ project: p, id }} icon={<BacklogIcon />} hint="To backlog: move it to Not started" />}
      {held.queue && <MoveButton label="Queue" verb="Queue" name="queue" body={{ project: p, id }} extra={{ release: true }} primary icon={<QueueIcon />} hint="Queue: release the hold and put it in the line" />}
      {held.backlog && <MoveButton label="To backlog" verb="To backlog" name="backlog" body={{ project: p, id }} extra={{ release: true }} icon={<BacklogIcon />} hint="To backlog: release the hold and move it to Not started" />}
      {braid.lane === "Queued" && <MoveButton label="Unqueue" verb="Unqueue" name="unqueue" body={{ project: p, id }} icon={<UnqueueIcon />} hint="Unqueue: take it out of the line" />}
      {braid.requeue === true && <MoveButton label="Back to the queue" verb="Back to the queue" name="requeue" body={{ project: p, id }} icon={<BackIcon />} hint="Back to the queue after this step" />}
      <DropButton project={p} id={id} title={braid.title} />
    </span>
  );
}

/* ---- drag and drop ---- */

/** A plan row with no braid card in the line (`P73`), as the Queued lane moves it (0171). */
export interface RowItem {
  readonly id: string;
  readonly project: string;
  readonly programme: string;
  readonly queue: { readonly programme: string; readonly place: number; readonly of: number; readonly outside?: true };
  readonly row: TaggedQueueRow;
}
/** A card of the Queued lane: a braid's, or a row's. */
export type LineCard = TaggedCard | RowItem;
export const rowItem = (row: TaggedQueueRow): RowItem => ({ id: row.row, project: row.project, programme: row.programme, queue: { programme: row.programme, place: row.place, of: row.of }, row });
export const isRowItem = (c: LineCard): c is RowItem => "row" in c;

interface Drag {
  readonly card: LineCard;
  /** Where it was picked up: Not started's Planned, a card of the line, a braid held on its own in the line's fold (0180/B), or Held. */
  readonly from: "planned" | "queued" | "fold" | "held";
}
const DragContext = createContext<{ readonly drag: Drag | null; readonly set: (d: Drag | null) => void }>({ drag: null, set: () => {} });

/** Holds what is being dragged for the lanes. */
export function DragScope({ children }: { children: ReactNode }) {
  const [drag, set] = useState<Drag | null>(null);
  return <DragContext value={{ drag, set }}>{children}</DragContext>;
}

/** A Held card picked up for Queued or Not started, where it can go; else the card as it is. */
export function HeldDrag({ card, children }: { card: TaggedCard; children: ReactNode }) {
  const held = heldMoves(card);
  return held.queue || held.backlog ? <Draggable card={card} from="held">{children}</Draggable> : <>{children}</>;
}

/** A card that can be picked up: a Planned card (into Queued), a Queued one (within its line, or back to Not started), a held one of a line's fold, and a Held one. */
function Draggable({ card, from, children }: { card: LineCard; from: Drag["from"]; children: ReactNode }) {
  const { set } = useContext(DragContext);
  return (
    <div
      draggable
      data-qid={from === "queued" ? card.id : undefined}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", card.id);
        set({ card, from });
      }}
      onDragEnd={() => set(null)}
      className="relative cursor-grab active:cursor-grabbing"
    >
      <span aria-hidden title="Drag to move" className="absolute top-3 -left-2.5 text-[13px] tracking-[-3px] text-slate-400 max-md:hidden">⋮⋮</span>
      {children}
    </div>
  );
}

/** The line a card stands in: its project and the programme of its place ("" for none). */
export const lineKey = (c: { readonly project: string; readonly queue: { readonly programme: string } | null }): string => groupKey(c.project, c.queue?.programme ?? null);
/** The line a dragged card goes to: its place's, else its programme's. */
const lineOfDrag = (d: Drag): string => (d.from === "queued" || d.from === "fold" ? lineKey(d.card) : groupKey(d.card.project, d.card.programme));

/** The whole line of a programme (held braids included), first in line first, the visible cards put in the new order and the others kept in their places. */
export function newOrder(all: readonly LineCard[], key: string, visibleNew: readonly string[]): string[] {
  const full = all.filter((c) => c.queue !== null && c.queue.outside !== true && lineKey(c) === key).sort((a, b) => (a.queue?.place ?? 0) - (b.queue?.place ?? 0)).map((c) => c.id);
  const vis = new Set(visibleNew);
  let k = 0;
  return full.map((id) => (vis.has(id) ? (visibleNew[k++] ?? id) : id));
}

/** The whole line with `id` one place up (-1) or down (1): a held braid's ▲▼ on a phone; null at either end. */
export function stepInLine(all: readonly LineCard[], key: string, id: string, by: -1 | 1): string[] | null {
  const full = newOrder(all, key, []);
  const i = full.indexOf(id);
  const j = i + by;
  if (i === -1 || j < 0 || j >= full.length) {
    return null;
  }
  [full[i], full[j]] = [full[j] as string, full[i] as string];
  return full;
}

/** The index a pointer at `y` falls at among the line's cards: before the first one whose middle is below it. */
function indexAt(zone: HTMLElement, y: number): number {
  const cards = [...zone.querySelectorAll<HTMLElement>("[data-qid]")];
  const i = cards.findIndex((c) => {
    const r = c.getBoundingClientRect();
    return y < r.top + r.height / 2;
  });
  return i === -1 ? cards.length : i;
}

/**
 * What a drop in a line of the Queued lane asks the server: `queue` at a place (from Not started or Held) or `order` (inside the
 * line, a held braid of its fold too); null when nothing would change, also for a card of another line (`line`, the zone's key):
 * a drop onto another programme's line changes nothing.
 */
export function dropInQueued(drag: Drag, visible: readonly LineCard[], all: readonly LineCard[], index: number, line?: string): { readonly verb: string; readonly name: string; readonly body: Record<string, unknown> } | null {
  const card = drag.card;
  if (line !== undefined && lineOfDrag(drag) !== line) {
    return null;
  }
  if (drag.from === "held") {
    const held = card as TaggedCard;
    if (!heldMoves(held).queue) {
      throw new Error(`${held.id} can't be queued from Held`);
    }
    // In front of the visible card at the pointer, or at the end; a braid that holds a place is counted out of the line first.
    const next = visible.slice(index).find((c) => c.queue?.programme === held.programme && c.project === held.project)?.queue;
    const place = held.queue === null || held.queue.outside === true ? null : held.queue.place;
    const at = next == null ? (place === null ? undefined : held.queue?.of) : place !== null && place < next.place ? next.place - 1 : next.place;
    return { verb: "Queue", name: "queue", body: { project: held.project, id: held.id, release: true, ...(at === undefined ? {} : { at }) } };
  }
  if (drag.from === "planned") {
    if (card.programme === null) {
      throw new Error(`${card.id} is in no programme: only a programme has a line`);
    }
    // The braid goes in front of the visible card at the pointer, in the same programme's line; no such card: at the end.
    const next = visible.slice(index).find((c) => c.queue?.programme === card.programme && c.project === card.project);
    return { verb: "Queue", name: "queue", body: { project: card.project, id: card.id, ...(next?.queue == null ? {} : { at: next.queue.place }) } };
  }
  const key = lineKey(card);
  const mine = visible.filter((c) => lineKey(c) === key && c.queue !== null && c.queue.outside !== true);
  const without = mine.filter((c) => c.id !== card.id);
  const before = visible.slice(0, index).filter((c) => lineKey(c) === key && c.id !== card.id && c.queue !== null && c.queue.outside !== true).length;
  const moved = [...without.slice(0, before), card, ...without.slice(before)].map((c) => c.id);
  if (moved.length === mine.length && moved.every((id, i) => id === mine[i]?.id)) {
    return null;
  }
  return { verb: "Order", name: "order", body: { project: card.project, order: newOrder(all, key, moved) } };
}

const DROP_RING = "outline-2 -outline-offset-2 outline-dashed outline-blue-600 bg-blue-100/70";
const UPDOWN = `${PLAIN} disabled:opacity-30 max-md:min-w-11`;

/** "1 held braid keeps a place", "3 held braids keep a place". */
const keepWords = (n: number): string => (n === 1 ? "1 held braid keeps a place" : `${n} held braids keep a place`);

/** Who holds a braid of the fold, and since when; or the limit it waits for. */
const heldBy = (b: TaggedCard): string => (b.pause?.hold !== undefined ? `held by ${b.pause.hold.who} · ${b.pause.hold.since === "not recorded" ? "since: " : ""}${b.pause.hold.since}` : b.heldByLimit !== null ? `paused for ${b.heldByLimit}` : "held");

/**
 * The braids of a line held on their own (0180, design point 7): one line, "N held braids keep a place · places 2, 4, 5", that opens
 * to their full titles and reasons. Each row can be dragged to a new place in the line (▲▼ on a phone); it stays held.
 */
export function HeldFold({ members, all, line, initiallyOpen = false }: { members: readonly TaggedCard[]; all: readonly LineCard[]; line: string; initiallyOpen?: boolean }) {
  const refresh = useContext(RefreshContext);
  const [open, setOpen] = useState(initiallyOpen);
  const places = members.map((m) => m.queue?.place ?? 0);
  const id = `fold-${line.replaceAll(/[^\w-]/g, "_")}`;
  const step = (m: TaggedCard, by: -1 | 1) => {
    const order = stepInLine(all, line, m.id, by);
    if (order !== null) {
      void move("Order", "order", { project: m.project, order }, refresh);
    }
  };
  const full = newOrder(all, line, []);
  return (
    <div data-fold={line} className="mb-2 rounded-lg border border-sky-200 bg-sky-50/70 px-2 py-1 text-[13px]">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center gap-1.5 text-left text-sky-900 max-md:min-h-11">
        <span aria-hidden className="text-[10px]">{open ? "▾" : "▸"}</span>
        <span><b>{keepWords(members.length)}</b> · place{places.length === 1 ? "" : "s"} {places.join(", ")}</span>
      </button>
      {open && (
        <ul id={id} aria-label={keepWords(members.length)} className="mt-1 list-none p-0">
          {members.map((m) => (
            <li key={`${m.project}/${m.id}`} className="mb-1.5">
              <Draggable card={m} from="fold">
                <div className="rounded-md border border-slate-200 bg-white p-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <PlaceBadge place={m.queue?.place ?? 0} of={m.queue?.of ?? 0} held />
                    <button type="button" data-opens-details onClick={() => go(m.id, "brief", m.project)} className="cursor-pointer font-semibold text-slate-700 hover:underline">{m.id}</button>
                    <span>{heldBy(m)}</span>
                  </div>
                  <div className="my-0.5 font-semibold">{m.title}</div>
                  {m.pause?.hold?.words != null && <div className="text-xs break-words text-slate-500">“{m.pause.hold.words}”</div>}
                  <div className="mt-1 flex justify-end gap-1.5 md:hidden">
                    <button type="button" aria-label={`Move ${m.id} up`} disabled={full.indexOf(m.id) <= 0} onClick={() => step(m, -1)} className={UPDOWN}>▲</button>
                    <button type="button" aria-label={`Move ${m.id} down`} disabled={full.indexOf(m.id) === full.length - 1} onClick={() => step(m, 1)} className={UPDOWN}>▼</button>
                  </div>
                </div>
              </Draggable>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One line's cards in the Queued lane: numbered in the order of the line, each draggable; it takes a card of its own line only. */
function LineZone({ line, cards, all, render }: { line: string; cards: readonly LineCard[]; all: readonly LineCard[]; render: (b: LineCard, extra: ReactNode) => ReactNode }) {
  const refresh = useContext(RefreshContext);
  const { drag, set } = useContext(DragContext);
  const [at, setAt] = useState<number | null>(null);
  const mine = drag !== null && lineOfDrag(drag) === line;
  const over = (e: DragEvent<HTMLDivElement>) => {
    if (drag === null || !mine) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setAt(indexAt(e.currentTarget, e.clientY));
  };
  const drop = (e: DragEvent<HTMLDivElement>) => {
    if (drag === null || !mine) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const index = at ?? cards.length;
    setAt(null);
    set(null);
    try {
      const ask = dropInQueued(drag, cards, all, index, line);
      if (ask !== null) {
        void move(ask.verb, ask.name, ask.body as { project: string }, refresh);
      }
    } catch (err) {
      toast(`Queue: ${err instanceof Error ? err.message : String(err)}. The card is back where it was.`, true);
    }
  };
  const up = (b: LineCard, by: -1 | 1) => {
    const inLine = cards.filter((c) => lineKey(c) === lineKey(b));
    const k = inLine.indexOf(b);
    const next = inLine[k + by];
    if (next === undefined) {
      return;
    }
    const moved = inLine.map((c) => c.id);
    [moved[k], moved[k + by]] = [moved[k + by] as string, moved[k] as string];
    void move("Order", "order", { project: b.project, order: newOrder(all, lineKey(b), moved) }, refresh);
  };
  return (
    <div data-line={line} onDragOver={over} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAt(null); }} onDrop={drop} className={`-m-1 mb-1 min-h-6 rounded-lg p-1 ${drag !== null && mine && at !== null ? DROP_RING : drag !== null && mine ? "outline-1 -outline-offset-2 outline-dashed outline-slate-400" : ""}`}>
      {cards.map((b, i) => (
        <div key={`${b.project}/${b.id}`}>
          {drag !== null && at === i && <div aria-hidden className="-mt-0.5 mb-1.5 h-1 rounded bg-blue-600" />}
          {b.queue === null || b.queue.outside === true ? (
            render(b, null)
          ) : (
            <Draggable card={b} from="queued">
              {render(
                b,
                <span className="contents md:hidden" onClick={(e) => e.stopPropagation()}>
                  <button type="button" aria-label={`Move ${b.id} up`} disabled={i === 0} onClick={() => up(b, -1)} className={UPDOWN}>▲</button>
                  <button type="button" aria-label={`Move ${b.id} down`} disabled={i === cards.length - 1} onClick={() => up(b, 1)} className={UPDOWN}>▼</button>
                </span>,
              )}
            </Draggable>
          )}
        </div>
      ))}
      {drag !== null && at !== null && at >= cards.length && cards.length > 0 && <div aria-hidden className="mb-1.5 h-1 rounded bg-blue-600" />}
    </div>
  );
}

/** A line of the Queued lane: its cards, the braids of it held on their own, the Working braids that join it, and what holds it. */
export interface Line {
  readonly key: string;
  readonly project: string;
  readonly programme: string | null;
  readonly cards: readonly LineCard[];
  readonly held: readonly TaggedCard[];
  readonly joining: readonly TaggedCard[];
  readonly hold: LineHold | null;
}

/** A Queued card's programme: its place's, else its own (a braid of no programme Hold all stopped waits under "no programme"). */
const programmeOfLine = (c: LineCard): string | null => c.queue?.programme ?? c.programme ?? null;

/**
 * The Queued lane's lines (0180, design points 7 and 8): one per project and programme, its cards in line order. The braids of a
 * line held on their own fold under it; a Working braid that stops for a hold names the place it joins. Every line that can start
 * stands above every held line.
 */
export function linesOf(cards: readonly LineCard[], braids: readonly TaggedCard[], holds: Pick<GroupScope, "programmes" | "all">): Line[] {
  const inLine = (b: TaggedCard): boolean => b.queue != null && b.queue.outside !== true;
  const held = braids.filter((b) => b.lane === "Held" && inLine(b));
  const joining = braids.filter((b) => b.lane === "In Progress" && b.heldWith !== undefined && inLine(b));
  const keyed: { readonly item: LineCard; readonly kind: "card" | "held" | "joining" }[] = [...cards.map((item) => ({ item, kind: "card" as const })), ...held.map((item) => ({ item, kind: "held" as const })), ...joining.map((item) => ({ item, kind: "joining" as const }))];
  const byPlace = <T extends LineCard>(list: readonly T[]): T[] => [...list].sort((a, b) => (a.queue?.place ?? Number.MAX_SAFE_INTEGER) - (b.queue?.place ?? Number.MAX_SAFE_INTEGER));
  const lines = groupsOf(keyed.map((k) => ({ ...k, project: k.item.project })), (k) => programmeOfLine(k.item)).map((g): Line => ({
    key: g.key,
    project: g.project,
    programme: g.programme,
    cards: byPlace(g.items.filter((k) => k.kind === "card").map((k) => k.item)),
    held: byPlace(g.items.filter((k) => k.kind === "held").map((k) => k.item as TaggedCard)),
    joining: byPlace(g.items.filter((k) => k.kind === "joining").map((k) => k.item as TaggedCard)),
    hold: lineHoldOf(holds, g.project, g.programme),
  }));
  return [...lines.filter((l) => l.hold === null), ...lines.filter((l) => l.hold !== null)];
}

/** "0229 joins at place 1 when its step ends" for the Working braids a hold sends back to the line. */
const joinsWords = (joining: readonly TaggedCard[]): string | null => {
  if (joining.length === 0) {
    return null;
  }
  const first = joining[0]?.queue?.place ?? 1;
  return joining.length === 1 ? `${joining[0]?.id} joins at place ${first} when its step ends` : `${joining.map((b) => b.id).join(", ")} join at places ${joining.map((b) => b.queue?.place ?? "").join(", ")} when their steps end`;
};

/**
 * The Queued lane's body (0162, 0180/B): one heading per line, numbered from the real places; the braids held on their own folded
 * under it; nothing of another lane as a stub. A Planned braid whose programme has no line here can be dropped anywhere in the lane.
 */
export function QueuedLane({ cards, all, braids, render }: { cards: readonly LineCard[]; all: readonly LineCard[]; braids: readonly TaggedCard[]; render: (b: LineCard, extra: ReactNode) => ReactNode }) {
  const refresh = useContext(RefreshContext);
  const scope = useContext(GroupContext);
  const { drag, set } = useContext(DragContext);
  const [isFolded, toggle] = useFolded("Queued");
  const [over, setOver] = useState(false);
  // Launches waiting for a slot (0135, the pace queue) stand apart, above the lines of braids waiting for the PM.
  const slotWaits = cards.filter((c): c is TaggedCard => !isRowItem(c) && waitsForSlot(c)).sort((a, b) => (a.slotWait?.place ?? 0) - (b.slotWait?.place ?? 0));
  const inLines = slotWaits.length === 0 ? cards : cards.filter((c) => !slotWaits.includes(c as TaggedCard));
  const lines = linesOf(inLines, braids, scope);
  // A Planned braid of a programme with no line in this lane starts one: dropped anywhere outside the lines, at the end.
  const fresh = drag?.from === "planned" && !lines.some((l) => l.key === lineOfDrag(drag));
  return (
    <div
      onDragOver={(e) => { if (fresh) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const d = drag;
        set(null);
        if (d !== null && fresh) {
          try {
            const ask = dropInQueued(d, [], all, 0);
            if (ask !== null) {
              void move(ask.verb, ask.name, ask.body as { project: string }, refresh);
            }
          } catch (err) {
            toast(`Queue: ${err instanceof Error ? err.message : String(err)}. The card is back where it was.`, true);
          }
        }
      }}
      className={`-m-1 min-h-24 rounded-lg p-1 ${over ? DROP_RING : fresh ? "outline-1 -outline-offset-2 outline-dashed outline-slate-400" : ""}`}
    >
      {slotWaits.length > 0 && (
        <section aria-label="Waiting for a slot" data-slot-section>
          <h4 className="mx-1 mb-1.5 text-xs font-semibold text-slate-700">Waiting for a slot ({slotWaits.length})</h4>
          {slotWaits.map((b) => <div key={`${b.project}/${b.id}`}>{render(b, null)}</div>)}
        </section>
      )}
      {lines.length === 0 && slotWaits.length === 0 && <div className="rounded-lg border border-dashed border-slate-300 p-3 text-[13px] text-slate-500">The line is empty. Drag a Planned braid here, or press Queue on it.</div>}
      {lines.map((l) => {
        const folded = scope.heads !== "none" && isFolded(l.key);
        const next = l.cards[0];
        return (
          <section key={l.key} aria-label={`${scope.heads === "project" ? `${l.project} · ` : ""}${l.programme ?? "no programme"}`}>
            {slotWaits.length > 0 && scope.heads === "none" && <h4 className="mx-1 mb-1.5 mt-2 text-xs font-semibold text-slate-700">Waiting for the PM · {l.programme ?? "no programme"} ({l.cards.length})</h4>}
            <GroupHeading prefix={slotWaits.length > 0 ? "Waiting for the PM · " : ""} project={l.project} programme={l.programme} count={l.cards.length} hold={l.hold} note={joinsWords(l.joining)} folded={folded} onToggle={() => toggle(l.key)} foldedNote={next === undefined || l.hold !== null ? null : `next in line: ${next.id}`} />
            {!folded && l.held.length > 0 && <HeldFold members={l.held} all={all} line={l.key} />}
            {!folded && <LineZone line={l.key} cards={l.cards} all={all} render={render} />}
          </section>
        );
      })}
    </div>
  );
}

/** Planned above Backlog, as one group of Not started shows them; empty sections only where no heading says what the group is. */
function NotStartedBody({ cards, render, headed }: { cards: readonly TaggedCard[]; render: (b: TaggedCard) => ReactNode; headed: boolean }) {
  const planned = cards.filter((c) => c.section !== "Backlog");
  const backlog = cards.filter((c) => c.section === "Backlog");
  const heading = (text: string, n: number, hint: string) => (
    <h4 className="mx-1 mt-1 mb-1.5 flex items-baseline gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase"><span>{text}</span><span className="font-normal tracking-normal normal-case max-md:hidden">{hint}</span><span className="ml-auto">{n}</span></h4>
  );
  return (
    <>
      {(!headed || planned.length > 0) && heading("Planned", planned.length, "approved, not in the line")}
      {planned.map((b) => <Draggable key={`${b.project}/${b.id}`} card={b} from="planned">{render(b)}</Draggable>)}
      {!headed && planned.length === 0 && <div className="mb-2 rounded-lg border border-dashed border-slate-300 p-2 text-[12.5px] text-slate-500">Nothing planned.</div>}
      {(!headed || backlog.length > 0) && <div className={headed && planned.length === 0 ? "" : "mt-2 border-t border-slate-300/70 pt-1.5"}>{heading("Backlog", backlog.length, "ideas and outlines")}</div>}
      {backlog.map((b) => <div key={`${b.project}/${b.id}`}>{render(b)}</div>)}
      {!headed && backlog.length === 0 && <div className="rounded-lg border border-dashed border-slate-300 p-2 text-[12.5px] text-slate-500">Nothing in the backlog.</div>}
    </>
  );
}

/** The Not started lane's body: one group per project and programme, Planned on top (its cards can be dragged into Queued), Backlog below; a card dragged back from Queued is unqueued. */
export function NotStartedLane({ cards, render }: { cards: readonly TaggedCard[]; render: (b: TaggedCard) => ReactNode }) {
  const refresh = useContext(RefreshContext);
  const scope = useContext(GroupContext);
  const { drag, set } = useContext(DragContext);
  const [over, setOver] = useState(false);
  const [isFolded, toggle] = useFolded("To Do");
  const headed = scope.heads !== "none";
  return (
    <div
      onDragOver={(e) => {
        if (drag?.from === "queued" || (drag?.from === "held" && heldMoves(drag.card as TaggedCard).backlog)) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const d = drag;
        set(null);
        if (d?.from === "queued") {
          void move("Unqueue", "unqueue", { project: d.card.project, id: d.card.id }, refresh);
        } else if (d?.from === "held" && heldMoves(d.card as TaggedCard).backlog) {
          void move("To backlog", "backlog", { project: d.card.project, id: d.card.id, release: true }, refresh);
        }
      }}
      className={`-m-1 rounded-lg p-1 ${over ? DROP_RING : ""}`}
    >
      {!headed ? (
        <NotStartedBody cards={cards} render={render} headed={false} />
      ) : (
        groupsOf(cards, (c) => c.programme).map((g) => (
          <section key={g.key} aria-label={`${scope.heads === "project" ? `${g.project} · ` : ""}${g.programme ?? "no programme"}`} className="mb-2">
            <GroupHeading project={g.project} programme={g.programme} count={g.items.length} folded={isFolded(g.key)} onToggle={() => toggle(g.key)} />
            {!isFolded(g.key) && <NotStartedBody cards={g.items} render={render} headed />}
          </section>
        ))
      )}
      {headed && cards.length === 0 && <div className="rounded-lg border border-dashed border-slate-300 p-2 text-[12.5px] text-slate-500">Nothing planned, nothing in the backlog.</div>}
    </div>
  );
}

/** The place of a Queued card in its programme's line: a round number, the next one in blue; "–" for a braid waiting outside it (0171). */
export function PlaceBadge({ place, of, outside = false, held = false }: { place: number; of: number; outside?: boolean; held?: boolean }) {
  if (held) {
    return <span title={`Place ${place} of ${of}, kept while it is held`} className="inline-flex size-5 flex-none items-center justify-center rounded-full border border-slate-500 bg-white text-[11px] font-bold text-slate-700">{place}</span>;
  }
  if (outside) {
    return <span title="Not in the line: it was waiting for the PM's go before the line held started braids" className="inline-flex size-5 flex-none items-center justify-center rounded-full border border-dashed border-slate-400 bg-white text-[11px] font-bold text-slate-500">–</span>;
  }
  return (
    <span title={place === 1 ? `Next in line (1 of ${of})` : `Place ${place} of ${of}`} className={`inline-flex size-5 flex-none items-center justify-center rounded-full text-[11px] font-bold text-white ${place === 1 ? "bg-blue-600" : "bg-slate-900"}`}>{place}</span>
  );
}
