// The board tells a programme's PM when its autonomy changes (0173/B, docs/board.md "Autonomy"): at each refresh of a running board,
// a changed `autonomy:` line of `pm/<slug>` that isn't the PM's own change (its commit subject ends with `BY_PM`), and an until-time
// that has passed, each get the PM's thread one short message. The memory is what the board saw in this run: the first sight of a
// programme is the baseline, so a board start wakes nobody. A held programme is told once its hold lifts. As the queue wake: send
// first, record after; a failed send is tried again at the next refresh. Nothing is written to the plan at the until-time.
import { gitAsync } from "../braids/gitio.js";
import { autonomyOnOrigin, BY_PM } from "../braids/planqueue.js";
import { closedBy } from "../braids/close.js";
import { autonomyText, effectiveAutonomy, effectiveText } from "../braids/plan.js";
import { DEFAULT_PRESET } from "../braids/presets.js";
import type { T3Runner } from "./t3.js";
import type { Waker } from "./wake.js";

interface Seen {
  readonly value: string;
  readonly passed: boolean;
  readonly sha: string | null;
}

/** Whose the last autonomy commit of the change was: the PM's wakes nobody; a commit that isn't `braid programme autonomy`'s is a hand edit. */
async function author(root: string, branch: string, from: string | null): Promise<"pm" | "user" | "plan"> {
  const range = from === null ? ["-1", branch] : [`${from}..${branch}`];
  const out = await gitAsync(root, ["log", "--format=%s", ...range]);
  const subject = out.stdout.split("\n").find((l) => /^docs\(pm\): \S+ autonomy /.test(l));
  return subject === undefined ? "plan" : subject.endsWith(BY_PM) ? "pm" : "user";
}

export function autonomyWaker(t3: T3Runner): Waker {
  const seen = new Map<string, Seen>();
  return async ({ root, good }, at, warn) => {
    const cards = new Map(good.board.programmes.map((c) => [c.slug, c]));
    for (const read of good.sig.plans ?? []) {
      const plan = read.plan;
      // A plan that can't be read keeps what was seen; a finished, stopped or closed programme is told nothing.
      if (plan === null) {
        continue;
      }
      if (plan.state === "done" || plan.state === "stopped" || closedBy(read.slug, good.sig.closed ?? []) !== null) {
        seen.delete(read.slug);
        continue;
      }
      const stored = plan.autonomy;
      const value = stored === null ? "none" : autonomyText(stored);
      const passed = stored !== null && stored.until !== null && at.getTime() >= Date.parse(stored.until);
      const before = seen.get(read.slug);
      const changed = before !== undefined && before.value !== value;
      if (before !== undefined && !changed && (before.passed || !passed)) {
        continue;
      }
      const sha = (await gitAsync(root, ["rev-parse", read.branch])).stdout.trim() || null;
      const now: Seen = { value, passed, sha };
      if (before === undefined) {
        seen.set(read.slug, now);
        continue;
      }
      const by = changed ? await author(root, read.branch, before.sha) : null;
      const card = cards.get(read.slug);
      // Held: told once it runs again, unless it is changed back meanwhile.
      if (card !== undefined && (card.held !== null || card.paused)) {
        continue;
      }
      const thread = plan.thread;
      // The PM's own change wakes nobody, but its until-time still does, also when it passed while the programme was held.
      if (by === "pm") {
        seen.set(read.slug, { ...now, passed: false });
        continue;
      }
      if (thread === null || good.t3.states?.get(thread) === "archived") {
        seen.set(read.slug, now);
        continue;
      }
      // Only what origin has is told: a change whose push failed waits until it is there.
      if ((await autonomyOnOrigin(root, read.slug)) !== value) {
        continue;
      }
      const text = effectiveText(effectiveAutonomy(stored, at, read.context?.fallback ?? DEFAULT_PRESET));
      const why = by === null ? "the until-time passed" : by === "user" ? "set by the user" : "changed in the plan file";
      const out = await t3(root, ["thread", "send", thread, `Autonomy: pm/${read.slug} now ${text}, ${why}.`], undefined, { about: `autonomy ${read.slug}`, news: { about: `autonomy ${read.slug}`, braid: null } });
      if (out.queued === true) {
        continue;
      }
      if (out.error !== undefined || out.status !== 0) {
        const reason = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
        warn(`the autonomy message to the PM of ${read.slug} failed (${reason}); retrying at each refresh`, `autonomy wake ${read.slug}`);
        continue;
      }
      seen.set(read.slug, now);
    }
  };
}
