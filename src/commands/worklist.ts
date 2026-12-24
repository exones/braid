// `braid worklist` (0196/B, docs/cli.md "The worklist"): a PM's or coordinator's thread reads the agents' messages the board took from
// its queue (src/board/worklist.ts) and marks what it dealt with. What it is shown and the note that it looked are one step under the
// file's lock, so what opens after a look is told by a message of its own.
import { factsIn, holdsOf, programmeHold } from "../braids/holds.js";
import { readablePauses } from "../braids/pauses.js";
import { planRuns } from "../braids/sprinters.js";
import { readPlansSync } from "../board/plans.js";
import { inState, messagesIn, openNews, parseThreshold, readThreshold, thresholdFile, worklistStore, writeThreshold, type Entry, type Worklist, type WorklistStore } from "../board/worklist.js";
import { stable } from "../usage/t3db.js";
import { parse } from "./args.js";
import { hostThread, threadOf } from "./requests.js";
import { UsageError } from "./usage-error.js";

const USAGE = "usage: braid worklist [<id>...] [--all] [--thread <id>] | braid worklist done <id>... [--thread <id>] | braid worklist threshold [<n>|off]";
/** The texts of one answer stop at about this many characters: a longer answer is cut by the agent's own tools, and what is cut is lost. */
const TEXT_LIMIT = 24_000;

export interface WorklistOptions {
  readonly home?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly now?: () => Date;
  readonly store?: WorklistStore;
  /** Whether the thread's braid or programme is held; null: it can't be read. */
  readonly held?: (root: string, who: NonNullable<Worklist["who"]>, now: Date) => boolean | null;
}

const pad = (n: number): string => String(n).padStart(2, "0");
/** Local time to the second, always with the date. */
const stamp = (at: Date): string => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`;
const when = (iso: string): string => (Number.isNaN(Date.parse(iso)) ? iso : stamp(new Date(iso)));
const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;
/** How much of a shortened message's first line is shown. */
const HEAD_LIMIT = 160;
const headOf = (text: string): string => {
  const line = text.trimStart().split(/\r?\n/, 1)[0] ?? "";
  return line.length > HEAD_LIMIT ? `${line.slice(0, HEAD_LIMIT)}…` : line;
};
const time = (e: Entry): number => Date.parse(e.sent) || 0;

function heldNow(root: string, who: NonNullable<Worklist["who"]>, now: Date): boolean | null {
  try {
    const pauses = readablePauses(root);
    const plans = readPlansSync(root);
    if (who.role === "coordinator") {
      return holdsOf(pauses, plans, now, factsIn(root, [who.who])).has(who.who);
    }
    const facts = factsIn(root, []);
    return facts.all !== null || programmeHold(who.who, pauses, plans, facts, now) !== null;
  } catch {
    return null;
  }
}

/** The running programme this thread is the PM of; null when none, or the plans can't be read. */
export function programmeOfPm(root: string, thread: string): string | null {
  try {
    return readPlansSync(root).find((r) => planRuns(r.plan) && r.plan.thread !== null && stable(r.plan.thread) === stable(thread))?.slug ?? null;
  } catch {
    return null;
  }
}

/** The entries by braid, the braid with the newest message first, each braid's newest first. */
function byBraid(entries: readonly Entry[]): [string, Entry[]][] {
  const groups = new Map<string, Entry[]>();
  for (const e of [...entries].sort((a, b) => time(b) - time(a))) {
    const key = e.braid ?? "";
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups];
}

function listText(list: Worklist, shown: readonly Entry[], all: boolean): string[] {
  const groups = byBraid(shown.filter((e) => e.news === null));
  const news = shown.filter((e) => e.news !== null).sort((a, b) => time(b) - time(a));
  // The newest of each braid has its text first; the older ones share what is left.
  const full = new Set<string>();
  let left = TEXT_LIMIT;
  for (const e of [...groups.flatMap(([, g]) => g.slice(0, 1)), ...groups.flatMap(([, g]) => g.slice(1)), ...news]) {
    if (e.text.length <= left) {
      full.add(e.run);
      left -= e.text.length;
    }
  }
  const by = (e: Entry): string => (e.thread === null ? "" : ` by ${e.thread}`);
  const textOf = (e: Entry): string => (full.has(e.run) ? e.text.trimEnd().replace(/^/gm, "    ") : `    ${headOf(e.text)}\n    (shortened, ${e.text.length} characters; the whole text: braid worklist ${e.id})`);
  const lines: string[] = [];
  for (const [braid, group] of groups) {
    lines.push("", braid === "" ? "No braid named" : `Braid ${braid}`);
    // "Older" is said of a known braid only: messages that name none may be about different things.
    group.forEach((e, i) => {
      const marks = [...(i > 0 && braid !== "" ? ["older"] : []), ...(all ? [e.state === "taking" ? "on its way" : e.state] : []), ...(e.restored ? ["restored, may be done"] : [])];
      lines.push(`[${e.id}] ${marks.map((m) => `${m}, `).join("")}sent ${when(e.sent)}${by(e)}`);
      lines.push(textOf(e));
    });
  }
  if (news.length > 0) {
    lines.push("", "News (needs no answer)");
    for (const e of news) {
      lines.push(`[${e.id}] ${all ? `${e.state}, ` : ""}${e.braid === null ? "" : `braid ${e.braid}, `}sent ${when(e.sent)}${by(e)}`, textOf(e));
    }
  }
  if (list.broken.length > 0) {
    lines.push("", `${count(list.broken.length, "line")} of the file can't be read and ${list.broken.length === 1 ? "is" : "are"} skipped (${list.broken.join(", ")}); the board writes again what it took from the queue.`);
  }
  return lines;
}

/** The entries with these ids (the printed ones or T3's run ids); an unknown or ambiguous one is refused, and nothing changes. */
function pick(list: Worklist, ids: readonly string[]): Entry[] {
  const all = [...list.entries.values()];
  return ids.map((id) => {
    const found = all.filter((e) => e.id === id || e.run === id);
    const [e] = found;
    if (e === undefined || found.length > 1) {
      throw new UsageError(`braid worklist: ${e === undefined ? "no entry" : "more than one entry"} ${id} in this thread's worklist; nothing changed`);
    }
    if (e.state === "taking") {
      throw new UsageError(`braid worklist: ${id} is still on its way from the queue; run braid worklist again. Nothing changed`);
    }
    return e;
  });
}

function thresholdCommand(words: readonly string[], home: string): string {
  const [word, ...rest] = words;
  const say = (): string => {
    const t = readThreshold(home);
    if (t.source === "damaged") {
      return `The worklist is off: ${thresholdFile(home)} can't be read. Set it again: braid worklist threshold <n>|off\n`;
    }
    return `${t.limit === null ? "The worklist is off: the board moves no message" : `The board moves the agents' messages of a PM's or coordinator's thread to its worklist when more than ${t.limit} wait`} (${t.source === "default" ? "the default" : "worklist.json"}, for every project on this machine)\n`;
  };
  if (word === undefined) {
    return say();
  }
  const limit = parseThreshold(word);
  if (limit === undefined || rest.length > 0) {
    throw new UsageError("braid worklist threshold: give a whole number from 1 to 1000, or off");
  }
  writeThreshold(limit, home);
  return say();
}

export function worklistCommand(root: string, args: readonly string[], o: WorklistOptions = {}): string {
  const { positionals, values } = parse("braid worklist", args, { thread: { type: "string" }, all: { type: "boolean" } });
  const store = o.store ?? worklistStore(o.home === undefined ? {} : { home: o.home });
  const all = values["all"] === true;
  const [sub, ...words] = positionals;
  if (sub === "threshold") {
    if (all || values["thread"] !== undefined) {
      throw new UsageError(USAGE);
    }
    return thresholdCommand(words, store.home);
  }
  const host = hostThread(o.env === undefined ? {} : { env: o.env });
  const thread = values["thread"] === undefined ? host : threadOf(values);
  if (thread === null) {
    throw new UsageError(`braid worklist needs --thread <id> outside a T3 thread. ${USAGE}`);
  }
  const now = (o.now ?? (() => new Date()))();
  const at = now.toISOString();
  if (sub === "done") {
    if (words.length === 0 || all) {
      throw new UsageError(USAGE);
    }
    // Nothing to look in: no file is made for a wrong thread.
    pick(store.read(thread), words);
    let marked = 0;
    const list = store.changeNow(thread, (had) => {
      const open = [...new Map(pick(had, words).filter((e) => e.state !== "done").map((e) => [e.run, e])).values()];
      marked = open.length;
      return open.map((e) => ({ kind: "state", run: e.run, state: "done", at }));
    });
    const news = openNews(list).length;
    return `${count(marked, "entry").replace("entrys", "entries")} marked done; ${messagesIn(list, "open").length} still open${news === 0 ? "" : `, ${news} news`}\n`;
  }
  const first = store.read(thread);
  if (positionals.length > 0) {
    return `${pick(first, positionals).map((e) => `[${e.id}] ${e.state}${e.braid === null ? "" : `, braid ${e.braid}`}, sent ${when(e.sent)}\n${e.text.trimEnd()}\n`).join("\n")}`;
  }
  // Only the thread's own agent has seen the list: a look from elsewhere leaves the board's messages to it as they are.
  const own = host !== null && stable(host) === stable(thread);
  let list = first;
  if (own && inState(first, "open").length > 0) {
    // What is shown is what the file held right before the note, under one lock.
    store.changeNow(thread, (had) => {
      list = had;
      return [{ kind: "seen", at }];
    });
  }
  const open = messagesIn(list, "open");
  const news = openNews(list);
  const taking = inState(list, "taking").length;
  const taken = new Map<string, number>();
  for (const e of open.filter((x) => !x.restored)) {
    taken.set(e.taken, (taken.get(e.taken) ?? 0) + 1);
  }
  // A list that holds only news has no note of the board's to say whose it is.
  const slug = list.who === null && news.length > 0 ? programmeOfPm(root, thread) : null;
  const who = list.who ?? (slug === null ? null : { role: "pm" as const, who: slug });
  const held = who === null ? false : (o.held ?? heldNow)(root, who, now);
  const lines = [
    `${stamp(now)}: ${open.length} open${news.length === 0 ? "" : `, ${news.length} news`}`,
    ...(taken.size === 0 ? [] : [`Taken from the queue: ${[...taken].sort(([a], [b]) => a.localeCompare(b)).map(([t, n]) => `${n} at ${when(t)}`).join(", ")}`]),
    ...(held === true ? ["This thread is held: read and note, act on nothing until Go."] : held === null ? ["Whether this thread is held can't be read: check before you act."] : []),
    ...(taking === 0 ? [] : [`${taking} more ${taking === 1 ? "is" : "are"} on ${taking === 1 ? "its" : "their"} way: run it once more.`]),
    ...(open.length === 0 ? [] : ["First look for a hold or a Go in all of it, the older and the shortened ones too, and follow the newest before you handle anything else."]),
    ...listText(list, all ? [...list.entries.values()] : [...open, ...news], all),
    ...(open.length === 0 && news.length === 0 ? [] : ["", "Then the newest state per braid first: an older message never overrules a newer one. Mark what you dealt with: braid worklist done <ids>"]),
  ];
  return `${lines.join("\n")}\n`;
}
