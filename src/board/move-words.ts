// What a move, a Hold or a Release is called and how its card says how far it is (0204/C, docs/board.md "Moves on their way"). Pure: the
// board's list and the page use the same words.
import type { TaggedOutgoing } from "./combined.js";
import { stageOf, type Send } from "./sends.js";

/** The actions that go out as clicks besides answers and snoozes. */
export const MOVES = ["queue", "unqueue", "requeue", "order", "backlog", "undrop", "hold", "go"] as const;
export type MoveName = (typeof MOVES)[number];
const isMove = (name: string): name is MoveName => (MOVES as readonly string[]).includes(name);

export const VERB: Readonly<Record<MoveName, string>> = { queue: "Queue", unqueue: "Unqueue", requeue: "Back to the queue", order: "Order", backlog: "To backlog", undrop: "Undo drop", hold: "Hold", go: "Go" };
const NOT: Readonly<Record<MoveName, string>> = { queue: "Not queued", unqueue: "Not unqueued", requeue: "Not back in the queue", order: "Not moved", backlog: "Not moved to the backlog", undrop: "Drop not undone", hold: "Not held", go: "Not released" };
const GOING: Readonly<Record<MoveName, string>> = { queue: "to the line", unqueue: "out of the line", requeue: "back to the queue", order: "its place", backlog: "to the backlog", undrop: "to the backlog", hold: "held", go: "released" };

type Body = Readonly<Record<string, unknown>>;
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
/** The braid a click is of; null for a programme's, everybody's, and an order. */
export const braidOf = (b: Body): string | null => str(b["id"]) ?? str(b["braid"]);
const orderOf = (b: Body): readonly string[] => (Array.isArray(b["order"]) ? (b["order"] as string[]) : []);

/** The card a click stands on: `0420`, `P73`, `pm/<slug>`, `all` or, for an order, the card that was moved. */
export function cardOf(b: Body): string {
  const slug = str(b["programme"]);
  return braidOf(b) ?? (b["all"] === true ? "all" : slug !== null ? `pm/${slug}` : (str(b["moved"]) ?? orderOf(b).join(",")));
}

/** What the list calls it: `Queue 0420 at position 2`; `place`: where it comes to stand, when that is known. */
export function moveLabel(name: MoveName, b: Body, place: number | null = typeof b["at"] === "number" ? b["at"] : null): string {
  const id = braidOf(b);
  if (name === "order") {
    const moved = str(b["moved"]);
    return moved === null ? `Order ${orderOf(b).join(", ")}` : `Move ${moved} to position ${orderOf(b).indexOf(moved) + 1}`;
  }
  if (name === "hold" || name === "go") {
    const verb = name === "hold" ? "Hold" : "Release";
    if (b["all"] === true) {
      return name === "hold" ? "Hold all" : "Go all";
    }
    return id === null ? `${verb} ${str(b["programme"]) ?? ""}${typeof b["first"] === "string" ? `, ${b["first"]} first` : ""}` : `${verb} ${b["only"] === true ? "only " : ""}${id}`;
  }
  return `${VERB[name]}${name === "requeue" ? ":" : ""} ${id ?? ""}${place === null ? "" : ` at position ${place}`}`;
}

/** How a card says that a click on it is going out, or came back. */
export interface CardMark {
  readonly project: string;
  readonly id: string;
  /** `going`: dashed until it is out; `holding`: not held before the record says so and every agent is told; `back`: where it was, with why; `note`: it is out, and its action said something to read. */
  readonly kind: "going" | "holding" | "back" | "note";
  readonly text: string;
  /** `ok`: it was refused, or left a note, and waits to be closed; `retry`: it is still tried. */
  readonly act: "ok" | "retry" | null;
  /** Only the page has it: the board refused it as it was sent, or doesn't have it yet. */
  readonly own: boolean;
}

const sentence = (text: string): string => `${text.replace(/[.;\s]+$/, "")}.`;
/** `1 of 3 agents told`, from the board's word on who isn't. */
function toldWords(error: string | null): string | null {
  const m = /text for (\d+) of (\d+) agents?/.exec(error ?? "");
  return m === null ? null : `${Number(m[2]) - Number(m[1])} of ${m[2]} agents told`;
}

function rowMark(o: TaggedOutgoing, name: MoveName, plain: (error: string) => string): Pick<CardMark, "kind" | "text" | "act"> {
  if (o.state === "refused") {
    return { kind: "back", text: `${NOT[name]}: ${sentence(o.error ?? "the board refused it")} It is back where it was.`, act: "ok" };
  }
  if (o.state === "noted") {
    return { kind: "note", text: sentence(o.note ?? "It is done"), act: "ok" };
  }
  if (o.back) {
    return { kind: "back", text: `${NOT[name]} yet. ${o.error === null ? "It isn't on the record." : plain(o.error)} The board keeps trying.`, act: "retry" };
  }
  if (name === "hold") {
    return { kind: "holding", text: !o.steps.recorded ? "going on the record…" : (toldWords(o.error) ?? (o.error === null ? "telling the agents…" : plain(o.error))), act: null };
  }
  return { kind: "going", text: `going out: ${/position \d+$/.exec(o.label)?.[0] ?? GOING[name]}`, act: null };
}

/** The marks by card (`<project>/<card>`): the latest click of each. `plain`: what went wrong, in the page's words. */
export function cardMarks(rows: readonly TaggedOutgoing[], sends: readonly Send[], alive: (s: Send) => boolean, plain: (error: string) => string): ReadonlyMap<string, CardMark> {
  const all: { readonly at: number; readonly key: string; readonly mark: CardMark }[] = [];
  for (const o of rows) {
    if (o.unread !== true && isMove(o.action)) {
      all.push({ at: Date.parse(o.at), key: `${o.project}/${cardOf(o.body)}`, mark: { project: o.project, id: o.id, own: false, ...rowMark(o, o.action, plain) } });
    }
  }
  const have = new Set(rows.map((o) => o.id));
  for (const s of sends) {
    if (s.action === undefined || !isMove(s.action) || s.phase === "sent" || have.has(s.id)) {
      continue;
    }
    const refused = s.phase === "failed" || s.phase === "closed";
    const kept = stageOf(s, alive(s)) === "kept";
    const text = refused ? `${NOT[s.action]}: ${sentence(s.note ?? "the board refused it")} It is where it was.` : kept ? `${s.label}: not saved yet, the board doesn't answer` : "saving…";
    all.push({ at: s.started, key: `${s.project}/${cardOf(s.body ?? {})}`, mark: { project: s.project, id: s.id, own: true, kind: refused ? "back" : s.action === "hold" ? "holding" : "going", text, act: refused ? "ok" : null } });
  }
  return new Map(all.sort((a, b) => a.at - b.at).map((m) => [m.key, m.mark]));
}
