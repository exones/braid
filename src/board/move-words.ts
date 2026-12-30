// What a move, a Hold or a Release is called and how its card says how far it is (0204/C, docs/board.md "Moves on their way"). Pure: the
// board's list and the page use the same words.
import type { TaggedLanded, TaggedOutgoing } from "./combined.js";
import { clock } from "./time.js";
import { stageOf, type Send } from "./sends.js";

/** The actions that go out as clicks besides answers and snoozes. */
export const MOVES = ["queue", "unqueue", "requeue", "order", "backlog", "undrop", "hold", "go"] as const;
export type MoveName = (typeof MOVES)[number];
const isMove = (name: string): name is MoveName => (MOVES as readonly string[]).includes(name);

/** Start and Merge (0204/D): clicks that ask T3 once, and stay on the card until it happened. */
export type LaunchName = "start" | "merge";
const isLaunch = (name: string): name is LaunchName => name === "start" || name === "merge";
/** How long after T3 took it the card says that it didn't happen. */
export const LATE_MS = 60 * 60_000;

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
export function moveLabel(name: MoveName | LaunchName, b: Body, place: number | null = typeof b["at"] === "number" ? b["at"] : null): string {
  const id = braidOf(b);
  if (name === "start") {
    return `Start ${id ?? ""}`;
  }
  if (name === "merge") {
    return typeof b["pr"] === "number" ? `Merge PR #${b["pr"]}` : `Merge ${id ?? ""}`;
  }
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
  /** A Start or a Merge. `busy`: its button stays off; `head`: the head a Merge was asked for; `open`: the thread to look at; `warning`: what T3 runs it on. */
  readonly of?: LaunchName;
  readonly busy?: boolean;
  readonly head?: string;
  readonly open?: string;
  readonly warning?: string;
  /** T3 has it, so nothing is going out any more: the card waits for it to happen, with its own edge (mockups, frame 5). */
  readonly out?: true;
  /** A Start or a Merge for which nothing was asked: it can be taken back, also while a try runs. */
  readonly takeBack?: true;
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

/** What the card of a Start or a Merge says (mockups, frame 5). `now`: when the page reads it. */
function launchMark(o: TaggedOutgoing, name: LaunchName, plain: (error: string) => string, now: number): Omit<CardMark, "project" | "id" | "own"> {
  const pr = typeof o.body["pr"] === "number" ? o.body["pr"] : o.ask?.pr;
  const what = name === "start" ? "Starting" : `Merging PR #${pr ?? "?"}`;
  // A Retry of one that may have been asked: the first try may have arrived.
  const not = name === "start" ? "Not started" : o.retried === true ? "Not asked again" : "Not asked to merge";
  const head = typeof o.body["head"] === "string" ? { head: o.body["head"] } : {};
  const warning = o.note === undefined ? {} : { warning: o.note };
  const link = o.ask?.link ?? undefined;
  const of = { of: name, ...head };
  // By the board's own rule (`takeBack` of src/board/outgoing.ts): until `ask` is written, unless it may have been asked before.
  const takeBack = o.ask === undefined && o.retried !== true ? { takeBack: true as const } : {};
  if (o.state === "refused") {
    return { ...of, kind: "back", text: `${not}: ${sentence(o.error ?? "the board refused it")}`, act: "ok" };
  }
  if (o.state === "noted") {
    return { ...of, kind: "note", text: sentence(o.note ?? "It is done"), act: "ok" };
  }
  if (o.unsure === true) {
    const text = name === "start" ? "Starting: it may have started. T3 didn't answer, so look there before you press Retry." : `${what}: the coordinator may have been asked. T3 didn't answer, so look there before you press Retry.`;
    return { ...of, kind: "back", text, act: "retry", busy: true, ...(link === undefined ? { open: "t3code://" } : { open: link }) };
  }
  if (o.ask?.sent === true) {
    const at = Date.parse(o.ask.at ?? o.at);
    const late = now - at >= LATE_MS;
    const asked = `asked at ${clock(new Date(at).toISOString(), new Date(now))}`;
    const text = name === "start" ? `Starting: its agent isn't running ${late ? "an hour later" : "yet"}` : `${what}: ${asked}, not merged ${late ? "an hour later" : "yet"}`;
    return { ...of, ...warning, kind: "going", out: true, text, act: late ? "ok" : null, busy: true, ...(late && link !== undefined ? { open: link } : {}) };
  }
  if (o.back) {
    return { ...of, ...takeBack, kind: "back", text: `${what}: not asked yet. ${o.error === null ? "" : `${plain(o.error)} `}The board keeps trying.`, act: "retry", busy: true };
  }
  return { ...of, ...takeBack, kind: "going", text: `${what}: ${name === "start" ? "launching the coordinator…" : "asking the coordinator…"}`, act: null, busy: true };
}

/** A click the board saved and no read of the page lists yet, as the row it then has. */
export const savedRow = (s: Send): TaggedOutgoing => ({ project: s.project, id: s.id, at: new Date(s.started).toISOString(), action: s.action ?? "", body: s.body ?? {}, label: s.label, tries: 0, lastTry: null, error: null, state: "waiting", steps: { recorded: false, pushed: false, told: false }, back: false });

/**
 * The marks by card (`<project>/<card>`): the latest click of each. `plain`: what went wrong, in the page's words. `landed`: the Holds
 * that are out before the cards' read has them.
 */
export function cardMarks(rows: readonly TaggedOutgoing[], sends: readonly Send[], alive: (s: Send) => boolean, plain: (error: string) => string, now: number = Date.now(), landed: readonly TaggedLanded[] = []): ReadonlyMap<string, CardMark> {
  const all: { readonly at: number; readonly key: string; readonly mark: CardMark }[] = [];
  /** A Start or a Merge of a strand stands on its braid's card too. */
  const keys = (project: string, b: Body): string[] => [...new Set([cardOf(b), (braidOf(b) ?? cardOf(b)).split("/")[0] ?? ""])].map((k) => `${project}/${k}`);
  const have = new Set(rows.map((o) => o.id));
  // From the click until it has happened: saved, and no read with its row yet.
  const saved = sends.filter((s) => s.phase === "sent" && s.action !== undefined && s.onRecord !== true && !have.has(s.id)).map(savedRow);
  for (const o of [...rows, ...saved]) {
    if (o.unread !== true && isMove(o.action)) {
      all.push({ at: Date.parse(o.at), key: `${o.project}/${cardOf(o.body)}`, mark: { project: o.project, id: o.id, own: false, ...rowMark(o, o.action, plain) } });
    } else if (o.unread !== true && isLaunch(o.action)) {
      const mark = { project: o.project, id: o.id, own: false, ...launchMark(o, o.action, plain, now) };
      all.push(...keys(o.project, o.body).map((key) => ({ at: Date.parse(o.at), key, mark })));
    }
  }
  for (const o of landed) {
    if (!have.has(o.id)) {
      all.push({ at: Date.parse(o.at), key: `${o.project}/${cardOf(o.body)}`, mark: { project: o.project, id: o.id, own: false, kind: "holding", text: "on the record; the board is reading it…", act: null } });
    }
  }
  for (const s of sends) {
    if (s.action === undefined || !(isMove(s.action) || isLaunch(s.action)) || s.phase === "sent" || have.has(s.id)) {
      continue;
    }
    const refused = s.phase === "failed" || s.phase === "closed";
    const kept = stageOf(s, alive(s)) === "kept";
    const action = s.action;
    const not = isMove(action) ? NOT[action] : action === "start" ? "Not started" : "Not asked to merge";
    const text = refused ? `${not}: ${sentence(s.note ?? "the board refused it")}${isMove(action) ? " It is where it was." : ""}` : kept ? `${s.label}: not saved yet, the board doesn't answer` : "saving…";
    const head = typeof s.body?.["head"] === "string" ? { head: s.body["head"] } : {};
    const mark: CardMark = { project: s.project, id: s.id, own: true, kind: refused ? "back" : action === "hold" ? "holding" : "going", text, act: refused ? "ok" : null, ...(isLaunch(action) ? { of: action, busy: !refused, ...head } : {}) };
    all.push(...(isLaunch(action) ? keys(s.project, s.body ?? {}) : [`${s.project}/${cardOf(s.body ?? {})}`]).map((key) => ({ at: s.started, key, mark })));
  }
  return new Map(all.sort((a, b) => a.at - b.at).map((m) => [m.key, m.mark]));
}
