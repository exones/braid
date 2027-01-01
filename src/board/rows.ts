// The Questions panel's rows that aren't questions (0205/C, docs/board.md "What broke"): the alarms that are the user's (a forgotten merge
// among them), an agent waiting in T3 without one, a weekly limit and a silent PM; and the alarms still with an agent. Whether an alarm is
// the user's is read from its climb (src/board/climb.ts), never worked out again. Pure; the pushes (src/notify/message.ts) read them.
import { age, isT3Request } from "../braids/requests.js";
import { finished } from "../braids/brief.js";
import { BROKE_MS, linkOfThread, type Alarm, type BraidCard, type Signals, type StrandCard } from "./model.js";
import { openItemRequests } from "./record.js";
import { clock, limitNeed } from "./pause.js";
import { reasonOf } from "../braids/pauses.js";
import { programmeOfBraid, type Programme } from "./programme.js";
import { agentsOf, alarmName } from "./alarms.js";
import { pauseKey, weeklyPause } from "./steer.js";
import { turnSpan } from "./long.js";
import type { Climb, Fault, Role } from "./climb.js";
import type { Owner, Rank } from "./question-list.js";
import type { T3 } from "./t3.js";

export type RowKind = "t3" | "alarm" | "limit" | "pm";

/** The push of a row: its key has the form of the one sent before it for the same thing, so an update pushes nothing twice. */
export interface RowPush {
  readonly key: string;
  /** The other keys of the same row (a weekly limit over several windows). */
  readonly also?: readonly string[];
  /** What the sequence ID names: the row's name (a silent PM's is its programme's, as before). */
  readonly item: string;
  /** The title is `<project> <subject>: <title>`, the body `head` and the row's words. */
  readonly subject: string;
  readonly title: string;
  readonly head: string;
  readonly tag: string;
  readonly priority: "high" | "default";
  /** Sent only once a second read has the row: a T3 wait usually becomes a request at once. */
  readonly settle?: true;
}

/** A row of the panel that is no question. It has the fields the panel's filters and groups read, and a lasting `name` (0209/B gives it an address). */
export interface PanelRow {
  readonly row: true;
  readonly kind: RowKind;
  /** The lasting name; `code` and `handle` are it too, so the panel keeps its open state like a question's. */
  readonly name: string;
  readonly code: string;
  readonly handle: string;
  /** The item (`0004/B`), `pm/<slug>`, or the provider of a limit. */
  readonly id: string;
  /** What the row is shown as: its owner code and its chip. */
  readonly ref: string;
  readonly chip: string;
  /** What is wrong, and the line under it: since when, who was told. */
  readonly text: string;
  readonly detail: string;
  readonly act: "do" | "broke";
  readonly who: string;
  readonly owner: Owner;
  readonly asker: null;
  readonly escalated: null;
  readonly t3: boolean;
  readonly rank: Rank;
  readonly blocks: readonly string[];
  readonly since: string;
  readonly age: string;
  /** The T3 link of the thread behind Open thread; null when T3 doesn't list it. */
  readonly link: string | null;
  readonly pr: { readonly number: number; readonly url: string | null } | null;
  /** The clock keys "Leave it" writes; empty: the row has no such button. */
  readonly leave: readonly string[];
  readonly push: RowPush;
  /** The braids of a row that stands for several (a limit, a failed pause). */
  readonly braids?: readonly string[];
}

/** An alarm an agent still has: in no count and no push. */
export interface AgentRow {
  readonly row: true;
  readonly name: string;
  readonly handle: string;
  readonly owner: Owner;
  /** `0431 Search page: checks failed`, and `25 min · the PM was told at 14:20 · to you at 14:40`. */
  readonly text: string;
  readonly line: string;
  readonly act: "broke";
  readonly who: string;
  readonly asker: null;
  readonly escalated: null;
  readonly t3: false;
  readonly rank: Rank;
  readonly blocks: readonly string[];
  readonly since: string;
  readonly age: string;
}

export interface Rows {
  readonly rows: readonly PanelRow[];
  readonly withAgents: readonly AgentRow[];
  /** Braids whose agents T3 can't say now: their rows' pushes are neither sent nor cleared. */
  readonly unsure: readonly string[];
}

const ROLE_WORDS: Readonly<Record<Role, string>> = { coordinator: "the coordinator", pm: "the PM" };
const PRIORITY_HIGH = "high" as const;

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** `Coordinator told 13:40, PM 13:50.`; null when nobody was. */
function toldWords(c: Climb, now: Date): string | null {
  const told = (["coordinator", "pm"] as const).flatMap((r) => (c.told[r] === undefined ? [] : [`${r === "pm" ? "PM" : "Coordinator"} told ${clock(c.told[r], now)}`]));
  return told.length === 0 ? null : `${capital(told.join(", "))}.`;
}

interface Item {
  readonly id: string;
  readonly card: BraidCard;
  readonly strand: StrandCard | null;
}

function itemOf(cards: ReadonlyMap<string, BraidCard>, id: string): Item | null {
  const card = cards.get(id.slice(0, 4));
  return card === undefined ? null : { id, card, strand: id.includes("/") ? (card.strands.find((s) => s.id === id) ?? null) : null };
}

const titleOf = (i: Item): string => i.strand?.title ?? i.card.title;
const prOf = (i: Item): PanelRow["pr"] => {
  const pr = i.strand === null ? i.card.pr : i.strand.pr;
  return pr === null ? null : { number: pr.number, url: pr.url };
};
const threadOf = (i: Item): string | null => (i.strand === null ? i.card.thread : i.strand.thread) ?? i.card.coordinator?.link ?? null;
const overOf = (i: Item): boolean => finished((i.strand ?? i.card).status);

/** The chip, the row's title and the short words of the push, per alarm. */
function wordsOf(reason: string, f: Fault, i: Item | null): { readonly chip: string; readonly text: string; readonly short: string; readonly tag: string } {
  switch (reason) {
    case "checks failed": {
      const failed = i === null ? [] : ((i.strand === null ? i.card.pr : i.strand.pr)?.failed ?? []);
      return { chip: "checks", text: `Checks failed${failed.length > 0 ? `: ${failed.join(", ")}` : ""}`, short: "Checks failed", tag: "x" };
    }
    case "unreadable":
      return { chip: "brief", text: "The brief can't be read", short: "Brief unreadable", tag: "warning" };
    case "long":
      return { chip: "long", text: `Long turn: ${f.wrong.replace(/^has a long turn: /, "")}`, short: "Long turn", tag: "stopwatch" };
    case "wait":
      return { chip: "wait", text: capital(f.wrong), short: "Wait broken", tag: "hourglass" };
    case "resume":
      return { chip: "resume", text: "Resume overdue: nobody resumed it", short: "Resume overdue", tag: "hourglass" };
    case "model":
      return { chip: "model", text: "The coordinator runs on the wrong model", short: "Wrong model", tag: "warning" };
    case "pause":
      return { chip: "pause", text: "A usage pause failed or missed someone", short: "Pause failed", tag: "x" };
    case "merge":
      return { chip: "merge", text: f.title, short: f.title, tag: "eyes" };
    default:
      return { chip: "stall", text: "No agent is working on it", short: "Stalled", tag: "hourglass" };
  }
}

const SINCE_WORDS: Readonly<Record<string, string>> = { "checks failed": "Failing" };

/** A thread's link: its running turn's (a long turn's thread may be listed nowhere else), else T3's. */
const threadLink = (t3: T3, thread: string | undefined): string | null => (thread === undefined ? null : (t3.turns?.get(thread)?.link ?? linkOfThread(t3, thread)));

/** Where a row stands in `.braid/notified.json`: the same form as before for what was pushed before (a long turn, a silent PM). */
function keyOf(reason: string, f: Fault, id: string, since: string): string {
  if (reason === "long" && f.run !== undefined) {
    return `long:${f.thread ?? ""}|${f.run}`;
  }
  return `${id}|Waiting|${reason === "stalled" ? "stalled" : reason}|${since}`;
}

export function rowsOf(alarms: readonly Alarm[], cards: readonly BraidCard[], programmes: readonly Programme[], t3: T3, sig: Signals): Rows {
  const now = sig.now;
  const byId = new Map(cards.map((c) => [c.id, c]));
  const tags = programmeOfBraid(programmes);
  const ownerOf = (i: Item): Owner => ({ programme: tags.get(i.card.id) ?? null, braid: i.card.id, title: i.card.title });
  const base = (name: string, id: string, ref: string, since: string, owner: Owner, who: string) => ({ row: true as const, name, code: name, handle: name, id, ref, since, age: age(since, now), owner, who, asker: null, escalated: null, blocks: [], rank: "none" as Rank });
  const rows: PanelRow[] = [];
  const withAgents: AgentRow[] = [];
  const pauses = new Map<string, { since: string; user: boolean; leave: string[]; braids: string[]; provider: string; key: string; climb: Climb; text: string; faults: number }>();

  const seen = new Set<string>();
  for (const a of alarms) {
    const f = a.fault;
    if (f === undefined || a.quiet === true || a.holds !== true || a.reason === "turn" || a.reason === "turns" || seen.has(f.name)) {
      continue;
    }
    seen.add(f.name);
    const c = sig.climb?.(f) ?? null;
    if (c === null || (a.reason === "stalled" && sig.silenced?.(a.id) === true)) {
      continue;
    }
    const left = sig.left?.(f) === true;
    // Nothing until the first agent would hear: a fault that short is no alarm (a merge without a PM is the user's then, too).
    const early = !c.user && Object.keys(c.told).length === 0 && now.getTime() - Date.parse(c.since) < (f.after ?? BROKE_MS);

    if (f.slug !== undefined) {
      const link = threadLink(t3, f.thread) ?? programmes.find((p) => p.slug === f.slug)?.link ?? null;
      const owner: Owner = { programme: f.slug, braid: null, title: programmes.find((p) => p.slug === f.slug)?.title ?? f.slug };
      const id = `pm/${f.slug}`;
      const long = a.reason === "long";
      const short = long ? "The PM is on a long turn" : "The PM is silent";
      if (c.user && !left) {
        rows.push({
          ...base(f.name, id, "PM", c.since, owner, `PM of ${f.slug}`), kind: "pm", chip: "pm", text: short, detail: long ? `${f.wrong}. Nobody else can be told.` : "Nobody else can be told.", act: "broke", t3: false, link, pr: null, leave: [],
          push: { key: keyOf(a.reason, f, id, c.since), item: id, subject: f.slug, title: short, head: owner.title, tag: long ? "stopwatch" : "hourglass", priority: PRIORITY_HIGH },
        });
      }
      continue;
    }

    const item = itemOf(byId, f.who);
    if (item === null || (a.reason === "long" && overOf(item))) {
      continue;
    }
    const number = item.card.id;
    if (a.reason === "pause") {
      const p = sig.pauses?.get(number);
      if (p === undefined) {
        continue;
      }
      const key = `${pauseKey(p)}:failed`;
      const at = pauses.get(key) ?? { since: c.since, user: false, leave: [], braids: [], provider: p.provider ?? "the provider", key, climb: c, text: limitNeed(p, now)?.text ?? f.wrong, faults: 0 };
      pauses.set(key, { ...at, since: c.since < at.since ? c.since : at.since, user: at.user || (c.user && !left), leave: left ? at.leave : [...at.leave, `${f.key} left`], braids: [...at.braids, number], climb: c.user ? c : at.climb, faults: at.faults + 1 });
      continue;
    }

    const words = wordsOf(a.reason, f, item);
    const link = a.reason === "long" ? threadLink(t3, f.thread) : threadOf(item);
    const owner = ownerOf(item);
    if (c.user) {
      if (!left) {
        const told = toldWords(c, now);
        const pr = prOf(item);
        const forgotten = a.reason === "merge" && pr !== null ? `Forgotten merge: PR #${pr.number}` : null;
        const accepted = forgotten === null ? undefined : sig.lifecycle?.get(item.id)?.events.findLast((e) => e.kind === "accepted")?.at;
        const since = forgotten === null ? `${SINCE_WORDS[a.reason] ?? "Since"}${a.reason === "checks failed" ? " since" : ""} ${clock(c.since, now)}.` : `Accepted ${clock(accepted ?? c.since, now)}, nobody asked for its merge.`;
        rows.push({
          ...base(f.name, item.id, item.id, c.since, owner, titleOf(item)), kind: "alarm", chip: words.chip, text: forgotten === null ? words.text : `${forgotten} · ${titleOf(item)}`,
          detail: `${since} ${told === null ? "No agent could be told." : `${told} Nobody acted.`}`,
          act: "broke", t3: false, link, pr, leave: [`${f.key} left`],
          // A forgotten merge keeps the push key of the merge row before it, so an update alone pushes nobody again.
          push: forgotten === null || pr === null
            ? { key: keyOf(a.reason, f, item.id, c.since), item: f.name, subject: item.id, title: words.short, head: titleOf(item), tag: words.tag, priority: PRIORITY_HIGH }
            : { key: `${item.id}|Waiting|review|#${pr.number}`, item: f.name, subject: item.id, title: forgotten, head: titleOf(item), tag: words.tag, priority: "default" },
        });
      }
    } else if (!left && !early) {
      const last = c.told.pm !== undefined ? "pm" : c.told.coordinator !== undefined ? "coordinator" : null;
      const next = c.next !== null && Date.parse(c.next.at) > now.getTime() ? c.next : null;
      withAgents.push({
        row: true, name: f.name, handle: f.name, owner, who: titleOf(item), act: "broke", asker: null, escalated: null, t3: false, rank: "none", blocks: [], since: c.since, age: age(c.since, now),
        text: `${item.id} ${titleOf(item)}: ${words.short.charAt(0).toLowerCase()}${words.short.slice(1)}`,
        line: [
          turnSpan(Math.max(0, now.getTime() - Date.parse(c.since))),
          ...(last === null ? [] : [`${ROLE_WORDS[last]} was told at ${clock(c.told[last] ?? "", now)}`]),
          next === null ? `to you at ${clock(c.userAt, now)}` : `${ROLE_WORDS[next.role]} is ${last === null ? "told" : "next,"} at ${clock(next.at, now)}`,
        ].join(" · "),
      });
    }
  }

  for (const p of pauses.values()) {
    if (p.leave.length === 0) {
      continue;
    }
    const name = pauseRowName(p.key);
    const owner = sharedOwner(p.braids, p.provider, byId, tags);
    if (p.user) {
      const told = toldWords(p.climb, now);
      rows.push({
        ...base(name, p.braids.join(", "), p.braids.join(", "), p.since, owner, p.provider), kind: "alarm", chip: "pause", text: p.text, detail: `Since ${clock(p.since, now)}. ${told === null ? "No agent could be told." : `${told} Nobody acted.`}`,
        act: "broke", t3: false, link: owner.braid === null ? null : threadOf({ id: owner.braid, card: byId.get(owner.braid) as BraidCard, strand: null }), pr: null, leave: p.leave, braids: p.braids,
        push: { key: p.key, item: name, subject: p.provider, title: "pause failed", head: p.braids.join(", "), tag: "x", priority: PRIORITY_HIGH },
      });
    } else {
      withAgents.push({
        row: true, name, handle: name, owner, who: p.provider, act: "broke", asker: null, escalated: null, t3: false, rank: "none", blocks: [], since: p.since, age: age(p.since, now),
        text: `${p.braids.join(", ")} ${p.provider}: pause failed`, line: `${turnSpan(Math.max(0, now.getTime() - Date.parse(p.since)))} · to you at ${clock(p.climb.userAt, now)}`,
      });
    }
  }

  rows.push(...limitRows(cards, tags, sig, base), ...t3Rows(cards, t3, sig, base, ownerOf));

  const order: Readonly<Record<RowKind, number>> = { t3: 0, alarm: 1, limit: 2, pm: 3 };
  rows.sort((a, b) => order[a.kind] - order[b.kind] || a.since.localeCompare(b.since) || a.name.localeCompare(b.name));
  withAgents.sort((a, b) => b.since.localeCompare(a.since) || a.name.localeCompare(b.name));
  const unsure = t3.status.state !== "ok" ? [] : unsureOf(cards, tags, t3, sig);
  return { rows, withAgents, unsure };
}

/** The row name of a failed pause, from its pause's key. */
const pauseRowName = (key: string): string => `pause-${key.slice(key.indexOf(":") + 1).replace(/:failed$/, "").replace(/[^A-Za-z0-9_-]/g, "-")}`;

/** The braids whose agents T3 can't say now, and what else stands on them: their pause's row and their programme's PM. */
function unsureOf(cards: readonly BraidCard[], tags: ReadonlyMap<string, string>, t3: T3, sig: Signals): string[] {
  const braids = cards.filter((c) => !finished(c.status) && agentsOf(c.id, sig, t3) === undefined).map((c) => c.id);
  const more = braids.flatMap((id) => {
    const p = sig.pauses?.get(id);
    const slug = tags.get(id);
    return [...(p === undefined ? [] : [pauseRowName(`${pauseKey(p)}:failed`)]), ...(slug === undefined ? [] : [`pm/${slug}`])];
  });
  return [...new Set([...braids, ...more])];
}

/** Whom a row over several braids belongs to, so the filters keep it: the programme they all share, and the braid when it is one. */
function sharedOwner(braids: readonly string[], title: string, byId: ReadonlyMap<string, BraidCard>, tags: ReadonlyMap<string, string>): Owner {
  const slugs = new Set(braids.map((b) => tags.get(b) ?? null));
  const only = braids.length === 1 ? (byId.get(braids[0] ?? "") ?? null) : null;
  return { programme: slugs.size === 1 ? ([...slugs][0] ?? null) : null, braid: only?.id ?? null, title: only?.title ?? title };
}

type Base = (name: string, id: string, ref: string, since: string, owner: Owner, who: string) => Pick<PanelRow, "row" | "name" | "code" | "handle" | "id" | "ref" | "since" | "age" | "owner" | "who" | "asker" | "escalated" | "blocks" | "rank">;

/** One row per provider whose weekly limit is used up: only the user can move its roles. */
function limitRows(cards: readonly BraidCard[], tags: ReadonlyMap<string, string>, sig: Signals, base: Base): PanelRow[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const weekly = [...(sig.pauses?.values() ?? [])].filter((p) => {
    const card = byId.get(p.braid);
    // Whatever its replies were: a pause that didn't reach everyone has its own row, and only the user can move the roles.
    return card !== undefined && !finished(card.status) && p.by === "board" && reasonOf(p) === "limit" && weeklyPause(p) && (p.resumeAt === null || Date.parse(p.resumeAt) > sig.now.getTime());
  });
  return [...new Set(weekly.map((p) => p.provider ?? "the provider"))].sort().map((provider): PanelRow => {
    const mine = weekly.filter((p) => (p.provider ?? "the provider") === provider).sort((a, b) => a.at.localeCompare(b.at));
    const first = mine[0] as (typeof mine)[number];
    const name = `limit-${provider.replace(/[^A-Za-z0-9_-]/g, "-")}`;
    const resets = first.resetsAt ?? first.resumeAt;
    const braids = mine.map((p) => p.braid).sort();
    return {
      ...base(name, provider, provider, first.at, sharedOwner(braids, provider, byId, tags), provider), kind: "limit", chip: "limit", text: "Weekly limit used up",
      detail: `Only you can move the roles. Resets ${resets === null ? "at the reset" : clock(resets, sig.now)}. Its braids are in Held: ${braids.join(", ")}.`, act: "broke", t3: false, link: null, pr: null, leave: [], braids,
      // Two weekly windows of a provider are one row: every window's key is its key, so it isn't pushed again when the first leaves.
      push: { key: `${pauseKey(first)}:weekly`, also: [...new Set(mine.map((p) => `${pauseKey(p)}:weekly`))].filter((k) => k !== `${pauseKey(first)}:weekly`), item: name, subject: provider, title: "weekly limit", head: braids.join(", "), tag: "scales", priority: PRIORITY_HIGH },
    };
  });
}

/** The threads that wait in T3 now, by thread id. */
export function t3Waits(t3: T3): ReadonlyMap<string, { readonly item: string; readonly role: string }> {
  const waiting = new Map<string, { item: string; role: string }>();
  for (const [thread, w] of t3.waiting ?? []) {
    waiting.set(thread, { item: w.item, role: w.role });
  }
  for (const [item, threads] of t3.threads) {
    for (const t of threads) {
      if (t.pending > 0 && !waiting.has(t.id)) {
        waiting.set(t.id, { item, role: t.role });
      }
    }
  }
  return waiting;
}

/** A thread that waits in T3 and has no request yet: only the user can answer it there. */
function t3Rows(cards: readonly BraidCard[], t3: T3, sig: Signals, base: Base, ownerOf: (i: Item) => Owner): PanelRow[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const waiting = t3Waits(t3);
  const asked = new Set(openItemRequests(sig).filter((r) => isT3Request(r)).map((r) => r.thread));
  return [...waiting].flatMap(([thread, w]): PanelRow[] => {
    const item = asked.has(thread) ? null : itemOf(byId, w.item);
    if (item === null || finished(item.card.status)) {
      return [];
    }
    const name = alarmName(w.item, `t3-${thread}`);
    return [{
      ...base(name, w.item, w.item, sig.waitSeen?.(thread) ?? sig.now.toISOString(), ownerOf(item), `${w.role} of ${titleOf(item)}`), kind: "t3", chip: "t3", text: `A ${w.role} waits for you in T3`, detail: "Waiting for your answer or a permission. Only you can give it.",
      act: "do", t3: true, rank: "t3", link: linkOfThread(t3, thread), pr: null, leave: [],
      push: { key: `${w.item}|Waiting|question|${thread}`, item: name, subject: w.item, title: "Waits in T3", head: titleOf(item), tag: "question", priority: PRIORITY_HIGH, settle: true },
    }];
  });
}
