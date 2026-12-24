// T3 approvals and questions as requests (0086/K, docs/board.md "Waits for your approval in T3"): a thread of an open braid
// that waits on the user in T3 (a permission prompt, or a question asked in T3) becomes a request of kind `action` whose
// "done when" names the thread (`t3:<thread>`: its approvals) or the question (`t3:<thread>/<request id>`). The acting board
// opens one per pending prompt (never twice: an open request with the same "done when" is the one), closes it `met` once T3
// no longer shows the prompt, and tells the PM of a PM-run braid once. Read-only towards T3: braid never approves or answers.
import { addEventAsync, endRequestAsync, handleOf, isT3Request, loadRecordAsync, openUniqueAsync, t3Done, t3DoneOf, type Ending, type NewRequest, type Request } from "../braids/requests.js";
import type { BraidCard } from "./model.js";
import type { PlanRead } from "./plans.js";
import type { T3, T3Runner, T3Waiting } from "./t3.js";
import { safeText, type Waker } from "./wake.js";
import { braidOfId, pmThreadOf } from "./waits.js";
import { localPrefixes, scrub } from "../braids/cleanup-request.js";
import { privateIn } from "../braids/private-text.js";
import { planOfBraid } from "../braids/sprinters.js";

import { OPEN_IN_T3 } from "./question-list.js";
export { OPEN_IN_T3, T3_GROUP } from "./question-list.js";
/** The longest question text a request keeps; the rest is in T3. */
const QUESTION_MAX = 300;
/** What is recorded for a question that names a private detail: the record is public, and the board can't ask the agent to say it another way (0093/D). */
export const PRIVATE_QUESTION = "The question names private details: read it in T3";
/** The `reminded` event's text once the PM was told (an event kind every braid version reads). */
export const PM_TOLD = "sent to the PM";

/** "A worker waits for your approval in T3"; signed out, where approvals and questions can't be told apart, the neutral words. */
export const approvalText = (role: T3Waiting["role"], known: boolean): string => (known ? `A ${role} waits for your approval in T3` : `A ${role} waits for you in T3 (an approval or a question)`);

/** `PM of <slug> · braid 0086 Board lanes · worker of 0086/K`, or without the PM for a braid no programme runs. */
export function whoLine(w: Pick<T3Waiting, "item" | "role">, cards: readonly BraidCard[], plans: readonly PlanRead[] | undefined): string {
  const number = braidOfId(w.item) ?? w.item;
  const card = cards.find((c) => c.id === number);
  const plan = planOfBraid(number, plans, true);
  const braid = `braid ${number}${card === undefined || card.title === "" ? "" : ` ${card.title}`}`;
  const role = w.role === "coordinator" ? "coordinator" : `${w.role} of ${w.item}`;
  return [...(plan === undefined ? [] : [`PM of ${plan.slug}`]), braid, role].join(" · ");
}

const stamp = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;

/** The request's context: who, since when, and what to do; the thread's link is the request's `thread` (the board's button, the push's Thread action). */
export function contextOf(who: string, at: string): string {
  return [`**Who:** ${who}`, `Stopped since ${stamp(at)}.`, `${OPEN_IN_T3}: approve or answer it there; braid never approves. The board closes this request when T3 no longer shows it.`].join("\n\n");
}

/** Whether a braid card stands for an open braid: not Done. A braid the board doesn't hold isn't asked for. */
const openBraid = (cards: readonly BraidCard[], item: string): boolean => {
  const card = cards.find((c) => c.id === (braidOfId(item) ?? item));
  return card !== undefined && card.lane !== "Done";
};

/** A question as the public record gets it: `PRIVATE_QUESTION` when the whole of it names a private detail, else its text without `~` paths, cut to its length. */
function publicQuestion(text: string, root: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return privateIn(line, root).length > 0 ? PRIVATE_QUESTION : scrub(line, localPrefixes(root, [])).slice(0, QUESTION_MAX) || "A question waits for your answer in T3";
}

/** The requests T3's waiting threads call for now, one per pending prompt, opened at `at`. A braid's title an agent wrote with a private detail is left out of the context. */
export function wantedOf(t3: T3, cards: readonly BraidCard[], plans: readonly PlanRead[] | undefined, at: Date, root: string = process.cwd()): (NewRequest & { readonly doneWhen: string })[] {
  if (t3.status.state !== "ok") {
    return [];
  }
  const iso = at.toISOString();
  return [...(t3.waiting?.values() ?? [])].flatMap((w) => {
    if (!openBraid(cards, w.item) || t3.unread?.has(w.thread) === true) {
      return [];
    }
    const named = cards.filter((c) => c.id === (braidOfId(w.item) ?? w.item)).map((c) => (privateIn(c.title, root).length > 0 ? { ...c, title: "" } : c));
    const who = whoLine(w, named, plans);
    const base = { id: w.item, kind: "action" as const, at: iso, thread: w.thread, context: contextOf(who, iso) };
    const questions = w.questions ?? [];
    const approvals = w.questions === null ? w.pending : w.pending - questions.length;
    return [
      ...(approvals > 0 ? [{ ...base, text: approvalText(w.role, w.questions !== null), doneWhen: t3Done(w.thread) }] : []),
      ...questions.map((q) => ({ ...base, text: publicQuestion(q.text, root), doneWhen: t3Done(w.thread, q.id) })),
    ];
  });
}

/**
 * How an open T3 request ends now: `met` once T3 no longer shows its prompt. Null while it does, while it can't be told (T3
 * unread, or this thread's read failed; signed out, a question can't be told from an approval), and for any other request.
 */
export function t3Ending(r: Pick<Request, "doneWhen">, t3: T3): Ending | null {
  const done = t3DoneOf(r.doneWhen);
  if (done === null || t3.status.state !== "ok" || t3.waiting === undefined || t3.unread?.has(done.thread) === true) {
    return null;
  }
  const w = t3.waiting.get(done.thread);
  const gone: Ending = { state: "met", who: "board", text: "T3 no longer shows it" };
  if (w === undefined) {
    return gone;
  }
  if (w.questions === null) {
    return null;
  }
  if (done.request !== null) {
    return w.questions.some((q) => q.id === done.request) ? null : gone;
  }
  return w.pending - w.questions.length > 0 ? null : gone;
}

/** What the PM is told, once per request: one line, no quotes or shell characters (it goes through `t3 thread send`). */
export function pmMessage(r: Pick<Request, "code" | "words" | "id" | "text" | "thread">): string {
  return safeText(`FYI: ${handleOf(r)} ${r.id}: ${r.text} (thread ${r.thread ?? "unknown"}). The user sees it on the board as a request and approves or answers it in T3 itself; the board closes it when T3 no longer shows it. Nothing to answer`);
}

/** Whether the PM was told of this request already. */
const told = (r: Pick<Request, "events">): boolean => r.events.some((e) => e.event === "reminded" && e.by === "board" && e.text === PM_TOLD);

/**
 * The acting board's step: opens the requests T3's waiting threads call for, closes the ones T3 no longer shows, and tells the
 * PM of a PM-run braid of each once (not while its braid is held or paused: once it resumes). A held braid's thread still gets
 * its request: the user still has to see it.
 */
export function t3Requests(t3run: T3Runner): Waker {
  return async ({ root, good }, at, warn) => {
    if (good.t3.status.state !== "ok" || good.t3.waiting === undefined) {
      return;
    }
    const open = (await loadRecordAsync(root)).requests.filter((r) => r.state === "open" && isT3Request(r));
    for (const r of open) {
      const e = t3Ending(r, good.t3);
      if (e !== null) {
        await endRequestAsync(root, r.code, { ...e, at: at.toISOString() }).catch((error: unknown) => warn(`${r.code} (${r.id}) couldn't be recorded as met (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `record ${r.code}`));
      }
    }
    const have = new Set(open.filter((r) => t3Ending(r, good.t3) === null).map((r) => r.doneWhen));
    for (const want of wantedOf(good.t3, good.board.braids, good.sig.plans, at, root)) {
      if (!have.has(want.doneWhen)) {
        await openUniqueAsync(root, want).catch((error: unknown) => warn(`a T3 request of ${want.id} couldn't be opened (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `t3 ${want.doneWhen}`));
      }
    }
    const held = good.sig.pauses ?? new Map();
    for (const r of (await loadRecordAsync(root)).requests.filter((x) => x.state === "open" && isT3Request(x) && !told(x))) {
      const braid = braidOfId(r.id) ?? "";
      const pm = pmThreadOf(braid, good.sig.plans);
      if (pm === null || held.has(braid) || good.t3.states?.get(pm) === "archived") {
        continue;
      }
      const out = await t3run(root, ["thread", "send", pm, pmMessage(r)], undefined, { about: r.code, news: { about: `request ${r.code}`, braid } }).catch((error: unknown) => ({ status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error), queued: false }));
      if (out.queued === true) {
        continue;
      }
      if (out.status !== 0 || ("error" in out && out.error !== undefined)) {
        warn(`the PM couldn't be told of ${r.code} (${r.id}) (${out.stderr.trim().split("\n")[0] ?? "t3 failed"}); retrying at each refresh`, `pm ${r.code}`);
        continue;
      }
      await addEventAsync(root, r.code, { event: "reminded", at: at.toISOString(), by: "board", text: PM_TOLD }).catch(() => undefined);
    }
  };
}
