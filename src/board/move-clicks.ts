// The moves, Hold and Go as clicks of the outgoing list (0204/C, docs/board.md "Outgoing clicks"): what each is checked for before it is
// saved, with which clicks it goes in order, whom it still has to tell, and what the board shows until the record has it. The action itself
// is today's (src/board/lane-moves.ts, holding.ts), run by the list's runner in its own thread; its commits name the click and their step.
import { fetchBranchAsync, type BranchSpec, type FetchResult } from "../braids/gitbranch.js";
import { HOLD_ALL, primeHolds } from "../braids/holdrecord.js";
import { checkHoldText, factsIn, holdsOf, release } from "../braids/holds.js";
import type { LifeEvent } from "../braids/lifecycle.js";
import { knownPauses, owedGoes, type Pause } from "../braids/pauses.js";
import { isEntry, type QueueEntry } from "../braids/plan.js";
import { insertAt, planBranch } from "../braids/planqueue.js";
import { REQUESTS } from "../braids/requests.js";
import { planRuns } from "../braids/sprinters.js";
import { finished } from "../braids/brief.js";
import { UsageError } from "../commands/usage-error.js";
import type { Good } from "./feed.js";
import { targetOf, WORDS_MAX } from "./holding.js";
import { idOf } from "./lane-moves.js";
import type { BoardData, BraidCard } from "./model.js";
import { braidOf, moveLabel, MOVES, VERB, type MoveName } from "./move-words.js";
import { LINE, LINE_ALL, yielded, type Click, type ClickKind, type Shown, type Yields } from "./outgoing.js";
import { holderOf } from "./pause.js";
import { readPlans, type PlanRead } from "./plans.js";
import { sendOwed } from "./released.js";
import type { ReadSignals } from "./signals.js";
import type { T3Runner } from "./t3.js";

type Body = Click["body"];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const slugOf = (b: Body): string | null => (typeof b["programme"] === "string" ? b["programme"] : null);
const orderOf = (b: Body): readonly string[] => (Array.isArray(b["order"]) ? (b["order"] as string[]) : []);

/** The programme whose line a click is about, from the board as shown: "" for a braid in none; undefined when that isn't known. */
function lineOf(b: Body, board: BoardData | undefined): string | undefined {
  const id = braidOf(b)?.slice(0, 4) ?? orderOf(b)[0];
  if (board === undefined || id === undefined) {
    return undefined;
  }
  const card = board.braids.find((c) => c.id === id);
  const row = (board.queueRows ?? []).find((r) => r.row === id || r.braid === id);
  return card === undefined && row === undefined ? undefined : (card?.programme ?? card?.queue?.programme ?? row?.programme ?? "");
}

/** The body as it is saved: its shape checked, only what the action takes, and the line it is about (`line`). */
function shaped(root: string, name: MoveName, raw: unknown): Record<string, unknown> {
  const b = isObj(raw) ? raw : {};
  if (name === "hold") {
    const target = targetOf(b, "hold");
    const [words, waitsFor] = [b["words"], b["waitsFor"]].map((v) => (typeof v === "string" ? v.trim() : "")) as [string, string];
    if (words === "") {
      throw new UsageError("Hold: give a reason");
    }
    if (words.length > WORDS_MAX || waitsFor.length > WORDS_MAX) {
      throw new UsageError(`Hold: the reason and "waits for" are at most ${WORDS_MAX} characters`);
    }
    checkHoldText(root, { words, waitsFor: waitsFor === "" ? null : waitsFor });
    return { ...target, words, ...(waitsFor === "" ? {} : { waitsFor }) };
  }
  if (name === "go") {
    const target = targetOf(b, "go");
    if (b["first"] !== undefined && (typeof b["first"] !== "string" || !/^\d{4}$/.test(b["first"]))) {
      throw new UsageError("Go: first is a braid number like 0310");
    }
    return { ...target, ...("braid" in target && b["only"] === true ? { only: true } : {}), ...("programme" in target && b["first"] !== undefined ? { first: b["first"] } : {}) };
  }
  if (name === "order") {
    const order = b["order"];
    if (!Array.isArray(order) || order.length === 0 || !order.every((n) => typeof n === "string" && /^(\d{4}|P\d+)$/.test(n))) {
      throw new UsageError("Order needs { order }: the braid numbers (or row ids) of the line, first in line first");
    }
    return { order, ...(typeof b["moved"] === "string" && order.includes(b["moved"]) ? { moved: b["moved"] } : {}) };
  }
  const at = b["at"];
  if (name === "queue" && at !== undefined && (typeof at !== "number" || !Number.isInteger(at) || at < 1)) {
    throw new UsageError("Queue: at is a place in the line, 1 for first");
  }
  return { id: idOf(b, VERB[name], name === "unqueue"), ...(name === "queue" && at !== undefined ? { at } : {}), ...((name === "queue" || name === "backlog") && b["release"] === true ? { release: true } : {}) };
}

type Made = Pick<Click, "action" | "body">;

/**
 * A Hold passes the clicks before it that can't go out (`Several.passes`). One that would end a hold it covers leaves that hold on; the
 * others do all they were made for, as the braid stays held whatever they do. It stays behind an earlier Hold of the same thing, and behind
 * the Undo drop of its braid: a dropped one can't be held.
 */
export function passes(hold: Made, earlier: Made): Yields | "wait" | null {
  const { action, body: b } = earlier;
  const [id, slug] = [braidOf(hold.body), slugOf(hold.body)];
  const go = action === "go";
  const lifts = (action === "queue" || action === "backlog") && b["release"] === true;
  if (action === "hold") {
    return braidOf(b) === id && slugOf(b) === slug ? "wait" : null;
  }
  if (id !== null) {
    return braidOf(b) === id && action === "undrop" ? "wait" : braidOf(b) === id && (go || lifts) ? "keep" : go && b["first"] === id ? "first" : null;
  }
  const only = go && b["only"] === true;
  if (slug !== null) {
    return (go && slugOf(b) === slug) || (only && (b["line"] === slug || b["line"] === undefined)) ? "keep" : null;
  }
  return only || (go && b["all"] === true) ? "keep" : lifts ? "under" : null;
}

/** What the board already knows against a click, in the words of its action. */
function refuse(name: MoveName, b: Body, { good, going }: Shown): void {
  if (good === undefined) {
    return;
  }
  const id = braidOf(b);
  const slug = slugOf(b);
  const plan = slug === null ? undefined : good.board.programmes.find((p) => p.slug === slug);
  // A Hold that is still on its way holds nothing on the board yet: a Go after it is for it, and a second Hold is one too many. The latest
  // of them counts, and a Hold after a Go that can't go out is for the braid as it is, still held.
  const latest = going.filter((c) => (c.action === "hold" || c.action === "go") && braidOf(c.body) === id && slugOf(c.body) === slug && c.body["all"] === b["all"]).at(-1)?.action;
  const holding = latest === "hold";
  const lifting = name === "hold" && going.some((c) => passes({ action: name, body: b }, c) === "keep");
  const no = (why: string): never => {
    throw new UsageError(`${VERB[name]}: ${why}; nothing changed`);
  };
  if (slug !== null && plan === undefined) {
    no(`no programme ${slug} on the board`);
  }
  if (name === "hold" && holding) {
    no("its hold is already going out");
  }
  if (name === "hold" && plan?.held != null && !lifting) {
    no(`programme ${slug ?? ""} is already held; Go releases it`);
  }
  if (name === "go" && slug !== null && plan?.held == null && !holding) {
    no(`programme ${slug} is not held`);
  }
  if (id === null || id.includes("/") || id.startsWith("P")) {
    return;
  }
  const card = good.board.braids.find((c) => c.id === id);
  if (card === undefined) {
    return no(`no braid ${id} on the board`);
  }
  const own = card.pause?.hold !== undefined && card.pause.record.via === undefined ? card.pause.record : null;
  const inLine = card.queue !== null && card.queue.outside !== true ? card.queue : null;
  if (name === "hold") {
    if (own !== null && !lifting) {
      no(`${id} is already held by ${holderOf(own)}; Go releases it`);
    }
  } else if (name === "go") {
    if (card.pause?.hold === undefined && card.heldWith === undefined && !holding) {
      no(`${id} is not held`);
    }
  } else if (name === "queue" || name === "requeue") {
    if (card.programme === null) {
      no(`no programme runs ${id}: a braid outside a programme has no queue`);
    }
    if (inLine !== null && b["release"] !== true) {
      no(`${id} is already in the line of pm/${inLine.programme}, at place ${inLine.place}`);
    }
  } else if (name === "unqueue" && card.queue === null) {
    no(`${id} is in no line`);
  } else if (name === "backlog" && card.status === "Backlog" && own === null) {
    no(`${id} can't move to Backlog: it is already in the backlog`);
  } else if (name === "undrop" && card.dropped === null) {
    no(`${id} is ${card.status}, not Dropped: there is no drop to undo`);
  }
  if ((name === "queue" || name === "backlog") && b["release"] === true && own?.heldAll !== undefined) {
    no(`Hold all also holds ${id}; Go all first`);
  }
  if (name === "backlog" && b["release"] === true && own?.limit !== undefined) {
    no(`${id} is also paused for a usage limit; resume it first (braid resume ${id} --limit)`);
  }
}

/** What the list calls it, with the place a Queue comes to in the line as it stands after the clicks before it. */
function labelOf(name: MoveName, b: Body, good: Good | undefined): string {
  if (name !== "queue" || typeof b["at"] === "number") {
    return moveLabel(name, b);
  }
  const id = braidOf(b) ?? "";
  const line = good?.sig.plans?.find((p) => p.plan !== null && planRuns(p.plan) && p.plan.rows.some((r) => r.braid === id))?.plan?.queue;
  return moveLabel(name, b, line === undefined ? null : line.findIndex((e) => isEntry(e, id)) + 1 || line.length + 1);
}

/* ---- what the board shows until the record has it ---- */

/** The signals with the line of the running programme that `of` picks changed; null when there is none, or nothing changes. */
function withLine(sig: ReadSignals, of: (p: PlanRead) => boolean, change: (queue: readonly QueueEntry[]) => readonly QueueEntry[]): ReadSignals | null {
  let changed = false;
  const plans = (sig.plans ?? []).map((p): PlanRead => {
    if (p.plan === null || !planRuns(p.plan) || !of(p)) {
      return p;
    }
    const queue = change(p.plan.queue);
    changed ||= queue.length !== p.plan.queue.length || queue.some((e, i) => e !== p.plan?.queue[i]);
    return { ...p, plan: { ...p.plan, queue } };
  });
  return changed ? { ...sig, plans } : null;
}

const has = (id: string) => (e: QueueEntry): boolean => isEntry(e, id);
const inRows = (id: string) => (p: PlanRead): boolean => p.plan?.rows.some((r) => r.braid === id) === true;
const without = (sig: ReadSignals, id: string): ReadSignals => withLine(sig, () => true, (q) => (q.some(has(id)) ? q.filter((e) => !has(id)(e)) : q)) ?? sig;

/** The named items of the line in the order given, in the places they have now; what left the line meanwhile is passed over. */
export function reordered(queue: readonly QueueEntry[], order: readonly string[]): readonly QueueEntry[] {
  const named = order.flatMap((id) => queue.find(has(id)) ?? []);
  let k = 0;
  return queue.map((e) => (named.includes(e) ? (named[k++] ?? e) : e));
}

/** The signals without the holds of `which`, as a release leaves them: a hold made after the click stays. */
function freed(sig: ReadSignals, at: string, which: (p: Pause) => boolean): ReadSignals {
  const list = [...(sig.pauses ?? new Map<string, Pause>()).values()];
  const gone = list.filter((p) => p.reason === "hold" && p.at <= at && which(p));
  return gone.length === 0 ? sig : { ...sig, pauses: new Map(release(list, gone).map((p) => [p.braid, p])) };
}
const itsOwn = (id: string) => (p: Pause): boolean => p.braid === id && p.programme === undefined && p.all === undefined;

const moved = (sig: ReadSignals, id: string, at: string): ReadSignals => {
  const event: LifeEvent = { kind: "backlog", at, thread: null };
  const life = new Map(sig.lifecycle ?? []);
  life.set(id, { id, events: [...(life.get(id)?.events ?? []), event] });
  return { ...sig, lifecycle: life };
};
const started = (sig: ReadSignals, id: string): boolean => [...(sig.lifecycle ?? new Map<string, { events: readonly LifeEvent[] }>())].some(([k, l]) => (k === id || k.startsWith(`${id}/`)) && l.events.some((e) => e.kind === "started"));

/** A braid let run while its programme's hold and Hold all stay on. */
function despite(sig: ReadSignals, id: string, at: string): ReadSignals {
  const facts = sig.holdFacts;
  if (facts === undefined) {
    return sig;
  }
  const by = [...(sig.plans ?? []).filter(inRows(id)).map((p) => p.slug), ...(facts.all === null ? [] : [HOLD_ALL])];
  const mine = new Map([...(facts.despite.get(id) ?? []), ...by.map((s) => [s, Date.parse(at)] as const)]);
  return { ...sig, holdFacts: { ...facts, despite: new Map([...facts.despite, [id, mine]]) } };
}

function shownWith(name: MoveName, sig: ReadSignals, c: Click): ReadSignals | null {
  const how = yielded(c);
  if (how === "keep" && name === "go") {
    return null;
  }
  // A later Hold passed it: it moves, and frees nothing.
  const b: Body = how === "keep" ? { ...c.body, release: false } : how === "first" ? { ...c.body, first: undefined } : c.body;
  const id = braidOf(b) ?? "";
  const joins = (s: ReadSignals, at: number | undefined, again: boolean): ReadSignals | null =>
    withLine(s, inRows(id), (q) => (q.some(has(id)) && !again ? q : insertAt(q, q.find(has(id)) ?? { braid: id, since: c.at }, at)));
  switch (name) {
    case "queue": {
      const at = typeof b["at"] === "number" ? b["at"] : undefined;
      const free = b["release"] === true ? freed(sig, c.at, itsOwn(id)) : sig;
      const next = joins(free, at, c.body["release"] === true && at !== undefined);
      return next ?? (free === sig ? null : free);
    }
    case "requeue":
      return joins(sig, undefined, false);
    case "unqueue":
      return withLine(sig, () => true, (q) => (q.some(has(id)) ? q.filter((e) => !has(id)(e)) : q));
    case "order":
      return withLine(sig, (p) => p.plan?.queue.some((e) => orderOf(b).some((x) => isEntry(e, x))) === true, (q) => reordered(q, orderOf(b)));
    case "backlog":
      return moved(b["release"] === true ? freed(without(sig, id), c.at, itsOwn(id)) : how === "keep" ? without(sig, id) : sig, id, c.at);
    case "undrop":
      return moved(sig, id, c.at);
    case "hold":
      return null; // a card isn't shown held before the record says so
    case "go": {
      if (b["all"] === true) {
        const facts = sig.holdFacts;
        const off = facts === undefined || facts.all === null || facts.all.hold.at > c.at ? sig : { ...sig, holdFacts: { ...facts, all: null } };
        const pauses = [...(off.pauses ?? new Map<string, Pause>()).values()].flatMap((p) => {
          const { heldAll, ...rest } = p;
          return heldAll === undefined ? [p] : [rest as Pause];
        });
        return freed({ ...off, pauses: new Map(pauses.map((p) => [p.braid, p])) }, c.at, (p) => p.all !== undefined);
      }
      const slug = slugOf(b);
      if (slug !== null) {
        const plans = (sig.plans ?? []).map((p): PlanRead => {
          if (p.slug !== slug || p.plan === null || (p.plan.hold !== null && p.plan.hold.since > c.at)) {
            return p;
          }
          const { beside: _beside, ...read } = p;
          const first = typeof b["first"] === "string" ? b["first"] : null;
          const queue = first === null ? p.plan.queue : insertAt(p.plan.queue, p.plan.queue.find(has(first)) ?? { braid: first, since: c.at }, 1);
          return { ...read, plan: { ...p.plan, hold: null, state: p.plan.state === "held" ? "running" : p.plan.state, queue } };
        });
        return freed({ ...sig, plans }, c.at, (p) => p.programme === slug);
      }
      if (b["only"] === true) {
        return despite(freed(without(sig, id), c.at, itsOwn(id)), id, c.at);
      }
      const free = freed(sig, c.at, itsOwn(id));
      // As a Go puts it back: a started braid at the front, one that has a place keeps it.
      return free === sig ? null : started(sig, id) ? (joins(free, 1, false) ?? free) : free;
    }
  }
}

/* ---- who still has to be told ---- */

const openOf = (good: Good): string[] => good.board.braids.filter((c) => c.lane !== "Done" && !finished(c.status)).map((c: BraidCard) => c.id);

/** The holds in force now, as this computer has them; null while they can't be read. */
async function holdsNow(root: string, good: Good): Promise<ReadonlyMap<string, Pause> | null> {
  await primeHolds(root);
  const { pauses } = knownPauses(root);
  return pauses === null ? null : holdsOf(pauses, await readPlans(root), new Date(), factsIn(root, openOf(good)));
}

const agents = (n: number): string => `agent${n === 1 ? "" : "s"}`;

/** Why the agents of a Hold aren't all told: the acting board's step sends the texts, and tries the failed ones again at each refresh. */
async function untold(root: string, b: Body, good: Good): Promise<string | null | "queued"> {
  const holds = await holdsNow(root, good);
  if (holds === null) {
    return "not told yet: the hold file can't be read";
  }
  const id = braidOf(b);
  const slug = slugOf(b);
  const open = new Set(openOf(good));
  const mine = [...holds.values()].filter((p) => open.has(p.braid) && p.fromPlan !== true && (id !== null ? p.braid === id && p.via === undefined : slug !== null ? p.via === "programme" && p.programme === slug : p.via === "all" || p.heldAll !== undefined));
  if (mine.some((p) => p.replies === undefined || p.replies.sending === true)) {
    return good.t3.status.state === "ok" ? "queued" : "not told yet: T3 can't be read";
  }
  const all = new Set(mine.flatMap((p) => (p.targets ?? []).map((t) => t.thread)));
  const failed = new Set(mine.flatMap((p) => p.replies?.failed ?? []));
  return failed.size === 0 ? null : `not told yet: T3 didn't take the text for ${failed.size} of ${all.size} ${agents(all.size)}`;
}

/** Sends what a release still owes: after a killed try, the texts it never sent. One T3 refuses is named by an FYI, as in a release that ran through. */
async function tellGo(root: string, b: Body, good: Good, t3: T3Runner): Promise<string | null | "queued"> {
  const id = braidOf(b);
  const due = async (): Promise<boolean> => {
    const owed = owedGoes(root).filter((o) => id === null || o.braid === id);
    const holds = owed.length === 0 ? null : await holdsNow(root, good);
    return owed.some((o) => holds?.has(o.braid) === false);
  };
  if (!(await due())) {
    return null;
  }
  if (good.t3.status.state !== "ok") {
    return "not told yet: T3 can't be read";
  }
  await sendOwed({ t3 }, root, id === null ? null : [id], () => ({ braids: good.braids, prs: good.github.prs, lifecycle: good.sig.lifecycle }));
  return (await due()) ? "queued" : null;
}

export interface MoveRuns {
  /** Today's action of this name, in its thread, with the click's id for its commits. */
  readonly act: (name: MoveName) => (body: unknown, board: () => Promise<BoardData | null>, known: undefined, click: string) => Promise<unknown>;
  readonly t3: T3Runner;
  /** Has the acting board send a hold's texts now; null when this board sends none (`--no-pause`): then a recorded hold is out. */
  readonly steer: () => (() => void) | null;
}

export function moveKinds(root: string, runs: MoveRuns): Readonly<Record<MoveName, ClickKind>> {
  const kind = (name: MoveName): ClickKind => {
    const plan = (c: Click): boolean => {
      const inLine = c.body["line"] !== "";
      // A Go that yields to a later Hold writes nothing any more.
      return name === "go" && yielded(c) === "keep" ? false : name === "hold" ? slugOf(c.body) !== null : name === "backlog" ? c.body["release"] === true && inLine : name === "undrop" ? false : name !== "go" || inLine;
    };
    const frees = name === "go" || name === "queue" || name === "backlog";
    return {
      checked: (raw, _at, _known, shown) => {
        const body = shaped(root, name, raw);
        refuse(name, body, shown);
        const line = lineOf(body, shown.good?.board);
        return { ...body, ...(line === undefined ? {} : { line }) };
      },
      label: (body, good) => labelOf(name, body, good),
      key: (body) => {
        const line = slugOf(body) ?? body["line"];
        return body["all"] === true || typeof line !== "string" ? LINE_ALL : `${LINE}${line === "" ? (braidOf(body)?.slice(0, 4) ?? "") : line}`;
      },
      name: (body) => braidOf(body) ?? slugOf(body) ?? (body["all"] === true ? "all" : orderOf(body).join(",")),
      several: {
        thing: (body) => braidOf(body) ?? slugOf(body) ?? (body["all"] === true ? "all" : `order ${String(body["line"] ?? "")}`),
        fetch: async (c, good) => {
          const slug = slugOf(c.body) ?? c.body["line"];
          const slugs = !plan(c) ? [] : typeof slug === "string" && slug !== "" ? [slug] : (good.sig.plans ?? []).filter((p) => planRuns(p.plan)).map((p) => p.slug);
          const specs: BranchSpec[] = [REQUESTS, ...slugs.map(planBranch)];
          let last: FetchResult = { state: "present" };
          for (const spec of specs) {
            const f = await fetchBranchAsync(root, spec);
            if (f.state === "offline") {
              return f;
            }
            last = f;
          }
          return last;
        },
        plan,
        heardFirst: name === "hold",
        ...(name === "hold" ? { passes } : {}),
      },
      record: async (c, good) => {
        const { line: _line, moved: _moved, ...body } = c.body;
        const how = yielded(c);
        const made = await runs.act(name)({ ...body, ...(how === null ? {} : { yields: how }), ...(c.over === true ? { over: true } : {}) }, () => Promise.resolve(good?.board ?? null), undefined, c.id);
        if (name === "hold") {
          runs.steer()?.();
        }
        return isObj(made) && typeof made["say"] === "string" ? made["say"] : null;
      },
      tell: async (c, good) => {
        if (name === "hold" && runs.steer() !== null) {
          return good === undefined ? "queued" : untold(root, c.body, good.read ?? good);
        }
        return !frees || yielded(c) === "keep" || (name !== "go" && c.body["release"] !== true) ? null : good === undefined ? "queued" : tellGo(root, c.body, good.read ?? good, runs.t3);
      },
      apply: (sig, c) => shownWith(name, sig, c),
      // Only the runner knows whether all of its writes are made (`Steps`).
      recorded: () => false,
    };
  };
  return Object.fromEntries(MOVES.map((name) => [name, kind(name)])) as Record<MoveName, ClickKind>;
}
