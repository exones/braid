// The board tells a programme's PM when the line changes (0162/H, docs/board.md "The queue wake"): at each refresh of a running
// board, a braid newly in the line of `pm/<slug>` (or the line reordered) while the programme has a free slot gets the PM's thread one
// short message, so a braid the user queues starts at once instead of at the PM's next wake. The memory is the last line the board saw
// in this run: the first sight of a programme is the baseline, so a board start wakes nobody, and one change wakes once. A take, a
// start or an unqueue only removes braids and wakes nobody; the PM's own change (its commit subject ends with `BY_PM`) wakes nobody;
// no free slot, a held programme or an archived PM thread: nothing is sent and the change is kept as seen. As the wake: send first,
// record after; a failed send is tried again at the next refresh. No board running: nothing is sent, and the PM reads the line at its next wake.
// With the pace `on` and the places known (0135/J) a free place is the free slot: the acting board gives it to one programme (a turn in
// `pace.json`, src/pace/gate.ts) and only that PM is told, once; a braid queued then wakes the PM only when its next step needs no place.
import { gitAsync } from "../braids/gitio.js";
import { BY_COORDINATOR, BY_GO, BY_HOLD, BY_PM } from "../braids/planqueue.js";
import { entryId, type QueueEntry } from "../braids/plan.js";
import { statusWord } from "../braids/brief.js";
import { isQueued } from "../braids/requests.js";
import { holdsAt, pausedOrHeld } from "../braids/holds.js";
import { withStatuses } from "../braids/lifecycle.js";
import { coordinatorLimited, startableWhy } from "../commands/queue.js";
import { askPlace, markTold, projectName, untold, type GateOptions, type Waiter } from "../pace/gate.js";
import { linesOf, workerProviders } from "../pace/read.js";
import { answeredAt, goingOn, nextStart } from "../pace/taken.js";
import { loadReviews } from "../braids/reviews.js";
import { logTimes } from "../braids/stale.js";
import { planRuns } from "../braids/sprinters.js";
import type { Braid, Item } from "../braids/store.js";
import type { Good } from "./feed.js";
import { mainCheckout, type T3Runner } from "./t3.js";
import { safeText, type Waker } from "./wake.js";

/** What changed in a line: the braids that joined it, and whether the braids that stayed changed their order. */
export function lineChange(before: readonly string[], after: readonly string[]): { readonly added: readonly string[]; readonly reordered: boolean } {
  const added = after.filter((b) => !before.includes(b));
  const kept = (line: readonly string[], of: readonly string[]): string[] => line.filter((b) => of.includes(b));
  const a = kept(before, after);
  const b = kept(after, before);
  return { added, reordered: a.some((x, i) => x !== b[i]) };
}

/**
 * The one line the PM gets: what was queued where (or that the line was reordered), the braid now first, and that a slot is free.
 * `why` says why an entry of the line can't start now (null: it can, as `braid queue --take` sees it): when the first one can't, the
 * message names the first that can, or says that none can.
 */
export function queueMessage(slug: string, after: readonly string[], change: ReturnType<typeof lineChange>, why: (id: string) => string | null = () => null): string {
  const first = after[0] ?? "";
  const free = "a slot is free";
  const blocked = first === "" ? null : why(first);
  const next = after.find((id) => why(id) === null);
  const stuck = blocked === null ? null : next === undefined ? `Nothing in the line can start now (${first}: ${blocked}).` : `First startable: ${next} (${first}: ${blocked}).`;
  if (change.added.length === 1) {
    const braid = change.added[0] ?? "";
    return `Queue: ${braid} queued at place ${after.indexOf(braid) + 1} of pm/${slug}; ${free}.${stuck !== null ? ` ${stuck}` : first === braid ? "" : ` First in line: ${first}.`}`;
  }
  if (change.added.length > 1) {
    return `Queue: ${change.added.join(", ")} queued in pm/${slug}; ${free}. ${stuck ?? `First in line: ${first}.`}`;
  }
  return stuck === null ? `Queue: the line of pm/${slug} was reordered; first in line: ${first}; ${free}.` : `Queue: the line of pm/${slug} was reordered; ${free}. ${stuck}`;
}

/** The checks of `braid queue --take` over what this refresh read. */
function lineCheck(root: string, good: Pick<Good, "braids" | "sig" | "github">, limited: (root: string) => boolean): ReturnType<typeof startableWhy> {
  const braids = good.braids.map((b) => withStatuses(b, good.sig.lifecycle ?? new Map(), good.github.prs));
  return startableWhy(braids, holdsAt(root, good.sig.plans ?? [], braids.map((b) => b.number)), limited(root));
}

/** Whether the programme's PM can start something: a card with a slot under its limit, not held or paused. */
const hasSlot = (card: Good["board"]["programmes"][number] | undefined): boolean => card !== undefined && (card.limit === null || card.running < card.limit) && card.held === null && !card.paused;

/** The item a braid of the line would start next (`nextStart`), from this refresh's read. */
function nextOf(root: string, good: Pick<Good, "sig">, at: Date): (b: Braid | undefined) => ReturnType<typeof nextStart> {
  const src = { records: loadReviews(root), life: good.sig.lifecycle ?? new Map(), answers: answeredAt(good.sig.closed ?? [], at.getTime()), now: at.getTime(), logged: (item: Item) => logTimes(root, item) };
  const lines = linesOf([root]);
  return (b) => (b === undefined ? null : nextStart(b, goingOn(b, src), lines));
}

/**
 * The braids that wait for a place (0135/J): per running programme with a slot under its limit and a PM thread, the first of its line that
 * can start and needs one, for each provider; a started one before a new one.
 */
export function waitersOf(projects: readonly { readonly name: string; readonly root: string; readonly good: Good }[], limited: (root: string) => boolean = coordinatorLimited): Waiter[] {
  const seen = new Set<string>();
  return projects.flatMap(({ name, root, good }) => {
    // One repository may be listed twice.
    const checkout = mainCheckout(root);
    if (seen.has(checkout)) {
      return [];
    }
    seen.add(checkout);
    const plans = (good.sig.plans ?? []).filter((p) => planRuns(p.plan) && p.plan.thread !== null && p.plan.queue.length > 0 && good.t3.states?.get(p.plan.thread) !== "archived" && hasSlot(good.board.programmes.find((c) => c.slug === p.slug)));
    if (plans.length === 0) {
      return [];
    }
    const check = lineCheck(root, good, limited);
    const next = nextOf(root, good, good.sig.now);
    return plans.flatMap(({ slug, plan }) => {
      const waiting = (plan?.queue ?? []).flatMap((e) => {
        const item = e.braid === null || check.why(e.braid, e.row !== undefined) !== null ? null : next(check.braid(e.braid));
        const card = good.board.braids.find((c) => c.id === e.braid);
        const started = card !== undefined && ((statusWord(card.status) ?? card.status) === "Working" || card.done > 0);
        return item === null || e.braid === null ? [] : [{ project: name, programme: slug, braid: e.braid, started, since: e.since, provider: item.provider, braids: (plan?.rows ?? []).flatMap((r) => r.braid ?? []) }];
      });
      const first = [...waiting.filter((w) => w.started), ...waiting.filter((w) => !w.started)];
      return first.filter((w, i) => first.findIndex((x) => x.provider === w.provider) === i);
    });
  });
}

/** The message of a free place, to the PM of the programme whose turn it is. */
export const placeMessage = (t: { readonly provider: string; readonly programme: string; readonly braid: string; readonly started: boolean }): string =>
  `Queue: a place is free on ${t.provider}; the next is ${t.braid} of pm/${t.programme} (${t.started ? "already started" : "new"}): braid queue --take --programme ${t.programme}. It is kept for 30 minutes, then another programme may get it.`;

export function queueWaker(t3: T3Runner, limited: (root: string) => boolean = coordinatorLimited, gate: Omit<GateOptions, "now"> = {}): Waker {
  /** The last line seen per programme in this run. */
  const seen = new Map<string, readonly string[]>();
  return async ({ root, good, name }, at, warn) => {
    const cards = new Map(good.board.programmes.map((c) => [c.slug, c]));
    const project = name ?? projectName(root, gate.home);
    const o = { ...gate, now: at };
    // The places are known for every provider the project's workers run on: only then do the turns replace the slot's message.
    const providers = workerProviders(linesOf([root]));
    const paced = providers.length > 0 && providers.every((provider) => ["has", "free", "none"].includes(askPlace({ provider, project, item: "", programme: null, started: false }, o).kind));
    for (const turn of untold(project, o)) {
      const thread = (good.sig.plans ?? []).find((p) => p.slug === turn.programme)?.plan?.thread ?? null;
      const out = thread === null ? null : await t3(root, ["thread", "send", thread, placeMessage(turn)]);
      if (out === null || out.queued === true) {
        continue;
      }
      if (out.error !== undefined || out.status !== 0) {
        warn(`the queue wake of pm/${turn.programme} failed (${(out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed"}); retrying at each refresh`, `queue wake ${turn.programme}`);
        continue;
      }
      markTold(turn, o);
    }
    for (const read of good.sig.plans ?? []) {
      const plan = read.plan;
      if (plan === null || plan.state === "done" || plan.state === "stopped") {
        seen.delete(read.slug);
        continue;
      }
      const after = plan.queue.map(entryId);
      const before = seen.get(read.slug);
      if (before === undefined) {
        seen.set(read.slug, after);
        continue;
      }
      const change = lineChange(before, after);
      if (change.added.length === 0 && !change.reordered) {
        seen.set(read.slug, after);
        continue;
      }
      const card = cards.get(read.slug);
      const thread = plan.thread;
      const free = card !== undefined && card.limit !== null && card.running < card.limit && card.held === null && !card.paused;
      const subject = (await gitAsync(root, ["log", "-1", "--format=%s", read.branch])).stdout.trim();
      // A Go's own change wakes nobody: the Go told the PM (0171).
      if (thread === null || !free || subject.endsWith(BY_PM) || subject.includes(BY_GO) || subject.endsWith(BY_HOLD) || good.t3.states?.get(thread) === "archived") {
        seen.set(read.slug, after);
        continue;
      }
      const check = lineCheck(root, good, limited);
      const why = (id: string): string | null => {
        const entry = plan.queue.find((e) => entryId(e) === id);
        if (entry === undefined) {
          return null;
        }
        const reason = entry.braid === null ? "not planned yet" : check.why(entry.braid, entry.row !== undefined);
        // The reason without the braid's number and the hold's own words.
        return reason === null ? null : safeText(reason.replace(/^\d{4} /, "").replace(/ ?[(:].*$/, ""));
      };
      const next = paced ? nextOf(root, good, at) : null;
      const ready = change.added.filter((id) => {
        const braid = plan.queue.find((e) => entryId(e) === id)?.braid ?? null;
        return next !== null && braid !== null && why(id) === null && next(check.braid(braid)) === null;
      });
      if (paced && ready.length === 0) {
        seen.set(read.slug, after);
        continue;
      }
      const out = await t3(root, ["thread", "send", thread, paced ? `Queue: ${ready.join(", ")} queued in pm/${read.slug}; the next step needs no place, so it can go on now.` : queueMessage(read.slug, after, change, why)]);
      if (out.queued === true) {
        continue;
      }
      if (out.error !== undefined || out.status !== 0) {
        const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
        warn(`the queue wake of pm/${read.slug} failed (${why}); retrying at each refresh`, `queue wake ${read.slug}`);
        continue;
      }
      seen.set(read.slug, after);
    }
  };
}

/** The one message a started braid's coordinator gets when someone else put it back in the line (0171, decision 9). */
export function backToQueueMessage(braid: string, slug: string, place: number): string {
  return `Queue: braid ${braid} was put back in the queue of pm/${slug} (place ${place}). Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.`;
}

/** The subjects of the changes of `pm/<slug>` after `from`, newest first; only the tip's when `from` is unknown or gone. */
async function subjectsSince(root: string, branch: string, from: string | null): Promise<string[]> {
  if (from !== null) {
    const out = await gitAsync(root, ["log", "--format=%s", `${from}..${branch}`]);
    if (out.status === 0) {
      return out.stdout.split("\n").filter((l) => l !== "");
    }
  }
  return [(await gitAsync(root, ["log", "-1", "--format=%s", branch])).stdout.trim()];
}

/** Whether the change that put `entry` in the line was the braid's own coordinator's, the PM's or a Go's: none of them is told. */
function ownMove(subjects: readonly string[], entry: QueueEntry, braid: string): boolean {
  const names = [braid, ...(entry.row === undefined ? [] : [entry.row])];
  const added = subjects.find((s) => names.some((n) => new RegExp(`queue ([^ ]*,)?${n}(,[^ ]*)? at\\b`).test(s))) ?? subjects[0] ?? "";
  return added.includes(BY_COORDINATOR) || added.includes(BY_GO) || added.endsWith(BY_HOLD) || added.endsWith(BY_PM);
}

/**
 * The coordinator's message (0171, decision 9): a started braid newly in the line by the user's own move gets one message. As the queue
 * wake: the first sight of a programme is the baseline, a failed send is tried again, and with no board running the launch refusal holds.
 */
export function lineCoordinatorWaker(t3: T3Runner): Waker {
  const seen = new Map<string, { readonly line: readonly string[]; readonly sha: string | null; readonly waited: ReadonlySet<string> }>();
  /** Messages not sent yet, by programme and braid. */
  const due = new Map<string, { readonly thread: string; readonly text: string; readonly slug: string; readonly braid: string }>();
  return async ({ root, good }, _at, warn) => {
    const cards = new Map(good.board.braids.map((c) => [c.id, c]));
    for (const read of good.sig.plans ?? []) {
      const plan = read.plan;
      if (plan === null || plan.state === "done" || plan.state === "stopped") {
        seen.delete(read.slug);
        continue;
      }
      const after = plan.queue.map(entryId);
      // Where the line was read, not where the branch is now: a Go's commit can land between the two (gbx9).
      const sha = read.tip ?? ((await gitAsync(root, ["rev-parse", read.branch])).stdout.trim() || null);
      const before = seen.get(read.slug);
      // A braid waiting outside the line since before 0171 was already waiting when it is written into it: its place is no news.
      const waited = new Set((good.sig.waits ?? []).filter((r) => isQueued(r) && r.state === "open").map((r) => r.id.slice(0, 4)));
      seen.set(read.slug, { line: after, sha, waited });
      if (before === undefined) {
        continue;
      }
      const added = lineChange(before.line, after).added;
      if (added.length === 0) {
        continue;
      }
      const subjects = await subjectsSince(root, read.branch, before.sha);
      for (const [i, entry] of plan.queue.entries()) {
        const braid = entry.braid;
        if (braid === null || !added.includes(entryId(entry))) {
          continue;
        }
        const card = cards.get(braid);
        const started = card !== undefined && ((statusWord(card.status) ?? card.status) === "Working" || card.done > 0);
        const thread = (good.t3.coordinators?.get(braid) ?? good.t3.idleCoordinators?.get(braid))?.id;
        if (!started || thread === undefined || waited.has(braid) || before.waited.has(braid) || good.t3.states?.get(thread) === "archived" || ownMove(subjects, entry, braid)) {
          continue;
        }
        due.set(`${read.slug} ${braid}`, { thread, text: backToQueueMessage(braid, read.slug, i + 1), slug: read.slug, braid });
      }
    }
    for (const [key, m] of due) {
      // A send can wait some refreshes (the notice window, a failure): it goes only while it is still true. The text stays as first
      // asked, so the notice window knows it again.
      const plan = (good.sig.plans ?? []).find((r) => r.slug === m.slug)?.plan;
      const card = cards.get(m.braid);
      const status = card === undefined ? "" : (statusWord(card.status) ?? card.status);
      const gone = plan !== undefined && (plan === null || plan.state === "done" || plan.state === "stopped" || !plan.queue.some((e) => e.braid === m.braid));
      // A held or paused braid is told nothing: its Go says where it is.
      if (gone || status === "Done" || status === "Dropped" || pausedOrHeld(root, m.braid, good.sig.plans ?? [])) {
        due.delete(key);
        continue;
      }
      const out = await t3(root, ["thread", "send", m.thread, m.text]);
      if (out.queued === true) {
        continue;
      }
      if (out.error !== undefined || out.status !== 0) {
        const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
        warn(`the message to the coordinator of ${key} failed (${why}); retrying at each refresh`, `line coordinator ${key}`);
        continue;
      }
      due.delete(key);
    }
  };
}
