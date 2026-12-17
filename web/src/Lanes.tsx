// The six lanes' moves (0162/E, mockups in braids/0162-…/E-…/mockups): Queue, Unqueue, To backlog, Drop and Undo drop buttons; drag and
// drop between Not started and Queued and inside Queued; up/down on a phone; a toast saying what moved or why nothing did. Every move
// is a server action (src/board/lane-moves.ts) that runs the command of the same name, so a drop and the command make the same
// commit. Nothing moves on the page until the board is read again, so a refused or failed move leaves the card where it was.
import { createContext, useContext, useState, useSyncExternalStore, type DragEvent, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import type { TaggedCard, TaggedQueueRow } from "./api.ts";
import { postAction } from "./api.ts";
import { RefreshContext } from "./Close.tsx";
import { Alert, Shell } from "./Hold.tsx";
import { Hinted } from "./Hint.tsx";
import { BackIcon, BacklogIcon, DropIcon, QueueIcon, UndoIcon, UnqueueIcon } from "./Icons.tsx";
import { go } from "./App.tsx";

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
  const list = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => toasts);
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

/** Drop with a reason; a drop over a running agent or an open PR says so and asks again (the command refuses it without --force). */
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
      setForce(/has work under way/.test(message));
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
 * The moves a Held card offers (0170/D): Queue and To backlog lift its own hold. Neither for a hold only in a programme's plan or one
 * Hold all holds too; Queue only with a line to go into; To backlog not while a limit pause waits under the hold.
 */
export function heldMoves(braid: TaggedCard): { readonly queue: boolean; readonly backlog: boolean } {
  const p = braid.pause;
  if (braid.lane !== "Held" || p?.hold === undefined || p.hold.holding.fromPlan || p.planStays === true || p.record.heldAll !== undefined) {
    return { queue: false, backlog: false };
  }
  return { queue: braid.programme !== null && braid.status !== "Backlog", backlog: p.record.limit === undefined };
}

/** The buttons a card carries for its lane: Queue, To backlog and Drop on Planned and Held; Drop on Backlog; Unqueue on Queued; Drop elsewhere; Undo drop on a dropped card. */
export function MoveButtons({ braid }: { braid: TaggedCard }) {
  const p = braid.project;
  const id = braid.id;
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
  readonly queue: { readonly programme: string; readonly place: number; readonly of: number };
  readonly row: TaggedQueueRow;
}
/** A card of the Queued lane: a braid's, or a row's. */
export type LineCard = TaggedCard | RowItem;
export const rowItem = (row: TaggedQueueRow): RowItem => ({ id: row.row, project: row.project, programme: row.programme, queue: { programme: row.programme, place: row.place, of: row.of }, row });
export const isRowItem = (c: LineCard): c is RowItem => "row" in c;

interface Drag {
  readonly card: LineCard;
  readonly from: "planned" | "queued" | "held";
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

/** A card that can be picked up: a Planned card (into Queued), a Queued one (within Queued, or back to Not started) and a Held one. */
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

const lineKey = (c: { readonly project: string; readonly queue: { readonly programme: string } | null }): string => `${c.project}/${c.queue?.programme ?? ""}`;

/** The whole line of a programme (held braids included), first in line first, the visible cards put in the new order and the others kept in their places. */
export function newOrder(all: readonly LineCard[], key: string, visibleNew: readonly string[]): string[] {
  const full = all.filter((c) => c.queue !== null && lineKey(c) === key).sort((a, b) => (a.queue?.place ?? 0) - (b.queue?.place ?? 0)).map((c) => c.id);
  const vis = new Set(visibleNew);
  let k = 0;
  return full.map((id) => (vis.has(id) ? (visibleNew[k++] ?? id) : id));
}

/** The index a pointer at `y` falls at among the lane's queued cards: before the first one whose middle is below it. */
function indexAt(lane: HTMLElement, y: number): number {
  const cards = [...lane.querySelectorAll<HTMLElement>("[data-qid]")];
  const i = cards.findIndex((c) => {
    const r = c.getBoundingClientRect();
    return y < r.top + r.height / 2;
  });
  return i === -1 ? cards.length : i;
}

/** What a drop in the Queued lane asks the server: `queue` at a place (from Not started) or `order` (inside the line); null when nothing would change. */
export function dropInQueued(drag: Drag, visible: readonly LineCard[], all: readonly LineCard[], index: number): { readonly verb: string; readonly name: string; readonly body: Record<string, unknown> } | null {
  const card = drag.card;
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
  const mine = visible.filter((c) => lineKey(c) === key);
  const without = mine.filter((c) => c.id !== card.id);
  const before = visible.slice(0, index).filter((c) => lineKey(c) === key && c.id !== card.id).length;
  const moved = [...without.slice(0, before), card, ...without.slice(before)].map((c) => c.id);
  if (moved.every((id, i) => id === mine[i]?.id)) {
    return null;
  }
  return { verb: "Order", name: "order", body: { project: card.project, order: newOrder(all, key, moved) } };
}

/** The line members another lane shows (0170/D), in line order; one a row's card stands for in Queued gets no stub. */
export function lineStubs(braids: readonly TaggedCard[], rows: readonly RowItem[]): TaggedCard[] {
  const taken = new Set(rows.map((r) => `${lineKey(r)}/${r.queue.place}`));
  return braids
    .filter((b) => b.lane !== "Queued" && b.lane !== "Done" && b.queue != null && b.queue.outside !== true && !taken.has(`${lineKey(b)}/${b.queue.place}`))
    .sort((a, b) => (a.queue?.place ?? 0) - (b.queue?.place ?? 0));
}

/** The Queued lane in line order: each stub before the first card behind its place, the rest at the end. */
export function withStubs<C extends LineCard>(cards: readonly C[], stubs: readonly TaggedCard[]): ({ readonly card: C; readonly index: number } | { readonly stub: TaggedCard })[] {
  const left = [...stubs];
  const out: ({ card: C; index: number } | { stub: TaggedCard })[] = [];
  cards.forEach((card, index) => {
    while (left.length > 0 && (left[0]?.queue?.place ?? 0) < (card.queue?.place ?? Number.MAX_SAFE_INTEGER)) {
      out.push({ stub: left.shift() as TaggedCard });
    }
    out.push({ card, index });
  });
  return [...out, ...left.map((stub) => ({ stub }))];
}

/** A line member shown in another lane: one slim line at its place, not counted in the lane; a click opens its card. */
export function LineStub({ braid }: { braid: TaggedCard }) {
  const where = braid.lane === "In Progress" ? "in Working, joins here after this step" : `in ${braid.lane === "Held" ? "Held" : "Needs you"}, keeps this place`;
  return (
    <button type="button" data-line-stub data-opens-details onClick={() => go(braid.id, "brief", braid.project)} title={`${braid.id} ${braid.title} · ${where}`} className="mb-2 flex w-full cursor-pointer flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md border border-dashed border-slate-400 bg-transparent px-2 py-1 text-left text-[12px] text-slate-500 hover:border-blue-600 max-md:min-h-11">
      <PlaceBadge place={braid.queue?.place ?? 0} of={braid.queue?.of ?? 0} />
      <span className="flex-none">{braid.id}</span>
      <span className="min-w-20 flex-1 truncate font-semibold text-slate-700">{braid.title}</span>
      <span className="ml-auto text-[11px]">{where}</span>
    </button>
  );
}

const DROP_RING = "outline-2 -outline-offset-2 outline-dashed outline-blue-600 bg-blue-100/70";

/** The Queued lane's body: numbered cards in the order of the line, each draggable; the lane takes a card from Not started and reorders. */
export function QueuedLane({ cards, all, render, stubs = [] }: { cards: readonly LineCard[]; all: readonly LineCard[]; render: (b: LineCard, extra: ReactNode) => ReactNode; stubs?: readonly TaggedCard[] }) {
  const refresh = useContext(RefreshContext);
  const { drag, set } = useContext(DragContext);
  const [at, setAt] = useState<number | null>(null);
  const over = (e: DragEvent<HTMLDivElement>) => {
    if (drag === null) {
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setAt(indexAt(e.currentTarget, e.clientY));
  };
  const drop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const index = at ?? cards.length;
    setAt(null);
    set(null);
    if (drag === null) {
      return;
    }
    try {
      const ask = dropInQueued(drag, cards, all, index);
      if (ask !== null) {
        void move(ask.verb, ask.name, ask.body as { project: string }, refresh);
      }
    } catch (err) {
      toast(`Queue: ${err instanceof Error ? err.message : String(err)}. The card is back where it was.`, true);
    }
  };
  const up = (b: LineCard, by: -1 | 1) => {
    const mine = cards.filter((c) => lineKey(c) === lineKey(b));
    const k = mine.indexOf(b);
    const next = mine[k + by];
    if (next === undefined) {
      return;
    }
    const moved = mine.map((c) => c.id);
    [moved[k], moved[k + by]] = [moved[k + by] as string, moved[k] as string];
    void move("Order", "order", { project: b.project, order: newOrder(all, lineKey(b), moved) }, refresh);
  };
  return (
    <div onDragOver={over} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAt(null); }} onDrop={drop} className={`-m-1 min-h-24 rounded-lg p-1 ${drag !== null && at !== null ? DROP_RING : drag !== null ? "outline-1 -outline-offset-2 outline-dashed outline-slate-400" : ""}`}>
      {cards.length === 0 && stubs.length === 0 && <div className="rounded-lg border border-dashed border-slate-300 p-3 text-[13px] text-slate-500">The line is empty. Drag a Planned braid here, or press Queue on it.</div>}
      {withStubs(cards, stubs).map((item) => {
        if ("stub" in item) {
          return <LineStub key={`stub/${item.stub.project}/${item.stub.id}`} braid={item.stub} />;
        }
        const { card: b, index: i } = item;
        return (
        <div key={`${b.project}/${b.id}`}>
          {drag !== null && at === i && <div aria-hidden className="-mt-0.5 mb-1.5 h-1 rounded bg-blue-600" />}
          <Draggable card={b} from="queued">
            {render(
              b,
              <span className="contents md:hidden" onClick={(e) => e.stopPropagation()}>
                <button type="button" aria-label={`Move ${b.id} up`} disabled={i === 0} onClick={() => up(b, -1)} className={`${PLAIN} disabled:opacity-30`}>▲</button>
                <button type="button" aria-label={`Move ${b.id} down`} disabled={i === cards.length - 1} onClick={() => up(b, 1)} className={`${PLAIN} disabled:opacity-30`}>▼</button>
              </span>,
            )}
          </Draggable>
        </div>
        );
      })}
      {drag !== null && at !== null && at >= cards.length && cards.length > 0 && <div aria-hidden className="mb-1.5 h-1 rounded bg-blue-600" />}
    </div>
  );
}

/** The Not started lane's body: Planned on top (its cards can be dragged into Queued), Backlog below; a card dragged back from Queued is unqueued. */
export function NotStartedLane({ cards, render }: { cards: readonly TaggedCard[]; render: (b: TaggedCard) => ReactNode }) {
  const refresh = useContext(RefreshContext);
  const { drag, set } = useContext(DragContext);
  const [over, setOver] = useState(false);
  const planned = cards.filter((c) => c.section !== "Backlog");
  const backlog = cards.filter((c) => c.section === "Backlog");
  const heading = (text: string, n: number, hint: string) => (
    <h4 className="mx-1 mt-1 mb-1.5 flex items-baseline gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase"><span>{text}</span><span className="font-normal tracking-normal normal-case">{hint}</span><span className="ml-auto">{n}</span></h4>
  );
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
      {heading("Planned", planned.length, "approved, not in the line")}
      {planned.map((b) => <Draggable key={`${b.project}/${b.id}`} card={b} from="planned">{render(b)}</Draggable>)}
      {planned.length === 0 && <div className="mb-2 rounded-lg border border-dashed border-slate-300 p-2 text-[12.5px] text-slate-500">Nothing planned.</div>}
      <div className="mt-2 border-t border-slate-300/70 pt-1.5">{heading("Backlog", backlog.length, "ideas and outlines")}</div>
      {backlog.map((b) => <div key={`${b.project}/${b.id}`}>{render(b)}</div>)}
      {backlog.length === 0 && <div className="rounded-lg border border-dashed border-slate-300 p-2 text-[12.5px] text-slate-500">Nothing in the backlog.</div>}
    </div>
  );
}

/** The place of a Queued card in its programme's line: a round number, the next one in blue; "–" for a braid waiting outside it (0171). */
export function PlaceBadge({ place, of, outside = false }: { place: number; of: number; outside?: boolean }) {
  if (outside) {
    return <span title="Not in the line: it was waiting for the PM's go before the line held started braids" className="inline-flex size-5 flex-none items-center justify-center rounded-full border border-dashed border-slate-400 bg-white text-[11px] font-bold text-slate-500">–</span>;
  }
  return (
    <span title={place === 1 ? `Next in line (1 of ${of})` : `Place ${place} of ${of}`} className={`inline-flex size-5 flex-none items-center justify-center rounded-full text-[11px] font-bold text-white ${place === 1 ? "bg-blue-600" : "bg-slate-900"}`}>{place}</span>
  );
}
