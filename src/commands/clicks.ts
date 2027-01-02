// The board's clicks that are saved first (0204/A): an answer, an acknowledgement, a dismissal, a changed answer (`answer`), a snooze and
// a bring-back (`snooze`). For each: what is checked before it is saved, how the list's runner (src/board/outgoing.ts) does it, and what
// the page shows until the record has it.
import type { Click, ClickKind, Outgoing } from "../board/outgoing.js";
import { withClosed, type ReadSignals } from "../board/signals.js";
import { saysSame } from "../board/sends.js";
import { tellSnoozes } from "../board/snoozetell.js";
import type { T3Runner } from "../board/t3.js";
import { checkPublicText } from "../braids/private-text.js";
import { cause, closedAs, closing, endings, handleOf, heard, loadRecordAsync, outcomeOf, owed, READERS, REASONS, requestAt, REQUESTS_BRANCH, type Request } from "../braids/requests.js";
import { untilWords } from "../braids/snooze.js";
import { UsageError } from "./usage-error.js";
import { boardEnding, refuseReply, telling, type BoardReply, type ClickRef } from "./requests.js";
import { refuseSnooze, snoozeAsk } from "./snooze.js";

/** What the page's `answer` asks: of which request, what, and for a change the time of the answer it changes. */
export interface AnswerAsk {
  readonly handle: string;
  readonly reply: BoardReply;
  readonly change: string | undefined;
}

/** The body of an `answer` action, checked: its shape, and private details in its text. */
export function answerAsk(root: string, body: unknown): AnswerAsk {
  const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const close = b["close"] === "ack" || b["close"] === "dismiss" ? b["close"] : null;
  const change = b["change"];
  if (change !== undefined && (typeof change !== "string" || Number.isNaN(Date.parse(change)))) {
    throw new UsageError("answer: change is the time of the answer the page showed (facts.closed.at)");
  }
  if (typeof b["handle"] !== "string" || b["handle"].trim() === "" || (close === null && typeof b["text"] !== "string")) {
    throw new UsageError("answer needs { handle, text } or { handle, close: ack|dismiss }: the request's name or code");
  }
  if (close === null) {
    // Before anything is read or written; the page keeps the typed text in its box and shows why.
    checkPublicText(root, REQUESTS_BRANCH, [["your answer", b["text"] as string]], undefined, undefined, true);
  }
  return { handle: b["handle"], reply: close === null ? { text: b["text"] as string } : { close }, change };
}

/** The code a name or code of the page means, by its form alone: every full name ends in its request's code. */
const codeOf = (handle: string): string => `q-${handle.trim().toLowerCase().split("-").at(-1) ?? ""}`;
const inSignals = (sig: ReadSignals | undefined, handle: string): Request | undefined =>
  [...(sig?.open ?? []), ...(sig?.programmes ?? []), ...(sig?.waits ?? []), ...(sig?.closed ?? [])].find((r) => r.code === codeOf(handle));
const onRecord = async (root: string, handle: string): Promise<Request | undefined> => (await loadRecordAsync(root)).requests.find((r) => r.code === codeOf(handle));

const WHO = { user: "the user", pm: "the PM", coordinator: "the coordinator", board: "the board" } as const;
const minute = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;

/** Why a reader that can be told still isn't; null when nobody is left: told, or kept from it on purpose or for good, which the record says. */
function untold(r: Request): string | null {
  for (const reader of READERS) {
    const due = owed(heard(r), reader);
    if (due !== null && (due.failed === null || cause(due.failed.reason) === REASONS.failed)) {
      return `the ${reader === "asker" ? "asking" : "PM's or coordinator's"} thread isn't told yet${due.failed === null ? "" : `: ${due.failed.reason}`}`;
    }
  }
  return null;
}

/**
 * `now`: records an answer and tells its agents, and returns once both were tried (`answerAction` with a click); `again`: sends what is
 * still owed to them.
 */
export function answerKind(root: string, now: (body: unknown, click: ClickRef) => Promise<{ readonly warning?: string | null }>, again: (r: Request) => Promise<unknown>): ClickKind {
  const ask = (body: unknown): AnswerAsk => answerAsk(root, body);
  const said = ({ reply }: AnswerAsk, r: Request | undefined): string => {
    if ("close" in reply) {
      return reply.close === "ack" ? "Acknowledged" : "Dismissed";
    }
    try {
      return (r === undefined ? undefined : boardEnding(reply)(r).text) ?? reply.text.trim();
    } catch {
      return reply.text.trim();
    }
  };
  return {
    checked: (body, _at, known) => {
      const a = ask(body);
      boardEnding(a.reply, a.change);
      // A change follows an answer that may itself be on its way; a first answer takes its place or is refused by the list (`again`).
      const r = inSignals(known(a.change !== undefined), a.handle);
      if (r !== undefined) {
        refuseReply(r, a.reply, a.change);
      }
      return { handle: a.handle.trim(), ...a.reply, ...(a.change === undefined ? {} : { change: a.change }) };
    },
    label: (body, good) => {
      const a = ask(body);
      const r = inSignals(good?.sig, a.handle);
      const of = r?.id ?? a.handle;
      return "close" in a.reply ? `${said(a, r)}: ${of}` : `${a.change === undefined ? "Answer" : "Changed answer"} to ${of}: ${said(a, r)}`;
    },
    key: (body) => codeOf(String(body["handle"])),
    name: (body) => String(body["handle"]),
    after: (body) => (typeof body["change"] === "string" ? body["change"] : null),
    again: (first) => `Answer: your answer of ${minute(first.at)} is still going out; change that one instead of answering again; nothing changed`,
    record: async (c) => (await now(c.body, c)).warning ?? null,
    moot: async (c) => {
      const a = ask(c.body);
      const r = await onRecord(root, a.handle);
      const last = r === undefined ? null : closing(r);
      if (r === undefined || last === null) {
        return false;
      }
      const closed = { by: last.by === "user" ? ("user" as const) : ("pm" as const), answer: last.text ?? "", outcome: outcomeOf(r) };
      // `said` has a letter's option with it, as the record would.
      return "close" in a.reply ? saysSame(closed, a.reply.close, []) : saysSame(closed, "text", [a.reply.text, said(a, r)]);
    },
    beaten: async (c, commit) => {
      const r = await onRecord(root, String(c.body["handle"]));
      const then = r === undefined ? null : await requestAt(root, commit, r.code);
      const last = then === null ? null : closing(then);
      // Only what was there before the click: an answer given after it knew of it. One answered again since needs no word either.
      if (r === undefined || last === null || last.at <= c.at || closing(r)?.at !== last.at) {
        return null;
      }
      return `${handleOf(r)} (${r.id}) was ${last.event} by ${WHO[last.by]} at ${minute(last.at)}${last.text === undefined ? "" : `: ${last.text}`}, after your answer, so that one counts`;
    },
    tell: async (c) => {
      const r = await onRecord(root, String(c.body["handle"]));
      if (r === undefined || untold(r) === null) {
        return null;
      }
      await again(r);
      const then = await onRecord(root, String(c.body["handle"]));
      return then === undefined ? null : untold(then);
    },
    apply: (sig, c) => {
      const r = inSignals(sig, String(c.body["handle"]));
      const then = r === undefined ? undefined : withAnswers(root, r, [c]);
      return then === undefined || then === r ? null : withClosed(sig, then);
    },
    recorded: (sig, c) => {
      const r = inSignals(sig, String(c.body["handle"]));
      return r !== undefined && endings(r).some((e) => e.event.at === c.at);
    },
  };
}

/** A request with the answers of `going` that the record doesn't have yet, each as it will be recorded. `owing`: with the mark that its asker isn't told yet, for the facts of a change. */
export const withAnswers = (root: string, r: Request, going: readonly Click[], owing = false): Request =>
  going.reduce((now, c) => {
    const { handle, reply, change } = answerAsk(root, c.body);
    if (codeOf(handle) !== now.code || (change === undefined ? now.state !== "open" : closing(now)?.at !== change)) {
      return now;
    }
    try {
      const ending = boardEnding(reply, change, c.at);
      return closedAs(now, owing ? telling(ending, { recorder: null, follower: () => null }) : ending, change);
    } catch {
      return now; // the record refuses it, and says why
    }
  }, r);

/** What a snooze is of, as the record names it: a request's code or `pm/<slug>`. */
const snoozeOf = (body: Click["body"]): string => (typeof body["programme"] === "string" ? `pm/${body["programme"]}` : codeOf(String(body["handle"])));

/** `now`: records a snooze (`snoozeAction` with a click); `t3`: sends its messages. */
export function snoozeKind(root: string, now: (body: unknown, click: ClickRef) => Promise<{ readonly warning: string | null }>, t3: T3Runner): ClickKind {
  const name = (body: Click["body"]): string => (typeof body["programme"] === "string" ? `pm/${body["programme"]}` : String(body["handle"]));
  return {
    checked: (body, at, known) => {
      const sig = known(true);
      const { handle, slug, until } = snoozeAsk(body, at);
      const r = handle === null ? undefined : inSignals(sig, handle);
      if (r !== undefined && handle !== null) {
        refuseSnooze(r, handle);
      }
      if (slug !== null && sig !== undefined && !(sig.plans ?? []).some((p) => p.slug === slug)) {
        throw new UsageError(`Snooze: pm/${slug} is not a programme of this project; nothing changed`);
      }
      return { ...(slug === null ? { handle: handle?.trim() } : { programme: slug }), ...(until === null ? { lift: true } : { until }) };
    },
    label: (body, good) => {
      const of = typeof body["programme"] === "string" ? name(body) : (inSignals(good?.sig, String(body["handle"]))?.id ?? name(body));
      return typeof body["until"] === "string" ? `Snooze ${of} until ${untilWords(body["until"])}` : `Bring back ${of}`;
    },
    key: snoozeOf,
    name,
    record: async (c) => (await now(c.body, c)).warning ?? null,
    tell: async (c, good) => {
      if (typeof c.body["until"] !== "string") {
        return null; // a bring-back tells nobody
      }
      if (good === undefined) {
        return "queued";
      }
      let failed: string | null = null;
      const left = await tellSnoozes(t3, root, good, new Date(), (line) => (failed = line), snoozeOf(c.body));
      return left === 0 ? null : failed === null ? "queued" : `not told yet: ${String(failed)}`;
    },
    apply: (sig, c) => {
      const of = snoozeOf(c.body);
      return (sig.snoozes?.get(of)?.at ?? "") >= c.at ? null : { ...sig, snoozes: new Map([...(sig.snoozes ?? []), [of, { at: c.at, by: "user", until: typeof c.body["until"] === "string" ? c.body["until"] : null, via: "board" }]]) };
    },
    recorded: (sig, c) => (sig.snoozes?.get(snoozeOf(c.body))?.at ?? "") >= c.at,
  };
}

/** The page's action for a click of `list`: checked, saved and answered, before any `git`, `gh` or `t3`. */
export const savedAction = (list: Outgoing, action: string, field: "id" | "click" = "id") => async (body: unknown): Promise<{ readonly ok: true; readonly saved: string }> => ({ ok: true, saved: await list.save(action, body, (body as Record<string, unknown> | null)?.[field]) });

/** The page's Retry, Take back and Close of a click on the list, `{ id }`. */
export const listAction = (run: (id: string) => Promise<void>) => async (body: unknown): Promise<{ readonly ok: true }> => {
  const id = (body as { id?: unknown } | null)?.id;
  if (typeof id !== "string") {
    throw new UsageError("name the click: { id }");
  }
  await run(id);
  return { ok: true };
};
