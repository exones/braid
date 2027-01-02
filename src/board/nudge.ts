// The board's messages of the alarms (0071/C, 0205/B; docs/board.md "Alarms climb"): at each refresh, the agent whose turn it is
// for a fault (src/board/climb.ts) gets one `t3 thread send`; all of one agent's faults come in one message. The memory is the
// alarm clock, `.braid/broke.json` of the main checkout: who was told of which fault and when. A step counts as told only once
// its send went through, and is marked right then, so a board restarted afterwards sends nothing again. A thread that is gone, or
// a send that failed twice, is marked as not reachable and the next agent (or the user) is up. Right before each send the file is
// read again, so a second board of the project (a service and a hand-started run) skips what the first recorded.
import { lostKey, nextWords, toldKey } from "./climb.js";
import { threadGone } from "./notices.js";
import { clock } from "./pause.js";
import { readBrokeNow, writeBroke, type Tell } from "./signals.js";
import type { T3Runner } from "./t3.js";
import type { Waker } from "./wake.js";

/** What an agent is sent about its faults: which item, what is wrong, since when, what to do, and who hears it next and when. */
export function tellMessage(group: readonly Tell[], now: Date): string {
  // A nudge is for the one who stalls; the PM told of a coordinator's stall reads it as news of that braid.
  const head = group.every((t) => t.fault.stall === true && (t.role === "coordinator" || t.fault.selfPm === true)) ? "Nudge from the board:" : "From the board:";
  const before = (t: Tell): string => (t.role === "pm" && t.climb.told.coordinator !== undefined ? `The coordinator was told at ${clock(t.climb.told.coordinator, now)}.` : "");
  return `${head} ${group.map((t) => `${t.fault.who} ${t.fault.wrong}, since ${clock(t.climb.since, now)}. ${before(t)} ${t.fault.todo} ${nextWords(t.fault, t.climb, t.role, now)}`.replace(/\s+/g, " ")).join(" ")}`;
}

/** Whether the mark of this telling is not on the file yet (a mark older than the fault is an earlier one's). */
const owed = (t: Tell, file: Readonly<Record<string, string>>): boolean => {
  const at = file[toldKey(t.fault, t.role)];
  return !(`${t.fault.key} held` in file) && (at === undefined || Date.parse(at) < Date.parse(t.climb.since));
};

const idOf = (t: Tell): string => `${t.thread} ${t.fault.name} ${t.role} ${t.climb.since}`;

/** `working`: whether the thread has a turn running right now. A reminder sent then waits for its end and comes when it is no longer true. */
export function nudger(t3: T3Runner, working: (root: string, thread: string) => Promise<boolean> = () => Promise.resolve(false)): Waker {
  /** Sends delivered whose mark isn't written yet. */
  const sent = new Set<string>();
  /** Failed sends of one telling. */
  const failures = new Map<string, number>();
  /** The tellings of the message the gate holds for a thread: asked for again as they are, so that its failure is counted. */
  const asked = new Map<string, ReadonlySet<string>>();
  return async ({ root, good }, at, warn) => {
    const due = good.sig.nudges?.due() ?? [];
    const file = readBrokeNow(root);
    const groups = new Map<string, Tell[]>();
    for (const t of due) {
      // A stall that ended since this read, or that another board told, is not sent.
      if (owed(t, file) && (t.fault.stall !== true || t.fault.key in file)) {
        groups.set(t.thread, [...(groups.get(t.thread) ?? []), t]);
      }
    }
    for (const [thread, all] of groups) {
      const held = asked.get(thread);
      const again = all.filter((t) => held?.has(idOf(t)) === true);
      // A fault that joined since waits for the next message: a new group would be a new send, and the old one's failure never counted.
      const group = held !== undefined && again.length === held.size ? again : all;
      // A thread whose last run failed on a usage limit since the read counts as paused; only the resume reaches it.
      if (good.sig.failures?.get(thread)?.kind === "limit") {
        continue;
      }
      const names = [...new Set(group.map((t) => t.fault.who))].join(", ");
      const what = group.every((t) => t.fault.stall === true) ? "nudge" : "alarm message";
      const record = async (): Promise<void> => {
        group.forEach((t) => sent.add(idOf(t)));
        try {
          for (const t of group) {
            writeBroke(root, toldKey(t.fault, t.role), at.toISOString());
            sent.delete(idOf(t));
          }
        } catch (error) {
          warn(`the ${what} of ${names} couldn't be recorded (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `record ${what} ${names}`);
        }
      };
      if (group.every((t) => sent.has(idOf(t)))) {
        await record();
        continue;
      }
      // Not marked as told: the next refresh looks again, and a stall that is over by then is never told.
      if (what === "nudge" && (await working(root, thread))) {
        continue;
      }
      const out = await t3(root, ["thread", "send", thread, "-"], tellMessage(group, at), {
        sent: record,
        check: { key: `climb ${group.map(idOf).join(" ")}`, due: () => Promise.resolve(group.some((t) => owed(t, readBrokeNow(root)))), lost: () => {} },
      });
      if (out.queued === true) {
        asked.set(thread, new Set(group.map(idOf)));
        continue;
      }
      asked.delete(thread);
      if (out.error === undefined && out.status === 0) {
        group.forEach((t) => failures.delete(idOf(t)));
        await record();
        continue;
      }
      const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
      let skipped = false;
      for (const t of group) {
        const tries = (failures.get(idOf(t)) ?? 0) + 1;
        failures.set(idOf(t), tries);
        if (threadGone(out) || tries >= 2) {
          try {
            writeBroke(root, lostKey(t.fault, t.role), at.toISOString());
            failures.delete(idOf(t));
            skipped = true;
          } catch {
            // tried again at the next refresh
          }
        }
      }
      warn(`the ${what} of ${names} failed (${why}); ${skipped ? "the next one in line hears it" : "retrying at each refresh"}`, `${what} ${names}`);
    }
  };
}
