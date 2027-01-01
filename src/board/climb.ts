// How far an alarm has come (0205/B, docs/board.md "Alarms climb"): whose turn it is, who was told when, when the next step comes
// and whether it is the user's. One function for every alarm, read by the card (`told`), by the board's messages (src/board/nudge.ts)
// and by the panel and pushes to come. Pure: the clock file's content is passed in.
import { BROKE_MS } from "./model.js";
import { turnSpan } from "./long.js";
import { clock } from "./pause.js";

/** The agents an alarm climbs, the coordinator first. After the last comes the user. */
export type Role = "coordinator" | "pm";

/** One agent in the order. `thread` null: its thread is gone or can't be reached, so it is skipped. */
export interface Agent {
  readonly role: Role;
  readonly thread: string | null;
}

/** How long after the coordinator the PM hears, and after the PM the user. */
export const PM_STEP_MS = 10 * 60_000;
export const USER_STEP_MS = 20 * 60_000;
/** With a PM, a merge with no request for it reaches the user this long after it began, as a handover does. */
export const MERGE_USER_MS = 60 * 60_000;

/** The value of an `owed` key when no send is under way: it failed, or there was nobody to send to. */
export const NEVER = new Date(0).toISOString();

/** What a stall asks for when the last run was interrupted: the agent reads "interrupted by user" also when a program did it, and would ask the user. */
export const CUT_OFF = "The last run was cut off. That was not the user stopping this work: they would have put it on hold. Check what is half done and go on.";
/** What a stall asks for otherwise. */
export const GO_ON = "Go on with the next step, or open a request or wait and end your turn.";

export interface Fault {
  /** The alarm's lasting name, `<item>-<what>` (`0123-A-checks`), the same until the fault ends. */
  readonly name: string;
  /** The clock's key, `<id> <reason>`: when the fault was first seen, and the prefix of its marks. */
  readonly key: string;
  /** The item or programme as the message names it (`0123/A`, a programme's slug). */
  readonly who: string;
  /** What the card's line starts with (`Checks failed`). */
  readonly title: string;
  /** What is wrong and what to do, for the message. */
  readonly wrong: string;
  readonly todo: string;
  /** Where the panel's row of it points (src/board/rows.ts): a programme's own fault (`slug`), the thread to open when it isn't the braid's coordinator (`thread`, `run` of a long turn). */
  readonly slug?: string;
  readonly thread?: string;
  readonly run?: string;
  /** A stall: it shows on the card only once the first agent's ten minutes are over, and without a PM the user waits those too. */
  readonly stall?: boolean;
  /** A programme's own stall: the PM is the only agent, and the user gets it ten minutes after it was told. */
  readonly selfPm?: boolean;
  /** An accepted PR with no request for its merge. */
  readonly merge?: boolean;
  /** When the fault began, when something else than the clock says so (a turn's start, a resume's due time). */
  readonly since?: string;
  /** How long after `since` the first agent hears (10 minutes unless given). */
  readonly after?: number;
  /** The agents in order; a role that never applies (no PM) is left out, a gone one has `thread: null`. */
  readonly agents: readonly Agent[];
  /**
   * The first agent was told at `at` by someone else (the board's own pause message), unless the clock says under `unless` that the
   * message is still owed: the time its send started, or `NEVER`. A send gets `BROKE_MS` before it counts as not gone out.
   */
  readonly given?: { readonly at: string; readonly unless: string };
  /** The clock keys a told mark is written under, when not `<key> told <role>` (a stall keeps its own). */
  readonly marks?: Partial<Record<Role, string>>;
}

export interface Climb {
  readonly since: string;
  /** Who was told, and when (ISO). */
  readonly told: Partial<Record<Role, string>>;
  /** The next agent to tell and when it is due (ISO); null when every agent that can be told was. */
  readonly next: { readonly role: Role; readonly thread: string; readonly at: string } | null;
  /** When it is the user's (ISO). */
  readonly userAt: string;
  readonly user: boolean;
  /** The first agent's time is over: a stall shows on the card from here. */
  readonly past: boolean;
}

export const toldKey = (f: Pick<Fault, "key" | "marks">, role: Role): string => f.marks?.[role] ?? `${f.key} told ${role}`;
export const lostKey = (f: Pick<Fault, "key">, role: Role): string => `${f.key} lost ${role}`;
/** The mark of "Leave it" (the panel's button): out of the panel, the count and the pushes until this fault ends. */
export const leftKey = (f: Pick<Fault, "key">): string => `${f.key} left`;

/** A mark of this fault: written since it began, so a mark of an earlier fault of the same name counts for nothing. */
const markAt = (seen: Readonly<Record<string, string>>, key: string, since: number): string | undefined => {
  const at = seen[key];
  return at !== undefined && Date.parse(at) >= since ? at : undefined;
};

/** Whether the user left this fault: a mark written since it began, so a new fault of the same name shows again. */
export function isLeft(f: Fault, seen: Readonly<Record<string, string>>): boolean {
  const start = Date.parse(f.since ?? seen[f.key] ?? "");
  return !Number.isNaN(start) && markAt(seen, leftKey(f), start) !== undefined;
}

/** How far `f` has come by `seen`; null while it isn't known when it began. */
export function climbOf(f: Fault, seen: Readonly<Record<string, string>>, now: Date): Climb | null {
  const since = f.since ?? seen[f.key];
  const start = since === undefined ? NaN : Date.parse(since);
  if (since === undefined || Number.isNaN(start)) {
    return null;
  }
  const t = now.getTime();
  // After a hold, pause or snooze the first agent has its ten minutes again.
  const resumed = markAt(seen, `${f.key} resumed`, start);
  const base = Math.max(start + (f.after ?? BROKE_MS), resumed === undefined ? 0 : Date.parse(resumed) + BROKE_MS);
  const told: Partial<Record<Role, string>> = {};
  for (const role of ["coordinator", "pm"] as const) {
    const at = markAt(seen, toldKey(f, role), start);
    if (at !== undefined) {
      told[role] = at;
    }
  }
  const first = f.agents[0];
  const owed = f.given === undefined ? undefined : seen[f.given.unless];
  if (first !== undefined && told[first.role] === undefined && f.given !== undefined && (owed === undefined || t - Date.parse(owed) < BROKE_MS)) {
    told[first.role] = f.given.at;
  }
  const avail = f.agents.filter((a): a is Agent & { readonly thread: string } => a.thread !== null && markAt(seen, lostKey(f, a.role), start) === undefined);
  const has = (role: Role): boolean => avail.some((a) => a.role === role);
  const listed = (role: Role): boolean => f.agents.some((a) => a.role === role);
  const toldMs = (role: Role, otherwise: number): number => (told[role] === undefined ? otherwise : Date.parse(told[role]));
  // When each role's turn comes: the PM ten minutes after the coordinator, or at once when there is no coordinator to tell.
  const coordinatorAt = toldMs("coordinator", Math.max(base, t));
  const due: Record<Role, number> = { coordinator: base, pm: has("coordinator") ? Math.max(base + PM_STEP_MS, coordinatorAt + PM_STEP_MS) : base };
  const next = avail.find((a) => told[a.role] === undefined);
  const userAt = ((): number => {
    if (f.merge === true) {
      // Without a PM after the first ten minutes, so the moment between an acceptance and its handover raises no alarm.
      return has("pm") ? start + MERGE_USER_MS : base;
    }
    if (has("pm")) {
      const pmAt = toldMs("pm", Math.max(due.pm, t));
      return f.selfPm === true ? pmAt + PM_STEP_MS : Math.max(base + PM_STEP_MS + USER_STEP_MS, pmAt + USER_STEP_MS);
    }
    if (has("coordinator")) {
      // A PM that can't be told is skipped at its time; with no PM the row is there at once, a stall's after the coordinator's ten minutes.
      return listed("pm") ? due.pm : f.stall === true ? coordinatorAt + PM_STEP_MS : base;
    }
    return base;
  })();
  const firstAt = first === undefined ? undefined : told[first.role];
  const past = first === undefined || !avail.some((a) => a.role === first.role) || (firstAt !== undefined && t >= Math.max(Date.parse(firstAt), resumed === undefined ? 0 : Date.parse(resumed)) + PM_STEP_MS);
  return {
    since,
    told,
    next: next === undefined ? null : { role: next.role, thread: next.thread, at: new Date(due[next.role]).toISOString() },
    userAt: new Date(userAt).toISOString(),
    user: t >= userAt,
    past,
  };
}

const ROLE_WORDS: Readonly<Record<Role, string>> = { coordinator: "the coordinator", pm: "the PM" };

/** The card's line: "Checks failed 25 min ago · the PM was told at 14:20 · comes to you at 14:40". */
export function cardLine(f: Fault, c: Climb, now: Date): string | undefined {
  // A merge of a braid with no PM has nobody to climb: nothing to say until it is the user's.
  if (f.merge === true && f.agents.length === 0 && !c.user) {
    return undefined;
  }
  const at = (iso: string): string => clock(iso, now);
  const told = (["coordinator", "pm"] as const).flatMap((r) => (c.told[r] === undefined ? [] : [`${ROLE_WORDS[r]} was told at ${at(c.told[r])}`]));
  const waits = told.length === 0 && c.next !== null && Date.parse(c.next.at) > now.getTime() ? [`${ROLE_WORDS[c.next.role]} is told at ${at(c.next.at)}`] : [];
  return [`${f.title} ${turnSpan(Math.max(0, now.getTime() - Date.parse(c.since)))} ago`, ...told, ...waits, `${c.user ? "came" : "comes"} to you at ${at(c.userAt)}`].join(" · ");
}

/** An alarm as a card's mark says it (0205/D): the climb in parts. */
export interface BrokeMark {
  /** The alarm's name: the panel's row of it has the same. */
  readonly name: string;
  /** `Checks failed 25 min ago`, `Stalled for 18 min`. */
  readonly title: string;
  /** Who was told and who is next; null once it is the user's, or left. */
  readonly line: string | null;
  /** The user left it ("Leave it"): when. */
  readonly left: string | null;
  /** It has come to the user. */
  readonly user: boolean;
  /** A merge that waits, nothing broken. */
  readonly merge: boolean;
}

export function brokeMark(f: Fault, c: Climb, now: Date, left: string | null): BrokeMark {
  const at = (iso: string): string => clock(iso, now);
  const span = turnSpan(Math.max(0, now.getTime() - Date.parse(c.since)));
  const told = (["coordinator", "pm"] as const).flatMap((r) => (c.told[r] === undefined ? [] : [`${ROLE_WORDS[r]} was told at ${at(c.told[r])}`]));
  const next = c.next !== null && Date.parse(c.next.at) > now.getTime() ? c.next : null;
  const then =
    next !== null && told.length === 0
      ? `${ROLE_WORDS[next.role]} is told at ${at(next.at)}`
      : next?.role === "pm"
        ? `${ROLE_WORDS.pm} is next, at ${at(next.at)}`
        : `comes to you at ${at(c.userAt)}`;
  return {
    name: f.name,
    title: f.stall === true && left === null ? `${f.title} for ${span}` : `${f.title} ${span} ago`,
    line: left !== null || c.user ? null : [...told, then].join(" · "),
    left: left === null ? null : at(left),
    user: c.user,
    merge: f.merge === true,
  };
}

/** Who hears it after `role`, and when: the end of a message. `c` is the climb before this telling. */
export function nextWords(f: Fault, c: Climb, role: Role, now: Date): string {
  const at = (ms: number): string => clock(new Date(ms).toISOString(), now);
  if (role === "coordinator" && f.agents.some((a) => a.role === "pm" && a.thread !== null)) {
    return `Next: the PM hears it at ${at(Math.max(Date.parse(c.since) + (f.after ?? BROKE_MS) + PM_STEP_MS, now.getTime() + PM_STEP_MS))}.`;
  }
  const told = { ...c.told, [role]: now.toISOString() };
  const after = climbOf(f, { ...Object.fromEntries((["coordinator", "pm"] as const).flatMap((r) => (told[r] === undefined ? [] : [[toldKey(f, r), told[r]]]))), [f.key]: c.since }, now);
  const userAt = Date.parse(after?.userAt ?? c.userAt);
  return userAt <= now.getTime() ? "Next: the user has it now." : `Next: the user hears it at ${at(userAt)}.`;
}
