// The event, message and limit metrics of 0132/E: communication between agents, flow times, hand-off effect, burn rate. Each
// says "no data: <reason>" when its table has no rows for the range (the events table is filled only by a braid that has the
// 0132/D hooks installed; a period before that has none).
import type { DatabaseSync } from "node:sqlite";
import { claimsOf, threadsOf, type Threads } from "./claims.js";
import { dataFingerprint } from "./fingerprint.js";
import { mergedInRange, withProgrammes } from "./metrics-items.js";
import { DEFAULT_PRICE, effectiveOf, loadPrices, priceFor, projectOf, type GroupName } from "./stats.js";
import { median, type Cell, type Ctx, type Metric, type MetricRow } from "./metrics.js";

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
const WEEK_MS = 7 * 86_400_000;

interface MessageRow {
  readonly id: number;
  readonly at: number;
  readonly project: string | null;
  readonly braid: string | null;
  readonly strand: string | null;
  readonly sender_role: string | null;
  readonly sender_thread: string | null;
  readonly receiver_role: string | null;
  readonly receiver_thread: string | null;
  readonly kind: string | null;
  readonly woken_calls: number | null;
}

/**
 * The messages of the range and what each woke (`claimsOf`): a message whose run was not read has no cost (`known` false),
 * which is not a cost of zero. A thread with two rows is one thread with one programme.
 */
function wakes(db: DatabaseSync, ctx: Ctx): { row: MessageRow; known: boolean; calls: number; effective: number }[] {
  const where = ["at >= ?", "at < ?"];
  const args: (string | number)[] = [ctx.q.since.getTime(), ctx.q.until.getTime()];
  if (ctx.q.project !== undefined) {
    where.push("project = ?");
    args.push(ctx.q.project);
  }
  const threads = threadsOf(db);
  const programme = (thread: string | null): string | null => threads.programmeOf(threads.keyOf(thread));
  const rows = (
    db.prepare(`SELECT id, at, project, braid, strand, sender_role, sender_thread, receiver_role, receiver_thread, kind, woken_calls FROM messages WHERE ${where.join(" AND ")} ORDER BY at, id`).all(...args) as unknown as MessageRow[]
  ).filter((m) => ctx.q.programme === undefined || programme(m.receiver_thread) === ctx.q.programme || programme(m.sender_thread) === ctx.q.programme);
  const claims = claimsOf(db, ctx.q, threads);
  return rows.map((row) => ({ row, known: row.woken_calls !== null && !claims.lost.has(row.id), ...(claims.byMessage.get(row.id) ?? { calls: 0, effective: 0 }) }));
}

const dayOf = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** `grouping` for rows that carry their own braid and project: messages and request rows. */
function itemNames(by: Ctx["by"], rows: readonly { readonly braid: string | null; readonly project: string | null }[]): { of(r: { readonly braid: string | null; readonly project: string | null }, base: string): string; name(id: string): GroupName } {
  const projects = new Set(rows.filter((r) => r.braid !== null).map(projectOf));
  const only = projects.size === 1 ? [...projects][0] : undefined;
  const items = by === "braid" || by === "strand";
  return {
    of: (r, base) => (projects.size > 1 && r.braid !== null ? `${projectOf(r)}\u0001${base}` : base),
    name: (id) => {
      const at = id.indexOf("\u0001");
      if (at >= 0) {
        return { key: id.slice(at + 1), label: `${id.slice(0, at)} ${id.slice(at + 1)}`, project: id.slice(0, at) };
      }
      return items && only !== undefined && id !== "none" ? { key: id, project: only } : { key: id };
    },
  };
}

/** Messages and wake cost per role pair (or per braid, strand, day, receiving thread with --by). */
export function communication(ctx: Ctx): Metric {
  const name = "communication";
  const title = "Communication between agents (messages and wake cost)";
  const how = "one row per message between agent threads; wake cost = effective usage of the receiver's calls in the run the message woke, each call counted once, under the newest message sent before it; a board question and the message that carried it count as two when both are stored";
  const ms = wakes(ctx.db, ctx);
  if (ms.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no messages in this range (the messages table is filled by `braid trace collect`)" };
  }
  const items = itemNames(ctx.by, ms.map((m) => m.row));
  const key = (m: MessageRow): string => {
    switch (ctx.by) {
      case "braid":
        return items.of(m, m.braid ?? "none");
      case "strand":
        return items.of(m, m.braid === null ? "none" : m.strand === null || m.strand === "" ? m.braid : `${m.braid}/${m.strand}`);
      case "day":
        return dayOf(m.at);
      case "thread":
        return m.receiver_thread ?? "unknown";
      default:
        return `${m.sender_role ?? "unknown"} -> ${m.receiver_role ?? "unknown"}`;
    }
  };
  const groups = new Map<string, { n: number; known: number; calls: number; effective: number }>();
  for (const { row, known, calls, effective } of ms) {
    const g = groups.get(key(row)) ?? { n: 0, known: 0, calls: 0, effective: 0 };
    g.n += 1;
    g.known += known ? 1 : 0;
    g.calls += calls;
    g.effective += effective;
    groups.set(key(row), g);
  }
  const rows: MetricRow[] = [...groups]
    .sort(ctx.by === "day" ? (a, b) => a[0].localeCompare(b[0]) : (a, b) => b[1].effective - a[1].effective)
    .map(([id, g]): MetricRow => g.known === 0 ? { ...items.name(id), values: { messages: g.n, calls: null, effective: null, perMessage: null }, note: "no data: the run each message woke is unknown (no receiver thread)" } : { ...items.name(id), values: { messages: g.n, calls: g.calls, effective: g.effective, perMessage: g.effective / g.known }, ...(g.known < g.n ? { note: `wake cost known for ${g.known} of ${g.n} messages; per message is over those` } : {}) });
  return {
    name,
    title,
    how,
    note: null,
    columns: [
      { id: "messages", label: "messages", kind: "int" },
      { id: "calls", label: "woken calls", kind: "int" },
      { id: "effective", label: "wake cost", kind: "usage" },
      { id: "perMessage", label: "per message", kind: "usage" },
    ],
    rows,
  };
}

let kept: { readonly key: string; readonly value: Threads } | null = null;

/** `threadsOf`, kept until the database file changes, as `weeklyAllowanceKept` is: it reads every thread (a tenth of a second on a large trace) and the page asks on every request. */
function threadsKept(db: DatabaseSync): Threads {
  const key = dataFingerprint(db);
  if (key !== null && kept?.key === key) {
    return kept.value;
  }
  const value = threadsOf(db);
  kept = key === null ? null : { key, value };
  return value;
}

/** What the paperwork figure counts, in the words `braid stats` and the page's tile both print. */
export const PAPERWORK_COUNTS = "messages between the PM and the coordinators sent through T3, also one that tells of a board question or answer (the board's own record of it isn't counted); it doesn't judge whether a message was needed";

/**
 * Messages between the PM and the coordinators per merged strand (0201/I), for the range, and by programme. A message counts for
 * the programme and project of its coordinator, whose strands it is divided by, so each counts once. Only channel `t3`: the
 * `request` rows are the board's own records, and the message that carries one is stored as a `t3` row too. With `totalOnly` and
 * no filter only the row "all" is made: a message's programme needn't be told then.
 */
export function paperwork(ctx: Ctx): Metric {
  const name = "paperwork";
  const title = "Messages between the PM and the coordinators per merged strand";
  const how = `${PAPERWORK_COUNTS}; over the strands merged in the range; a message counts for its coordinator's programme`;
  const warnings = ctx.itemNotes === undefined || ctx.itemNotes.length === 0 ? {} : { warnings: ctx.itemNotes };
  const none = (note: string): Metric => ({ name, title, how, columns: [], rows: [], note, ...warnings });
  if (ctx.items === null) {
    return none(ctx.itemsNote);
  }
  const range = [ctx.q.since.getTime(), ctx.q.until.getTime()];
  if (ctx.db.prepare("SELECT 1 FROM messages WHERE channel = 't3' AND at >= ? AND at < ? LIMIT 1").get(...(range as [number, number])) === undefined) {
    return none("no T3 messages in this range (the messages table is filled by `braid trace collect`)");
  }
  // `NOT INDEXED`: the range is most of the table, which a scan reads several times faster than the index on `at`.
  const sent = ctx.db
    .prepare(
      `SELECT project, CASE sender_role WHEN 'coordinator' THEN sender_thread ELSE receiver_thread END AS coordinator, COUNT(*) AS n FROM messages NOT INDEXED
       WHERE channel = 't3' AND at >= ? AND at < ? AND ((sender_role = 'pm' AND receiver_role = 'coordinator') OR (sender_role = 'coordinator' AND receiver_role = 'pm')) GROUP BY 1, 2`,
    )
    .all(...(range as [number, number])) as unknown as { project: string | null; coordinator: string | null; n: number }[];
  const merged = mergedInRange(ctx.q, ctx.items);
  // Programme (null: none) to its counts.
  const counts = new Map<string | null, { messages: number; strands: number }>();
  const total = { messages: 0, strands: 0 };
  const add = (project: string | null | undefined, programme: string | null, what: "messages" | "strands", n = 1): void => {
    if ((ctx.q.project !== undefined && project !== undefined && project !== ctx.q.project) || (ctx.q.programme !== undefined && programme !== ctx.q.programme)) {
      return;
    }
    const g = counts.get(programme) ?? { messages: 0, strands: 0 };
    g[what] += n;
    total[what] += n;
    counts.set(programme, g);
  };
  // Telling each programme apart reads every thread, a tenth of a second on a large trace.
  const byProgramme = ctx.totalOnly !== true || ctx.q.programme !== undefined || ctx.q.project !== undefined;
  if (byProgramme) {
    const threads = threadsKept(ctx.db);
    for (const m of sent) {
      const key = threads.keyOf(m.coordinator);
      add(threads.projectOf(key) ?? m.project, threads.programmeOf(key), "messages", m.n);
    }
    for (const i of withProgrammes(ctx.db, merged, ctx.items)) {
      add(i.project, i.programme ?? null, "strands");
    }
  } else {
    total.messages = sum(sent.map((m) => m.n));
    total.strands = merged.length;
  }
  const row = (key: string, g: { messages: number; strands: number }): MetricRow =>
    g.strands > 0 ? { key, values: { ...g, perStrand: g.messages / g.strands } } : { key, values: { ...g, perStrand: null }, note: "no data: no strand merged in this range" };
  const by = !byProgramme || ctx.q.programme !== undefined ? [] : [...counts].sort((a, b) => (a[0] === null ? 1 : b[0] === null ? -1 : a[0].localeCompare(b[0])));
  return {
    name,
    title,
    how,
    note: null,
    ...warnings,
    columns: [
      { id: "messages", label: "messages", kind: "int" },
      { id: "strands", label: "merged strands", kind: "int" },
      { id: "perStrand", label: "per strand", kind: "text" },
    ],
    rows: [row("all", total), ...by.map(([programme, g]) => row(programme ?? "no programme", g))],
  };
}

interface EventRow {
  readonly at: number;
  readonly project: string | null;
  readonly braid: string | null;
  readonly strand: string | null;
  readonly kind: string;
  readonly actor_thread: string | null;
  readonly duration_ms: number | null;
}

/** The events of the given kinds in the range (plus `extend` after it, for a pair that closes later), oldest first. */
function events(db: DatabaseSync, ctx: Ctx, kinds: readonly string[], extend = 0): EventRow[] {
  const where = [`kind IN (${kinds.map(() => "?").join(",")})`, "at >= ?", "at < ?"];
  const args: (string | number)[] = [...kinds, ctx.q.since.getTime(), ctx.q.until.getTime() + extend];
  if (ctx.q.project !== undefined) {
    where.push("project = ?");
    args.push(ctx.q.project);
  }
  if (ctx.q.programme !== undefined) {
    where.push("programme = ?");
    args.push(ctx.q.programme);
  }
  return db.prepare(`SELECT at, project, braid, strand, kind, actor_thread, duration_ms FROM events WHERE ${where.join(" AND ")} ORDER BY at, id`).all(...args) as unknown as EventRow[];
}

/** The PM's request rows of the range: its answers, and its forwards to the user (a request put to the user). */
function pmRequestRows(db: DatabaseSync, ctx: Ctx): { at: number; project: string | null; braid: string | null; kind: "answer" | "forward" }[] {
  const where = ["m.channel = 'request'", "m.sender_role = 'pm'", "m.at >= ?", "m.at < ?", "(m.kind = 'answer' OR (m.kind = 'ask' AND m.receiver_role = 'user'))"];
  const args: (string | number)[] = [ctx.q.since.getTime(), ctx.q.until.getTime()];
  if (ctx.q.project !== undefined) {
    where.push("m.project = ?");
    args.push(ctx.q.project);
  }
  if (ctx.q.programme !== undefined) {
    where.push("(r.programme = ? OR s.programme = ?)");
    args.push(ctx.q.programme, ctx.q.programme);
  }
  const rows = db
    .prepare(`SELECT m.at, m.project, m.braid, m.kind FROM messages m LEFT JOIN threads r ON r.thread = m.receiver_thread LEFT JOIN threads s ON s.thread = m.sender_thread WHERE ${where.join(" AND ")}`)
    .all(...args) as unknown as { at: number; project: string | null; braid: string | null; kind: string }[];
  return rows.map((r) => ({ at: r.at, project: r.project, braid: r.braid, kind: r.kind === "answer" ? "answer" : "forward" }));
}

/** PM answers against forwards to the user: from the request rows of `messages` (they also cover the days before the events existed), else from the `answer` and `forward` events. */
export function answersAndForwards(ctx: Ctx): Metric {
  const name = "answers";
  const title = "PM answers against forwards to the user";
  const how = "the PM's request rows in messages (an answer; a request forwarded to the user), else the answer and forward events; share = forwards over answers + forwards";
  const fromMessages = pmRequestRows(ctx.db, ctx);
  const evs = fromMessages.length > 0 ? fromMessages : events(ctx.db, ctx, ["answer", "forward"]);
  if (evs.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no PM answer or forward in this range (neither request messages nor answer and forward events)" };
  }
  const groups = new Map<string, { answers: number; forwards: number }>();
  const items = itemNames(ctx.by, evs);
  for (const e of evs) {
    const key = ctx.by === "braid" ? items.of(e, e.braid ?? "none") : ctx.by === "day" ? dayOf(e.at) : "all";
    const g = groups.get(key) ?? { answers: 0, forwards: 0 };
    g[e.kind === "answer" ? "answers" : "forwards"] += 1;
    groups.set(key, g);
  }
  const rows: MetricRow[] = [...groups].map(([id, g]) => ({ ...items.name(id), values: { answers: g.answers, forwards: g.forwards, share: g.answers + g.forwards > 0 ? g.forwards / (g.answers + g.forwards) : null } }));
  return {
    name,
    title,
    how,
    note: null,
    columns: [
      { id: "answers", label: "answers", kind: "int" },
      { id: "forwards", label: "forwards", kind: "int" },
      { id: "share", label: "forwarded", kind: "share" },
    ],
    rows,
  };
}

const stat = (xs: readonly number[]): Record<string, Cell> => ({ n: xs.length === 0 ? null : xs.length, median: median(xs), mean: xs.length === 0 ? null : sum(xs) / xs.length, total: xs.length === 0 ? null : sum(xs) });

/** The spans of pairs: each `open` event to the next `close` event of the same braid and strand (an unclosed one is left out). */
function pairs(evs: readonly EventRow[], open: string, close: string, until: number): { spans: number[]; unclosed: number } {
  const spans: number[] = [];
  let unclosed = 0;
  const same = (a: EventRow, b: EventRow): boolean => (a.project === b.project || a.project === null || b.project === null) && a.braid === b.braid && (a.strand === b.strand || b.strand === null || a.strand === null);
  evs.forEach((o, i) => {
    if (o.kind !== open || o.at >= until) {
      return;
    }
    const end = evs.slice(i + 1).find((e) => e.kind === close && same(o, e));
    if (end === undefined) {
      unclosed += 1;
    } else {
      spans.push(end.at - o.at);
    }
  });
  return { spans, unclosed };
}

const ms = (a: string | null, b: string | null): number | null => (a === null || b === null || !Number.isFinite(Date.parse(a)) || !Number.isFinite(Date.parse(b)) ? null : Date.parse(b) - Date.parse(a));

/** Flow times: launch to PR and PR to merge (item records), waiting on the user, CI wait and held time (events). */
export function flowTimes(ctx: Ctx): Metric {
  const name = "flow";
  const title = "Flow times";
  const how = "launch to PR and PR to merge: lifecycle and GitHub (as `braid times`), items whose PR opened or merged in the range; waiting on the user: ask to answer; CI wait: the ci-wait commands' durations; held: hold to resume (events, kept by a braid with the 0132/D hooks)";
  const since = ctx.q.since.getTime();
  const until = ctx.q.until.getTime();
  const within = (iso: string | null): boolean => iso !== null && Date.parse(iso) >= since && Date.parse(iso) < until;
  const rows: MetricRow[] = [];
  const inRange = (ctx.items ?? []).filter((i) => within(i.prOpened) || within(i.merged));
  const items = ctx.q.programme === undefined ? inRange : withProgrammes(ctx.db, inRange, ctx.items ?? []);
  const mine = items.filter((i) => (ctx.q.project === undefined || i.project === undefined || i.project === ctx.q.project) && (ctx.q.programme === undefined || i.programme === undefined || i.programme === ctx.q.programme));
  const line = (key: string, xs: readonly number[], why: string, extra = ""): void => {
    rows.push(xs.length === 0 ? { key, values: stat(xs), note: why.startsWith("no data") ? why : `no data: ${why}` } : { key, values: stat(xs), ...(extra === "" ? {} : { note: extra }) });
  };
  if (ctx.items === null) {
    rows.push({ key: "launch to PR", values: stat([]), note: ctx.itemsNote }, { key: "PR to merge", values: stat([]), note: ctx.itemsNote });
  } else {
    line("launch to PR", mine.filter((i) => within(i.prOpened)).flatMap((i) => ms(i.launched, i.prOpened) ?? []).filter((d) => d >= 0), "no item with a launch record opened a PR in this range");
    line("PR to merge", mine.filter((i) => within(i.merged)).flatMap((i) => ms(i.prOpened, i.merged) ?? []).filter((d) => d >= 0), "no PR merged in this range");
  }
  const none = "no such events in this range (recorded by a braid with the 0132/D hooks installed)";
  const evs = events(ctx.db, ctx, ["ask", "answer", "ci-wait", "hold", "resume"], 7 * 86_400_000);
  const ask = pairs(evs, "ask", "answer", until);
  line("waiting on the user", ask.spans, none, ask.unclosed > 0 ? `${ask.unclosed} ask${ask.unclosed === 1 ? "" : "s"} not answered yet are left out` : "");
  line("CI wait", evs.filter((e) => e.kind === "ci-wait" && e.at < until).flatMap((e) => e.duration_ms ?? []), none);
  const held = pairs(evs, "hold", "resume", until);
  line("held", held.spans, none, held.unclosed > 0 ? `${held.unclosed} hold${held.unclosed === 1 ? "" : "s"} not resumed yet are left out` : "");
  return {
    name,
    title,
    how,
    note: null,
    ...(ctx.itemNotes === undefined || ctx.itemNotes.length === 0 ? {} : { warnings: ctx.itemNotes }),
    columns: [
      { id: "n", label: "n", kind: "int" },
      { id: "median", label: "median", kind: "dur" },
      { id: "mean", label: "mean", kind: "dur" },
      { id: "total", label: "total", kind: "dur" },
    ],
    rows,
  };
}

const AROUND = 20;

/** Hand-off effect: the context and cost per call in the 20 calls before and after a reset (a fresh session or a compaction) of the thread. */
export function handoffEffect(ctx: Ctx): Metric {
  const name = "handoff";
  const title = "Hand-off effect (context and cost per call, before and after a reset)";
  const how = `the ${AROUND} per-call rows before and after each fresh-session or compaction event of its thread, pooled by kind; an event with no call on one side is counted but has nothing to compare`;
  const evs = events(ctx.db, ctx, ["fresh-session", "compaction"]).filter((e) => e.actor_thread !== null);
  if (evs.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no fresh-session or compaction event with a thread in this range" };
  }
  const prices = loadPrices(ctx.db);
  const side = (thread: string, at: number, before: boolean): { context: number; effective: number }[] =>
    (
      ctx.db
        .prepare(
          `SELECT at, model, context, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning FROM calls
           WHERE (thread = ? OR 'claude:' || session = ?) AND granularity = 'call' AND at ${before ? "<" : ">="} ? ORDER BY at ${before ? "DESC" : "ASC"} LIMIT ${AROUND}`,
        )
        .all(thread, thread, at) as unknown as { at: number; model: string | null; context: number; input: number; cache_read: number; cache_write_5m: number; cache_write_1h: number; output: number; reasoning: number }[]
    ).map((r) => ({ context: r.context, effective: effectiveOf(r, priceFor(prices, r.model, r.at) ?? DEFAULT_PRICE) }));
  const kinds = new Map<string, { events: number; compared: number; before: { context: number; effective: number }[]; after: { context: number; effective: number }[] }>();
  for (const e of evs) {
    const before = side(e.actor_thread as string, e.at, true);
    const after = side(e.actor_thread as string, e.at, false);
    const g = kinds.get(e.kind) ?? { events: 0, compared: 0, before: [], after: [] };
    g.events += 1;
    if (before.length > 0 && after.length > 0) {
      g.compared += 1;
      g.before.push(...before);
      g.after.push(...after);
    }
    kinds.set(e.kind, g);
  }
  const mean = (xs: readonly number[]): number | null => (xs.length === 0 ? null : sum(xs) / xs.length);
  const rows: MetricRow[] = [...kinds].map(([key, g]) => ({
    key,
    values: { events: g.events, compared: g.compared, ctxBefore: mean(g.before.map((x) => x.context)), ctxAfter: mean(g.after.map((x) => x.context)), costBefore: mean(g.before.map((x) => x.effective)), costAfter: mean(g.after.map((x) => x.effective)) },
    ...(g.compared === 0 ? { note: "no event has calls on both sides" } : {}),
  }));
  return {
    name,
    title,
    how,
    note: null,
    columns: [
      { id: "events", label: "events", kind: "int" },
      { id: "compared", label: "with both sides", kind: "int" },
      { id: "ctxBefore", label: "context before", kind: "usage" },
      { id: "ctxAfter", label: "context after", kind: "usage" },
      { id: "costBefore", label: "cost/call before", kind: "usage" },
      { id: "costAfter", label: "cost/call after", kind: "usage" },
    ],
    rows,
  };
}

/** Burn rate against the weekly pace: % used of each weekly window against the share of the week gone, from the latest snapshot at or before the range end. */
export function burnRate(ctx: Ctx): Metric {
  const name = "burn";
  const title = "Burn rate against the weekly pace";
  const how = "latest snapshot of each weekly window at or before the range end: % used over the share of the week elapsed at that snapshot (1.00x = exactly on pace); projection = % used / share elapsed, at the window's reset";
  const rows = ctx.db
    .prepare(
      `SELECT l.provider, l.window, l.at, l.used_pct, l.resets_at FROM limits l
       WHERE l.at = (SELECT MAX(at) FROM limits m WHERE m.provider = l.provider AND m.window = l.window AND m.at <= ?) AND l.used_pct IS NOT NULL
         AND (l.window LIKE 'seven_day%' OR (l.provider = 'codex' AND l.window = 'secondary')) GROUP BY l.provider, l.window ORDER BY l.provider, l.window`,
    )
    .all(ctx.q.until.getTime()) as unknown as { provider: string; window: string; at: number; used_pct: number; resets_at: number | null }[];
  if (rows.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no weekly-window limit snapshot at or before the range end (the board's collect takes them every 5 minutes)" };
  }
  const out: MetricRow[] = rows.map((r) => {
    const key = `${r.provider} ${r.window}`;
    if (r.resets_at === null) {
      return { key, values: { used: r.used_pct, elapsed: null, burn: null, projected: null, at: new Date(r.at).toISOString().slice(0, 16) }, note: "the snapshot has no reset time, so the elapsed share of the week is unknown" };
    }
    const elapsed = Math.min(1, Math.max(0, 1 - (r.resets_at - r.at) / WEEK_MS));
    const ok = elapsed >= 0.02;
    return {
      key,
      values: { used: r.used_pct, elapsed: elapsed * 100, burn: ok ? r.used_pct / 100 / elapsed : null, projected: ok ? r.used_pct / elapsed : null, at: new Date(r.at).toISOString().slice(0, 16) },
      ...(ok ? {} : { note: "less than 2% of the week has passed: too early for a rate" }),
    };
  });
  return {
    name,
    title,
    how,
    note: null,
    columns: [
      { id: "used", label: "% used", kind: "pct" },
      { id: "elapsed", label: "% of week gone", kind: "pct" },
      { id: "burn", label: "burn", kind: "ratio" },
      { id: "projected", label: "projected at reset", kind: "pct" },
      { id: "at", label: "snapshot (UTC)", kind: "text" },
    ],
    rows: out,
  };
}
