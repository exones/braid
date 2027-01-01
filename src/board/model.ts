import { type Github, type PullRequest } from "./github.js";
import type { Failure } from "./failure.js";
import type { Problem } from "../braids/readiness.js";
import { ideaPlanning, NO_T3, t3For, type T3, type T3Coordinator, type T3Thread } from "./t3.js";
import { finished, statusWord, stepsOf, type Status, type Step } from "../braids/brief.js";
import { braidStatuses, lastMove, statusOf, withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import type { Braid, Item, Source, Tree } from "../braids/store.js";
import { NO_INBOX, type InboxData } from "./inbox.js";
import { actOf, age, askerOf, BRAID_TO, handleOf, isQueued, isT3Request, isTimedWait, unblocksOf, type Act, type Request } from "../braids/requests.js";
import { openItemRequests, requestsOf, rowOf, type RequestRow, type RequestsView } from "./record.js";
import { reasonOf, type Pause } from "../braids/pauses.js";
import { holdAllView, startOff, type HoldAllView } from "./holdall.js";
import { despiteHold, heldItself, NO_FACTS, NO_TIME, switchOver, type HoldFacts } from "../braids/holds.js";
import { clock, heldMark, holdingOf, limitNeed, pauseView, phaseOf, stalledSince, stalledText, switchHolder, type HeldMark, type Holding, type PauseView } from "./pause.js";
import { isStale } from "../braids/stale.js";
import { addresseeOf, braidOfId, missedEta } from "./waits.js";
import { planOfBraid, planRuns } from "../braids/sprinters.js";
import { ESCALATED_WORDS, FORWARDED_WORDS, forwardedLine, pmLine, routeOf, throughPm, viaNote, type PmLine, type Routed, type Via } from "./pm.js";
import type { PlanRead } from "./plans.js";
import type { QueueEntry } from "../braids/plan.js";
import { programmeOfBraid, toProgrammes, type Programme } from "./programme.js";
import { decidedOf, questionsOf, type Decided, type Question } from "./questions.js";
import type { LimitsView } from "./limits.js";
import { LONG_MS, longTurnOf, type LongTurn } from "./long.js";
import type { BrokeMark, Climb, Fault } from "./climb.js";
import { CUT_OFF, GO_ON } from "./climb.js";
import { rowsOf, t3Waits, type AgentRow, type PanelRow } from "./rows.js";
import { agentsOf, alarmName, escalatedKey, nudgedKey, toldLine, hushed } from "./alarms.js";
import { runByProgramme } from "./pm.js";
import type { LongRun } from "../braids/longruns.js";
import { t3codeUrl } from "./marks.js";
import type { SnoozeMap } from "../braids/snooze.js";
import { snoozedNow, programmeOfRequest, programmeSnooze } from "./snoozed.js";

/**
 * Left to right (0162/D, 0205/D). A lane says how far a card is, from its work alone, never what it needs: that is its `need`, a
 * field beside the lane. Its name in code is the board's word where the meaning holds: In Progress is Working (a started braid, also one
 * that waits on purpose: `waitsOn`), Queued is the line in a programme's plan file (`queue`), Held a hold or a limit (`heldFrom` says
 * where release returns it), To Do is Not started (Planned above Backlog: `section`), Done holds the dropped ones too (`dropped`).
 */
export const LANES = ["In Progress", "Queued", "Held", "To Do", "Done"] as const;
export type Lane = (typeof LANES)[number];

/** The sections of Not started: the plan approved above an idea or outline. */
export type NotStarted = "Planned" | "Backlog";

/** Where a held braid goes back to on release: the line, Working, or Not started. */
export type HeldFrom = "Queued" | "In Progress" | "To Do";

/** A braid's place in its programme's line (the plan file's `queue:`, 0162/B): 1 is next. */
export interface QueueSlot {
  readonly place: number;
  readonly of: number;
  /** The programme's slug. */
  readonly programme: string;
  /** When it was queued (ISO); null when the line gives no time. */
  readonly since: string | null;
  /** An open wait for the PM's go recorded before 0171 (`braid wait --for pm`): read after the numbered places, "not in the line" (0171, decision 7). */
  readonly outside?: true;
  /** The row id the item is written as (`P73`, 0171 decision 10); absent for an item written as a braid number. */
  readonly row?: string;
}

/** Why a dropped item was dropped, and when (its `dropped` event on the record branch). */
export interface DroppedMark {
  readonly why: string;
  readonly at: string | null;
}

/**
 * Why a started braid waits on purpose, first match winning: `line` (it is in its programme's line while something of it still runs: it
 * goes back to the line after this step, 0171), `pm-go` (an open `braid wait --for pm` record from before 0171 of a braid in no running
 * programme), `pm` (a request of it to the PM), `braid` (a wait on another braid), `time` (a timed wait still ahead). An open set: 0135 adds `pace`.
 */
export type WaitsReason = "line" | "hold" | "pm-go" | "pm" | "braid" | "time" | (string & {});

/** What a Working card's waits badge says: "waits on the PM's go · since 3h · until 12-08 · <words>" (0145, 0162/D). */
export interface WaitsView {
  readonly reason: WaitsReason;
  /** The reason in words: `PM's go`, `the PM`, `braid 0306`, `until 18:00`. */
  readonly label: string;
  /** The coordinator's own words (what it waits for); null when it gave none. */
  readonly words: string | null;
  /** Since when (ISO) and its age (`3h`). */
  readonly since: string;
  readonly age: string;
  /** The until time (ISO) of a `PM's go` record; null when it has none. */
  readonly until: string | null;
  /** The until time has passed with the record open: the PM was reminded once. */
  readonly passed: boolean;
}

/** What an item shows as the reason it is on the user's side: a request's kind (`look`: a look request or an FYI, which blocks nothing), or a broke alarm. */
export type Reason = "question" | "decision" | "plan" | "action" | "look" | "checks failed" | "stalled" | "limit" | "long turn" | "unreadable";
/** A broke alarm, shown only after its condition has held for ten minutes; the rest are the other alarms the clock keeps (0205/B). */
export type BrokeReason = "checks failed" | "stalled" | "unreadable" | "resume" | "wait" | "pause" | "model" | "merge" | "long";
/** What is going on in Working: a worker agent, a reviewer, or only CI. */
export type Activity = "agent" | "review" | "checks";

/** What the user is asked, in one line. */
export interface Need {
  readonly kind: "review" | Reason;
  readonly text: string;
  /** `asked` for a request, `for` for a broke alarm or a long turn; the age reads "asked 35 min ago" or "for 14 min". */
  readonly verb: "asked" | "for";
  /** How long ago it was asked or began (`35m`, `2h`, `3d`); null when the time isn't known. */
  readonly age: string | null;
  /** When it was asked or began (ISO): the request's time or the alarm's first sighting; null when not known (an agent's pending question, a Done waiting for its merge). Notifications key on it. */
  readonly since: string | null;
  /** The stop-case key of a decision. */
  readonly key: string | null;
  /** The PR of a review. */
  readonly pr: number | null;
  /** The strand it belongs to (on a braid card); null for the braid's own request or an item. */
  readonly who: string | null;
  /** On a braid card: how many other strands have a need too. */
  readonly more: number;
  /** A request that reached the user's side from the PM: after a timeout, a gone PM thread, or the PM's `braid forward`. */
  readonly via?: Via;
  /** `pm`: the programme manager asks the user itself (`braid ask … --by pm`, or a programme request). */
  readonly by?: "pm";
  /** The T3 link of the thread behind the Thread button of this need's push: the PM's thread for a PM request or a forwarded one, else the asking thread; null when T3 doesn't list it. Set on a request's need and the PM's; absent on a broke alarm. */
  readonly link?: string | null;
  /** The request's code (`q-7f3k`), to name it in any thread; absent on a broke alarm. */
  readonly code?: string;
  /** The one handle the request is shown and copied as (`yellow-bear-5asx`, or `q-7f3k` for a record without words); set with `code`. */
  readonly handle?: string;
  /** The items answering it unblocks (`0072/B`, sorted), from `unblocksOf`; empty when nothing waits on it. Set with `code`. */
  readonly blocks?: readonly string[];
  /** What the user does about it: `decide`, `do` (an action), `merge` (a review) or `FYI` (kind `look`). Set with `code`. */
  readonly act?: Act;
  /** The request's context (Markdown), when it has one. Set with `code`. */
  readonly context?: string;
  /** The request's likely answers, lettered A to D in order, when it has them. Set with `code`. */
  readonly options?: readonly string[];
  /** The T3 link of the thread that asked (always the asker's, also when the PM forwarded it); null when T3 doesn't list it. Set with `code`. */
  readonly asking?: string | null;
  /** Why the stalled thread failed: `text` is then its few words, and the card shows its icon and, in a tooltip, `full`. */
  readonly failure?: Pick<Failure, "kind" | "full">;
  /** The braid is held or paused for a limit; `quiet`: a request the PM forwarded, which pushes only after the resume. */
  readonly held?: HeldMark;
  /** A T3 approval or question (0086/K): approved or answered in T3, with only the thread's link as its action. */
  readonly t3?: true;
  /** Of an alarm: who was told when and when it comes to the user (src/board/climb.ts). */
  readonly told?: string;
  /** The same in parts, for the card's mark. */
  readonly alarm?: BrokeMark;
  /** A second need shown under this one: a broken wait (past its estimate, or a gone addressee) on a braid that also has a question open; both need the user. */
  readonly also?: Need;
}

/** What Merge on request needs of an item with an open review request: what the confirmation shows, and why it can't be asked for yet. */
export interface MergeInfo {
  readonly pr: number;
  /** The head commit the request handed over (full sha); null when the request has none. */
  readonly head: string | null;
  /** The branch the PR merges into; null when GitHub wasn't read. */
  readonly target: string | null;
  readonly branch: string | null;
  readonly checks: PullRequest["checks"] | null;
  readonly runs: NonNullable<PullRequest["runs"]>;
  /** Why Merge is off (the tooltip reads `Merge: <reason>`); null when it can be asked for. */
  readonly reason: string | null;
}

/** What BRAID.md says about the coordinator and the main branch; the card's Start reads it. */
export interface StartContext {
  readonly main: string;
  /** The coordinator's provider instance and model from BRAID.md `models.coordinator`; null when it names none. */
  readonly expected: { readonly provider: string; readonly model: string } | null;
}

export const NO_START: StartContext = { main: "main", expected: null };

/** What Start on a braid needs: where the coordinator's worktree comes from, and why Start is off. */
export interface StartInfo {
  /** The branch the new worktree starts from, and the name of its branch. */
  readonly base: string;
  readonly branch: string;
  /** Whether the braid already has a braid branch; false: it is in braids/ on the main branch only, and the coordinator details or runs it from there. */
  readonly planned: boolean;
  /** `<provider> / <model>` from BRAID.md; null when BRAID.md names none. */
  readonly expected: string | null;
  /** Why Start is off (the tooltip reads `Start: <reason>`); null when it can be pressed. */
  readonly reason: string | null;
}

/** The coordinator thread of a braid (running, else idle), and a warning when it runs on another provider or model than BRAID.md names. */
export interface CoordinatorInfo {
  readonly link: string | null;
  readonly warning: string | null;
  /** The warning's alarm: who was told when and when it comes to the user. */
  readonly told?: string;
  readonly alarm?: BrokeMark;
}

export interface StrandCard {
  readonly id: string;
  readonly title: string;
  readonly status: Status;
  readonly lane: Lane;
  /** The branch the brief was read from; null for the working tree. */
  readonly branch: string | null;
  readonly pr: PullRequest | null;
  /** As the braid's (`BraidCard.pauseBroken`), of this item. */
  readonly pauseBroken?: true;
  /** As `BraidCard.heldMerge`, of this item. */
  readonly heldMerge?: BrokeMark;
  /** As `BraidCard.expected`, of this item. */
  readonly expected?: string;
  /** Why the item needs the user (null when nothing does, and on a Done item). */
  readonly reason: Reason | null;
  /** The request or alarm text with its age, in whatever lane the item is. */
  readonly need: Need | null;
  /** The key of an `ask:<key>` label (a decision expected at review); it never moves the lane. */
  readonly ask: string | null;
  /** Whether an agent of this strand runs (a worker or a reviewer). */
  readonly running: boolean;
  readonly activity: Activity | null;
  /** The T3 link of the agent thread (a worker's, else a reviewer's); null when none runs. */
  readonly thread: string | null;
  /** The role of that thread, from its title; null when there is no thread. */
  readonly threadRole: ThreadRole | null;
  /** The open review request, when there is one. */
  readonly merge: MergeInfo | null;
  /** When it became Done (the commit that set its status Done, ISO); null when it isn't Done or the date isn't known. */
  readonly doneAt: string | null;
  /** Its braid's pause (`braid pause`); null when the braid isn't paused or this item is Done. */
  readonly pause: PauseView | null;
  /** The open request the PM is handling (`--to pm`); the lane comes from the item's other state. */
  readonly pm: PmLine | null;
  /** The PM's oldest open request of its own on this item (`--by pm`). */
  readonly pmAsk: Need | null;
  /** Every open request of this strand that asks the user, the coordinator's and the PM's, a handover included, newest first; the card shows the newest question (0084/C). */
  readonly asks: readonly Need[];
  /** The sibling strands it is parked behind (`0078/M`): In Progress, nobody on it, nothing asked, and they aren't Done; null otherwise. */
  readonly waitingOn: string | null;
  /** The long turns of its threads (0086/J); none while held, paused or Done. Each pushes once. */
  readonly long: readonly LongTurn[];
  /** In Not started: Planned (plan approved) or Backlog (an idea or outline); null elsewhere. */
  readonly section: NotStarted | null;
  /** In Done as dropped: why and when; null for an item that wasn't dropped. */
  readonly dropped: DroppedMark | null;
}

/** The hold a braid has only because its programme, or everything, is held (0180). */
export interface HeldWith {
  /** `programme`: its programme's hold; `all`: Hold all. */
  readonly by: "programme" | "all";
  /** The held programme's slug; null for Hold all. */
  readonly programme: string | null;
  /** Hold all is on, over the programme's hold too. */
  readonly all: boolean;
  /** Since when (ISO); null when the hold says no time. */
  readonly since: string | null;
  readonly who: string;
  readonly words: string | null;
  readonly waitsFor: string | null;
  /** Something of it still runs: it stops after its current step and then waits in Queued. */
  readonly stopping: boolean;
  /** How the hold reached the braid's threads (0180/B: "1 of 2 threads answered"); absent when the board has no record of telling them. */
  readonly holding?: Holding;
}

export interface BraidCard {
  readonly id: string;
  readonly title: string;
  readonly status: Status;
  readonly lane: Lane;
  readonly labels: readonly string[];
  /** The branch the braid's own brief was read from; null for the working tree. */
  readonly branch: string | null;
  readonly pr: PullRequest | null;
  readonly reason: Reason | null;
  /** The most urgent need of the braid and its strands. */
  readonly need: Need | null;
  /**
   * The braid's pause itself needs the user: a weekly window, a failed or partial pause, a resume long overdue, or a stall it can't
   * sit out. Told from the pause, not from the needs shown, which may put a question on top or leave the alarm out (0205/D).
   */
  readonly pauseBroken?: true;
  /** The mark of a merge nobody asked for while the braid is held or paused (its story or final PR; a strand has its own). */
  readonly heldMerge?: BrokeMark;
  /** Failed checks a timed wait says are expected (0221): what failed, until when and why. The alarm is off meanwhile. */
  readonly expected?: string;
  /** A braid with strands: what it needs itself, beside the headline in `need`; absent for a story. */
  readonly ownNeed?: Need | null;
  readonly ask: string | null;
  /** Whether an agent of any strand runs; a coordinator on the braid branch never counts. */
  readonly running: boolean;
  readonly activity: Activity | null;
  readonly done: number;
  readonly total: number;
  /** A braid without strands whose brief has a Steps section: its boxes, in order. */
  readonly steps?: readonly Step[];
  readonly strands: readonly StrandCard[];
  /** The T3 link of the thread of a braid without strands; null for a braid with strands. */
  readonly thread: string | null;
  readonly threadRole: ThreadRole | null;
  /** The open review request of the braid itself (a story, or a goal's final PR). */
  readonly merge: MergeInfo | null;
  readonly start: StartInfo;
  /** The braid's coordinator thread, running or idle; null when it has none. */
  readonly coordinator: CoordinatorInfo | null;
  /** A Working braid nothing is moving (src/braids/stale.ts, 0174/B); absent otherwise. A marker, not a lane. */
  readonly stale?: true;
  /** A Done card's idle coordinator thread link, kept for the Done push only (`coordinator` stays null there); absent otherwise. */
  readonly doneLink?: string;
  /** When it became Done: the commit that set its own brief Done, else its newest strand's (ISO); null when it isn't Done or the date isn't known. */
  readonly doneAt: string | null;
  /** The braid's pause (`braid pause`); null when it isn't paused or is Done. */
  readonly pause: PauseView | null;
  /** A request the PM is handling: the braid's own, else the first strand's. */
  readonly pm: PmLine | null;
  /** The PM's oldest open request of its own: on the braid itself, else the first strand's. */
  readonly pmAsk: Need | null;
  /** Every open request of this braid itself (a strand's are on the strand) that asks the user, the coordinator's and the PM's, a handover included, newest first; the card shows the newest question (0084/C). */
  readonly asks: readonly Need[];
  /** The slug of the programme whose plan lists this braid (the 🧭 tag); null for none. */
  readonly programme: string | null;
  /** The hold file can't be read (0086/F): whether this braid is held is unknown, and nothing is sent for it. */
  readonly holdFile?: string;
  /** Open requests this braid's coordinator (or a strand's) put to another braid; they don't ask the user. */
  readonly waits: readonly RequestRow[];
  /** The long turns of the braid's own threads (a strand's are on the strand); none while held, paused or Done. */
  readonly long: readonly LongTurn[];
  /** The size valve's mark (src/board/valve.ts) when the coordinator's thread is long or its context large, or its hand-off is pending; absent otherwise. */
  readonly valve?: string | null;
  /** "Too much for one thread" (src/board/sweep-queue.ts), while the coordinator's open work stays high; absent otherwise. */
  readonly swamped?: string | null;
  /** Started, nothing of it running, and waiting on purpose (0145, the badge of 0162/D): on a Working card, or kept as a line on a card that needs you; null otherwise. */
  readonly waitsOn: WaitsView | null;
  /** In the Queued lane, held from it or not: its place in its programme's line (the plan file's `queue:`); null when it isn't in a line. */
  readonly queue: QueueSlot | null;
  /** In Held: the lane release gives back (Queued, Working, Not started); null elsewhere. */
  readonly heldFrom: HeldFrom | null;
  /** In Held for a provider's usage limit rather than a hold: the provider instance whose limit it waits for; null otherwise. */
  readonly heldByLimit: string | null;
  /** In Not started: Planned (plan approved) or Backlog (an idea or outline); null elsewhere. */
  readonly section: NotStarted | null;
  /** In Done as dropped: why and when; null for a braid that wasn't dropped. */
  readonly dropped: DroppedMark | null;
  /** On a Working card (0135/N): what the pace's order reads of it, and whether an agent or a run works on it now (absent while T3 isn't read); absent elsewhere (src/board/rank.ts). */
  readonly rank?: { readonly startedAt?: number; readonly left: number };
  readonly atWork?: boolean;
  /** It is at work by the PM's live check alone: no thread of its own runs. */
  readonly pmCheck?: true;
  /** A started Working card of a running programme not yet going back to the line: it offers "Back to the queue" (0171). */
  readonly requeue?: true;
  /** The switch over this braid (0180): its programme's hold or Hold all, whatever lane it is in; absent when neither holds it. A hold of its own is `pause`. */
  readonly heldWith?: HeldWith;
  /** On a Working card: when the oldest turn of its threads that runs now began (ISO): a turn runs, so the braid is at work (src/board/rank.ts); absent when T3 doesn't say. */
  readonly stepSince?: string;
  /** It runs while its programme (null: Hold all) stays held: let go alone ("Only <n>"), since when (ISO). Absent otherwise. */
  readonly despite?: { readonly programme: string | null; readonly since: string };
  /** A held card of a running programme: the lane it was held from and where Go will put it (0171). */
  readonly heldNote?: { readonly was: string; readonly go: string };
  /** Its open questions (its strands' too) the user snoozed (0183/C), soonest end first: the card keeps the lane it has without them and shows the badge. Absent: none. */
  readonly snoozed?: readonly SnoozedMark[];
}

/** A snoozed question as a card's badge says it: "question snoozed until Mon 28 Dec". */
export interface SnoozedMark {
  readonly handle: string;
  readonly item: string;
  /** Until when (ISO). */
  readonly until: string;
  /** Its own snooze, or its programme's. */
  readonly by: "question" | "programme";
}

/** A plan row in a programme's line with no braid card to show for it yet (0171, decision 10): `P73 · not planned yet`, `planning` while its braid is. */
export interface QueueRow {
  readonly row: string;
  readonly title: string;
  /** The row's braid while it is being planned (Backlog); null when it has none. */
  readonly braid: string | null;
  readonly programme: string;
  readonly place: number;
  readonly of: number;
}

export interface BoardData {
  /** The repository folder name, shown in the header. */
  readonly repo: string;
  readonly lanes: readonly Lane[];
  /** Whether GitHub could be read; when not, lanes come from the stored states. */
  readonly github: Github["status"];
  /** Whether T3 could be read; when not, no agent states show. */
  readonly t3: T3["status"];
  readonly braids: readonly BraidCard[];
  /** The rows of the lines that have no braid card yet, or one still being planned (0171): cards of the Queued lane. */
  readonly queueRows?: readonly QueueRow[];
  /** The programmes of the project (its `pm/*` plans), done and stopped ones included; the panel shows the others. */
  readonly programmes: readonly Programme[];
  /** The panel's rows that aren't questions, the alarms still with agents, and the braids whose agents T3 can't say (src/board/rows.ts). Absent: a board that doesn't work them out. */
  readonly rows?: readonly PanelRow[];
  readonly withAgents?: readonly AgentRow[];
  readonly unsure?: readonly string[];
  /** What the Questions panel lists: the open requests that are the user's, ranked (src/board/questions.ts). */
  readonly questions: readonly Question[];
  /** The answered requests of braids and programmes, newest first. */
  readonly decided: readonly Decided[];
  /** The open inbox entries: leftovers and ideas, read only. Not a lane. */
  readonly inbox: InboxData;
  /** True when this answer goes to the Tailscale listener (the phone): there the server refuses `open`. The server sets it per listener; `toBoard` says false. */
  readonly remote: boolean;
  /** What stops this folder from working as a braid project (docs/board.md, "Not ready"); empty when nothing does. The board is served anyway. */
  readonly problems: readonly Problem[];
  /** Why `.braid/pauses.json` was read as no pauses (or some left out); null when it read cleanly or is missing. */
  readonly pausesNote: string | null;
  /** Hold all (0086/F): what it would hold here, and how far the one that is on got; empty while the hold file is unreadable. */
  readonly holdAll?: HoldAllView;
  /** Warnings that do not make the project not ready (docs/board.md, "Claude wait settings"); empty when there are none. */
  readonly warnings: readonly string[];
  /** Each provider's reading and chip state against its threshold (docs/board.md, "Provider limits"); null when not read. */
  readonly limits: LimitsView | null;
}

export interface ItemDetail {
  readonly id: string;
  readonly title: string;
  readonly status: Status;
  readonly lane: Lane;
  readonly labels: readonly string[];
  readonly dependencies: readonly string[];
  readonly order: number | null;
  readonly delivery: string | null;
  readonly folder: string;
  /** The branch the brief, report and logs were read from; null for the working tree. */
  readonly branch: string | null;
  readonly pr: PullRequest | null;
  readonly reason: Reason | null;
  readonly need: Need | null;
  readonly ask: string | null;
  readonly running: boolean;
  readonly activity: Activity | null;
  readonly thread: string | null;
  readonly threadRole: ThreadRole | null;
  readonly merge: MergeInfo | null;
  readonly pause: PauseView | null;
  readonly pm: PmLine | null;
  /** The PM's oldest open request of its own on this item (`--by pm`). */
  readonly pmAsk: Need | null;
  /** Every open request of this item that asks the user, the coordinator's and the PM's, a handover included, newest first; the card shows the newest question (0084/C). */
  readonly asks: readonly Need[];
  readonly brief: string;
  readonly report: string | null;
  readonly logs: readonly { readonly name: string; readonly text: string }[];
  /** The item's requests: open, waiting on another braid, and closed (newest first); a braid's include its strands'. */
  readonly requests: RequestsView;
  /** The braid the item belongs to (the item itself for a braid). */
  readonly braid: BraidCard;
}

/** The lane a status shows in: Backlog and Planned in To Do (Not started), Working in In Progress, Dropped in Done (0162 decision 19). */
export function laneOfStatus(word: Status): Exclude<Lane, "Held" | "Queued"> {
  const status = statusWord(word) ?? word;
  return status === "Backlog" || status === "Planned" ? "To Do" : status === "Working" ? "In Progress" : "Done";
}

/** The Not started section a status shows in: null for the others. */
export const sectionOf = (word: Status): NotStarted | null => {
  const status = statusWord(word) ?? word;
  return status === "Backlog" ? "Backlog" : status === "Planned" ? "Planned" : null;
};

/** Why and when an item was dropped, from its `dropped` event; null when the last move isn't a drop or it isn't Dropped. */
export function droppedOf(status: Status, life: Lifecycle | undefined): DroppedMark | null {
  if (status !== "Dropped") {
    return null;
  }
  const move = lastMove(life);
  return move?.kind === "dropped" ? { why: move.why, at: move.at } : { why: "", at: null };
}

/** How long a broke condition must have held before it shows. */
export const BROKE_MS = 10 * 60_000;

/** The stall's one red line once the board's nudge didn't help (0071/C). */
const AFTER_NUDGE = "Stalled after a nudge: the coordinator stopped and nothing was asked";

/** What derive needs besides the item itself: the open requests, the clock and the alarm clock. */
export interface Signals {
  readonly now: Date;
  /** When the board first saw this thread waiting in T3; null before it was written down. */
  readonly waitSeen?: (thread: string) => string | null;
  /** The coordinators' open requests by item id, the newest of each; read through `open` when that is set (it holds them all). */
  readonly requests: ReadonlyMap<string, Request>;
  /** The PM's own open requests on an item (`by: pm`), by item id, the newest of each. Absent: none. */
  readonly asks?: ReadonlyMap<string, Request>;
  /** Every open request on an item, of both askers (the board orders them itself). Absent: those of `requests` and `asks`. */
  readonly open?: readonly Request[];
  /** The open requests addressed to another braid's coordinator, which aren't the user's: the asking braid's card shows them. Absent: none. */
  readonly waits?: readonly Request[];
  /** The closed requests (answered, withdrawn, met), the ones whose PR just merged or closed included; the details panel's Requests tab lists them. Absent: none. */
  readonly closed?: readonly Request[];
  /** The open programme requests (`pm/<slug>`). Absent: none. */
  readonly programmes?: readonly Request[];
  /**
   * What an alarm shows now, read from the clock: when its condition began (ISO) once it has held for ten minutes (a stall with
   * a fault: and its first agent had ten minutes too), else null. It writes nothing. The conditions a derivation saw come
   * back as `alarms`; one step after it (`ReadSignals.commit`) starts, keeps or drops the clock's times.
   */
  readonly alarm: (id: string, reason: BrokeReason, holds: boolean | null, fault?: Fault) => string | null;
  /** How far the alarm of a fault has come (src/board/climb.ts); null while that isn't known. Absent: no clock. */
  readonly climb?: (fault: Fault) => Climb | null;
  /** A stall of this alarm id that was nudged and ended with nothing changed: it shows nowhere until something changes. Absent: none. */
  readonly silenced?: (id: string) => boolean;
  /** Whether the user left this fault ("Leave it" in the panel). Absent: none. */
  readonly left?: (fault: Fault) => boolean;
  /** When the user left it; null when not left. */
  readonly leftAt?: (fault: Fault) => string | null;
  /** Set while one braid is derived: its alarms send nothing (`hushed`, src/board/alarms.ts). */
  readonly hush?: "all" | "paused" | "soft" | undefined;
  /** The failures of idle threads by thread id (src/board/failure.ts); a stall names its thread's. Absent: none. */
  readonly failures?: ReadonlyMap<string, Failure>;
  /** Whether the stall of this alarm id was nudged (and so is shown as the stall after a nudge). Absent: never. */
  readonly nudged?: (id: string) => boolean;
  /** When the item whose brief is in `folder` became Done (ISO; the commit that set `status: Done`), or null when it isn't known. Absent: no dates. */
  readonly doneAt?: (folder: string, source: Source | null) => string | null;
  /** The paused braids by number (`.braid/pauses.json`). Absent: none. */
  readonly pauses?: ReadonlyMap<string, Pause>;
  /** Why the pauses file was read as no pauses; null or absent when it read cleanly. */
  readonly pausesNote?: string | null;
  /** When the board first saw this run of a thread (ISO), from the alarm clock. Absent: never. */
  readonly turnSeen?: (thread: string, run: string) => string | null;
  /** The declared long runs by thread (`braid long`). Absent: none. */
  readonly longRuns?: ReadonlyMap<string, LongRun>;
  /** The plans of the project's programmes (`pm/*` branches). Absent: none. */
  readonly plans?: readonly PlanRead[];
  /** What the holds are read from besides the records and the plans (0180): the last releases, the braids let run, Hold all. Absent: nothing of it. */
  readonly holdFacts?: HoldFacts;
  /** When a braid last moved (ms): its branches' commits, logs and record events (src/braids/stale.ts). Absent: nothing is marked stale. */
  readonly lastActivity?: (braid: Braid) => number | null;
  /** Each item's lifecycle events from the record branch (`lifecycle/`), by item id. Absent: none. */
  readonly lifecycle?: ReadonlyMap<string, Lifecycle>;
  /** What answering a request unblocks (`deriveBoard` sets it from the braids and the open requests). Absent: nothing. */
  readonly unblocks?: (r: Request) => readonly string[];
  /** When the board first saw check `name` of item `key` fail, in this red spell; now, when it hasn't yet. Absent: unknown (0221). */
  readonly redSince?: (key: string, name: string) => string;
  /** The user's last snooze event of each question (by code) and programme (`pm/<slug>`), from `snoozes/` (0183/C); read through `snoozedNow` (src/board/snoozed.ts). Absent: none. */
  readonly snoozes?: SnoozeMap;
}

/** A broke condition a derivation saw: `holds` false drops its clock time, true starts or keeps it, null (not known) neither. */
export interface Alarm {
  /** The alarm's id; for `turn`, the thread. */
  readonly id: string;
  /** `turn`: a turn under way, whose first sighting the clock keeps (`run` names it). */
  /** `waits`: the threads that wait in T3 now (`live`), for the first sighting of each (0205/C). */
  /** `red`: the failing checks of an item's PR now (`live`), for the first sighting of each (0221). */
  readonly reason: BrokeReason | "turn" | "turns" | "waits" | "red";
  readonly holds: boolean | null;
  /** What it is and who hears it (src/board/climb.ts); absent: nobody is told. */
  readonly fault?: Fault;
  readonly run?: string;
  /** Its braid is held, paused, snoozed or not active: nothing is sent, and the marks stay. */
  readonly quiet?: boolean;
  /** `turns`: every turn under way (`<thread>@<run>`), so the keys of the ended ones go. `red`: the failing checks. */
  readonly live?: readonly string[];
  /** `red`: the checks that passed now; the next failure of one counts as new. */
  readonly passed?: readonly string[];
  /**
   * A stall whose nudge outlives an end of the stall (a programme's): what the programme looks like now. The nudge is re-armed
   * only when this changes; absent, the end of the stall re-arms it.
   */
  readonly state?: string;
}

/**
 * The one way an alarm is raised: it asks the clock what the alarm shows and notes its condition in `out`, for the step after the
 * derivation. `holds` says whether the fault is there, `off` whether something else keeps the alarm off (a question, the line, the
 * braid's status, a pause). A hushed braid (`hushed`) sends nothing, and what keeps its alarm off leaves the clock and the marks as
 * they are (null): only a fault that is over (`holds` false) drops them.
 */
export type Raise = (id: string, reason: BrokeReason, holds: boolean | null, fault?: Fault, state?: string, off?: boolean) => string | null;

export const raiseTo =
  (sig: Signals, out: Alarm[]): Raise =>
  (id, reason, condition, fault, state, off) => {
    const quiet = hushed(sig, reason);
    const holds = off !== true || condition === false ? condition : quiet ? null : false;
    out.push({ id, reason, holds, ...(fault === undefined ? {} : { fault }), ...(state === undefined ? {} : { state }), ...(quiet ? { quiet: true } : {}) });
    return sig.alarm(id, reason, holds, fault);
  };

export function noSignals(): Signals {
  return { now: new Date(), requests: new Map(), alarm: () => null };
}

export interface Derived {
  readonly lane: Lane;
  readonly pr: PullRequest | null;
  readonly reason: Reason | null;
  readonly need: Need | null;
  /** As `BraidCard.pauseBroken`. */
  readonly pauseBroken?: true;
  /** As `BraidCard.heldMerge`. */
  readonly heldMerge?: BrokeMark;
  /** As `BraidCard.expected`. */
  readonly expected?: string;
  readonly ask: string | null;
  /** The agents of the item that run now. */
  readonly agents: readonly T3Thread[];
  readonly activity: Activity | null;
  readonly pause: PauseView | null;
  readonly pm: PmLine | null;
  /** The PM's oldest open request of its own on this item (`--by pm`). */
  readonly pmAsk: Need | null;
  /** Every open request of the item that asks the user, newest first. */
  readonly asks: readonly Need[];
  /** As `StrandCard.waitingOn`; null for a braid. */
  readonly waitingOn: string | null;
  /** The broke conditions this derivation saw; nothing is written for them until the step after it. */
  readonly alarms: readonly Alarm[];
  /** The long turns of the item's threads. */
  readonly long: readonly LongTurn[];
}

const plain = { key: null, pr: null, who: null, more: 0 } as const;

/** The need of an item whose brief can't be read (0150): an alarm of every read, with no time and no request, so it pushes nothing. */
function unreadableOwn(item: Item, id: string, sig: Signals, t3: T3, raise: Raise): Own {
  const u = item.unreadable;
  const what = `${u?.file ?? `${item.folder}/brief.md`}: ${u?.reason ?? "unreadable"}`;
  const text = `Brief can't be read: ${what}. Run braid check and fix it`;
  const agents = agentsOf(id.slice(0, 4), sig, t3);
  const fault: Fault | undefined = agents === undefined ? undefined : { name: alarmName(id, "brief"), key: `${id} unreadable`, who: id, title: "Brief unreadable", wrong: `has a brief that can't be read (${what})`, todo: "Run braid check and fix it.", agents };
  raise(id, "unreadable", agents === undefined ? null : true, fault);
  return { reason: "unreadable", need: { ...plain, kind: "unreadable", text, verb: "for", age: null, since: null, ...toldLine(sig, fault) } };
}

/**
 * The T3 link of a thread: T3's own when it lists the thread, else built from the thread id with the environment
 * of another listed thread (a link is `<base>/<env>/<thread>`); null when neither can be done.
 */
export function linkOfThread(t3: T3, thread: string | null | undefined): string | null {
  if (thread === null || thread === undefined || thread === "") {
    return null;
  }
  const known = t3.links?.get(thread);
  if (known !== undefined) {
    return known;
  }
  const other = [...(t3.links?.values() ?? [])].find((l) => t3codeUrl(l) !== null);
  return other === undefined ? null : other.replace(/[^/]+\/?$/, encodeURIComponent(thread));
}

/** The context and options a request carries, as a need has them; nothing for a request without. */
const said = (r: Request): Pick<Need, "context" | "options"> => ({ ...(r.context === undefined ? {} : { context: r.context }), ...(r.options === undefined ? {} : { options: r.options }) });

function needOfRequest(r: Request, now: Date, routed: Routed, t3: T3, blocks: readonly string[] = []): Need {
  const text = r.kind === "review" && r.pr !== undefined ? `Merge PR #${r.pr}` : r.text;
  const ids = { code: r.code, handle: handleOf(r), blocks, act: actOf(r.kind), ...said(r) } as const;
  if ("via" in routed) {
    const link = linkOfThread(t3, routed.via === "forwarded" ? r.pm : r.thread);
    return { kind: r.kind, text: `${routed.words} ${text}${viaNote(routed.via, r, now)}`, verb: "asked", age: age(r.at, now), since: routed.since, key: r.key ?? null, pr: r.pr ?? null, who: null, more: 0, via: routed.via, link, ...ids, asking: linkOfThread(t3, r.thread) };
  }
  // A T3 approval or question (0086/K) is the waiting thread's, said as it is; it opens that thread.
  if (isT3Request(r)) {
    return { kind: r.kind, text, verb: "asked", age: age(r.at, now), since: r.at, key: null, pr: null, who: null, more: 0, link: linkOfThread(t3, r.thread), ...ids, asking: linkOfThread(t3, r.thread), t3: true };
  }
  // A coordinator's action says who asks, as the PM's does.
  return { kind: r.kind, text: r.kind === "action" ? `${ACTION_WORDS} ${text}` : text, verb: "asked", age: age(r.at, now), since: r.at, key: r.key ?? null, pr: r.pr ?? null, who: null, more: 0, link: linkOfThread(t3, r.thread), ...ids, asking: linkOfThread(t3, r.thread) };
}

/** The held mark of a request of this item: absent unless its braid is held or paused. */
const markOf = (r: Request, sig: Pick<Signals, "pauses">): { readonly held?: HeldMark } => {
  const p = sig.pauses?.get(r.id.slice(0, 4));
  return p === undefined ? {} : { held: heldMark(p, r.forwarded !== undefined) };
};

/** A forwarded request as the programmes panel shows it: the PM asking the user, opening the PM's thread. */
export function needOfForward(r: Request, now: Date, t3: T3, blocks: readonly string[] = [], sig: Pick<Signals, "pauses"> = {}): Need {
  const text = r.kind === "review" && r.pr !== undefined ? `${askWords(r.kind)} merge PR #${r.pr}` : `${askWords(r.kind)} ${r.text}`;
  return { kind: r.kind, text: `${text}${viaNote("forwarded", r, now)}`, verb: "asked", age: age(r.forwarded ?? r.at, now), since: r.forwarded ?? r.at, key: r.key ?? null, pr: r.pr ?? null, who: null, more: 0, via: "forwarded", link: linkOfThread(t3, r.pm), code: r.code, handle: handleOf(r), blocks, act: actOf(r.kind), ...said(r), asking: linkOfThread(t3, r.thread), ...markOf(r, sig) };
}

/** What a coordinator's action starts with on its need line. */
const ACTION_WORDS = "The coordinator asks you to:";

/** "The PM asks you: …", or "The PM asks you to: …" for something only the user can do. */
export const askWords = (kind: Request["kind"]): string => (kind === "action" ? "The PM asks you to:" : "The PM asks you:");
/** An FYI's text without the ask's own words ("The PM asks you:", an escalation's, a forward's): it asks nothing. */
export function withoutAskWords(text: string): string {
  const words = [askWords("look"), ESCALATED_WORDS, FORWARDED_WORDS].find((w) => text.startsWith(`${w} `));
  return words === undefined ? text : text.slice(words.length + 1);
}

/** The PM's own request as a need: always on the user's side, pushed at once. */
export function needOfAsk(r: Request, now: Date, t3: T3, who: string | null = null, blocks: readonly string[] = []): Need {
  return { kind: r.kind === "review" ? "question" : r.kind, text: `${askWords(r.kind)} ${r.text}`, verb: "asked", age: age(r.at, now), since: r.at, key: r.key ?? null, pr: null, who, more: 0, by: "pm", link: linkOfThread(t3, r.thread), code: r.code, handle: handleOf(r), blocks, act: actOf(r.kind), ...said(r), asking: linkOfThread(t3, r.thread) };
}

/** The pause a braid's card shows as its own: a hold of its own or a limit; null for one held only by a switch (`heldWith`), which keeps its lane. */
const ownPause = (key: string, sig: Signals): Pause | null => {
  const p = sig.pauses?.get(key.slice(0, 4));
  return p !== undefined && heldItself(p) ? p : null;
};

/** The words of the `hold` badge: a braid whose programme is held while something of it still runs (0180). */
export const STOPPING_WORDS = "stopping for the hold";

/** What a switch does to a card (0180): the hold over it, or that it runs despite one. */
function switchOf(number: string, lane: Lane, sig: Signals, t3: T3): Pick<BraidCard, "heldWith" | "despite"> {
  if (lane === "Done") {
    return {};
  }
  const facts = sig.holdFacts ?? NO_FACTS;
  const mine = sig.pauses?.get(number);
  const pauses = [...(sig.pauses?.values() ?? [])];
  const p = mine === undefined || mine.via !== undefined ? mine : switchOver(number, pauses, sig.plans ?? [], sig.now, facts);
  if (p?.via === undefined) {
    const free = despiteHold(number, pauses, sig.plans ?? [], facts, sig.now);
    return free === null ? {} : { despite: { programme: free.programme, since: free.at } };
  }
  return {
    heldWith: {
      by: p.via, programme: p.programme ?? null, all: p.via === "all" || p.heldAll !== undefined, since: p.run === NO_TIME ? null : p.at, who: switchHolder(p), words: (p.words ?? "").trim() === "" ? null : (p.words ?? null), waitsFor: p.waitsFor ?? null,
      stopping: lane === "In Progress" && mine?.via !== undefined && t3.status.state === "ok",
      ...((p.targets ?? []).length === 0 ? {} : { holding: holdingOf(p) }),
    },
  };
}

/** Whether the braid of this item is paused or held (either reason). */
const pausedBraid = (key: string, sig: Signals): boolean => sig.pauses?.has(key.slice(0, 4)) === true;

function activityOf(agents: readonly T3Thread[], pr: PullRequest | null): Activity | null {
  // A researcher is no review: alone or beside a worker it reads as a running agent.
  if (agents.some((t) => t.role === "worker") || (agents.length > 0 && !agents.some((t) => t.role === "reviewer"))) {
    return "agent";
  }
  return agents.length > 0 ? "review" : pr?.state === "open" && pr.checks === "pending" ? "checks" : null;
}

/** What an item's open requests make of its card: the ones asking the user, and the quiet line of one the PM has. */
interface Asking {
  /** Every request that asks the user, newest first by when it reached them. */
  readonly user: readonly Need[];
  /** The newest the PM forwarded through its programme, else the newest still with the PM; only while none of the coordinator's asks the user. */
  readonly pm: PmLine | null;
  /** Whether the coordinator has any request open (the PM's included), and whether the PM has one of its own. */
  readonly coordinator: boolean;
  readonly own: boolean;
  /** Every open request of the item, snoozed and with the PM included; and the one the unforwarded PM line is of. */
  readonly all: readonly Request[];
  readonly lined: Request | undefined;
}

/**
 * Whether the request is for this merge (0205/G): one done when the PR merges, or a review naming no other PR. Every other
 * request of the item leaves the merge asked by nobody, and an FYI asks nothing, also one done at the merge.
 */
const forMerge = (r: Request, pr: number): boolean => r.kind !== "look" && (r.doneWhen === `pr:${pr}` || (r.kind === "review" && (r.pr ?? pr) === pr && !/^pr:/.test(r.doneWhen)));

function asksOf(key: string, sig: Signals, t3: T3): Asking {
  const mine = openItemRequests(sig).filter((r) => r.id === key);
  const paused = pausedBraid(key, sig);
  const user: Need[] = [];
  let away: Request | undefined;
  let toPm: Request | undefined;
  let withPm = 0;
  let coordinators = false;
  let asked = false;
  for (const r of mine) {
    const blocks = sig.unblocks?.(r) ?? [];
    // A snoozed question (0183/C) asks nobody until its time: out of the lane and the needs, still asked, so nothing reads stalled.
    if (snoozedNow(r, sig) !== null) {
      coordinators = coordinators || (askerOf(r) === "coordinator" && r.kind !== "look");
      continue;
    }
    if (askerOf(r) === "pm") {
      user.push({ ...needOfAsk(r, sig.now, t3, null, blocks), ...markOf(r, sig) });
      continue;
    }
    // An FYI alone is no ask: it holds neither the item's stall nor its programme's (a forwarded one or one to the PM still does).
    coordinators = coordinators || r.kind !== "look";
    const routed = routeOf(r, sig.now, t3, paused);
    // A forwarded request of a braid a programme runs is the PM asking the user: the programmes panel shows it, the card keeps its lane and says so quietly.
    if (throughPm(r, routed, sig.plans, sig.closed)) {
      away = r;
      coordinators = true;
    } else if (!("via" in routed) && routed.to === "pm") {
      // A request to the PM leaves the lane alone until it reaches the user's side; meanwhile something is asked, so nothing reads stalled.
      toPm = r;
      withPm += 1;
      coordinators = true;
    } else {
      // An FYI blocks nothing: it neither asks nor hides the PM's line (it shows as a line of its own, below).
      asked = asked || r.kind !== "look";
      user.push({ ...needOfRequest(r, sig.now, routed, t3, blocks), ...markOf(r, sig) });
    }
  }
  user.sort((a, b) => (b.since ?? "").localeCompare(a.since ?? ""));
  const pm = asked ? null : away !== undefined ? withOthers({ ...forwardedLine(away, sig.now), ...markOf(away, sig) }, withPm) : toPm !== undefined ? withOthers(pmLine(toPm, sig.now), withPm - 1) : fyiLineOf(user);
  return { user, pm, coordinator: coordinators, own: mine.some((r) => askerOf(r) === "pm" && r.kind !== "look"), all: mine, lined: away === undefined ? toPm : undefined };
}

/** A PM line that says how many requests are with the PM beside the one it shows. */
const withOthers = (line: PmLine, more: number): PmLine => (more > 0 ? { ...line, more } : line);

/** Whether the line is of a request the PM is handling (not one forwarded to the user, and no FYI). */
const atPm = (line: PmLine | null): line is PmLine => line !== null && line.forwarded !== true && line.fyi !== true;

/**
 * A braid card's PM line (its own, else a strand's) counting what the PM has over the braid and its strands: each shows one
 * request and says how many more, so the card adds them up. A forwarded line's own request is the user's, so its count is
 * only of those still with the PM.
 */
function braidPmLine(own: PmLine | null, strands: readonly { readonly pm: PmLine | null }[]): PmLine | null {
  const lines = [own, ...strands.map((s) => s.pm)];
  const shown = own ?? lines.find((l) => l !== null) ?? null;
  const count = lines.reduce((n, l) => n + (atPm(l) ? 1 : 0) + (l?.more ?? 0), 0);
  return shown === null || shown.fyi === true ? shown : withOthers(shown, atPm(shown) ? count - 1 : count);
}

/**
 * The card's quiet line for the newest open FYI, while nothing else asks (a question shows as the need, with the FYI among
 * the item's requests): an FYI blocks nothing, so it never moves the card (D0149.1).
 */
function fyiLineOf(user: readonly Need[]): PmLine | null {
  const fyi = user.find((n) => n.kind === "look");
  if (fyi === undefined || user.some((n) => n.kind !== "look" && n.kind !== "review")) {
    return null;
  }
  // The line says FYI itself, so the ask's own words go.
  const said = withoutAskWords(fyi.text);
  return { text: `${fyi.by === "pm" ? "FYI from the PM" : "FYI"}: ${said}`, age: fyi.age ?? "", since: fyi.since ?? "", kind: "look", fyi: true, ...(fyi.context === undefined ? {} : { context: fyi.context }) };
}

/**
 * The need of the requests that ask: the newest of any request but a handover or an FYI, whatever handover is open beside it;
 * a handover alone too, its need saying "Merge PR #n" (D46, amended by D124). An FYI alone gives none (D0149.1). Null when none asks.
 * No request moves a card (0205/D).
 */
function headline(user: readonly Need[]): Own | null {
  const question = user.find((n) => n.kind !== "review" && n.kind !== "look");
  if (question !== undefined) {
    return asking(question);
  }
  const review = user.find((n) => n.kind === "review");
  return review === undefined ? null : { reason: null, need: review };
}

/** The reason and need an item or a braid shows once something asks for the user; with the agents and activity a wrap-up's derive read. */
interface Own {
  readonly reason: Reason | null;
  readonly need: Need | null;
  readonly agents?: readonly T3Thread[];
  readonly activity?: Activity | null;
}

const asking = (need: Need): Own => ({ reason: need.kind as Reason, need });

/** The stall steps of an item, or of a braid's coordinator: the stall, a broken wait, the pause's limit. */
interface Stalls {
  readonly stall: Need | null;
  readonly broken: Need | null;
  readonly limit: Need | null;
  /** The paused braid's resume is 25 min overdue. */
  readonly overdue: Need | null;
  /** The braid itself (not a strand), with no coordinator or agent of it at work: its overdue resume shows whatever is open. */
  readonly idle: boolean;
}

/**
 * Why the thread behind a stall failed: for an item, its newest idle worker's; else (and for the braid's own stall) the braid's
 * coordinator's, while no coordinator of it runs.
 */
function failureFor(key: string, braidLevel: boolean, sig: Signals, t3: T3): Failure | undefined {
  const worker = braidLevel ? undefined : t3.idle?.get(key)?.[0];
  const of = worker === undefined ? undefined : sig.failures?.get(worker.id);
  if (of !== undefined) {
    return of;
  }
  const number = key.slice(0, 4);
  const coordinator = t3.coordinators?.has(number) === true ? undefined : t3.idleCoordinators?.get(number);
  return coordinator === undefined ? undefined : sig.failures?.get(coordinator.id);
}

/**
 * The steps `derive` and `toCard` share. `id` is the stall alarm's id, `holds` whether nobody works and nothing was asked, `words` what the
 * stall says. A paused braid isn't stalled while the pause lasts; once its resume is 25 min overdue it is, at once, naming the pause. A braid
 * (not a strand) also reads a broken wait and the pause's limit. `awake` is T3 as read, which says who works on the braid
 * when `t3` leaves some out (a goal's wrap-up).
 */
function stallsOf(o: { readonly id: string; readonly key: string; readonly holds: boolean | null; readonly off: boolean; readonly words: string; readonly waiting: boolean }, sig: Signals, t3: T3, raise: Raise, awake: T3 = t3): Stalls {
  const number = o.key.slice(0, 4);
  const braid = !o.key.includes("/");
  const paused = sig.pauses?.get(number) ?? null;
  const agents = agentsOf(number, sig, awake);
  const failure = failureFor(o.key, o.id.endsWith(" coordinator"), sig, t3);
  const stallFault: Fault | undefined = agents === undefined ? undefined : {
    name: alarmName(o.key, "stall"), key: `${o.id} stalled`, who: o.key, title: "Stalled", stall: true,
    wrong: "looks idle: no running agent, no open request or wait, no hold",
    todo: failure?.kind === "stopped" ? CUT_OFF : GO_ON,
    agents,
    marks: { coordinator: nudgedKey(o.id), pm: escalatedKey(o.id) },
  };
  // A braid waiting on its PR's checks or on its own handover isn't idle: no clock, so no nudge and no stall.
  // A braid waiting on its PR's checks or on its own handover isn't idle: no clock, so no nudge and no stall.
  const since = raise(o.id, "stalled", o.holds, stallFault, undefined, o.off || (o.waiting && o.holds === true) || paused !== null);
  /** A held braid's pause record says nothing of its limit pause: what it hides isn't over, so the marks stay. */
  const holdsOf = (fault: Fault | undefined): boolean | null => (agents === undefined || (fault === undefined && (sig.hush === "all" || sig.hush === "soft")) ? null : fault !== undefined);
  const lapsed = paused !== null && phaseOf(paused, sig.now) === "over" ? stalledSince(paused) : null;
  const idle = braid && awake.coordinators?.has(number) !== true && ![...awake.threads].some(([id, running]) => id.slice(0, 4) === number && running.length > 0);
  const lapsedFault: Fault | undefined = agents === undefined || paused === null || lapsed === null || !idle ? undefined : {
    name: alarmName(number, "resume"), key: `${number} resume`, who: number, title: "Resume overdue", since: lapsed,
    wrong: `was paused for ${paused.provider ?? "a limit"} and nobody resumed it`, todo: `Resume it: braid resume ${number}.`, agents,
  };
  if (braid) {
    raise(number, "resume", holdsOf(lapsedFault), lapsedFault);
  }
  const late: Need | null = paused !== null && lapsed !== null ? { ...plain, kind: "stalled", text: stalledText(paused, sig.now), verb: "for", age: age(lapsed, sig.now), since: lapsed, ...toldLine(sig, lapsedFault) } : null;
  // A failed thread's reason replaces the generic stall sentence.
  const failed = since === null ? undefined : failure;
  const said = failed === undefined ? { text: sig.nudged?.(o.id) === true ? AFTER_NUDGE : o.words } : { text: failed.short, failure: { kind: failed.kind, full: failed.full } };
  const stall: Need | null =
    since !== null
      ? { ...plain, kind: "stalled", ...said, verb: "for", age: age(since, sig.now), since, ...toldLine(sig, stallFault) }
      : o.holds === true && !o.off && !o.waiting && !(braid && awake.coordinators?.has(number) === true)
        ? late
        : null;
  // A board pause that needs the user (a weekly window, a failed pause) is the braid's own: a strand doesn't repeat it.
  const limit = paused === null || !braid ? null : limitNeed(paused, sig.now);
  // A pause that failed or missed someone climbs; its first message is the board's own, sent when it was counted (src/board/steerer.ts).
  const outcome = paused?.replies?.outcome;
  const pm = agents?.filter((a) => a.role === "pm") ?? [];
  const pauseFault: Fault | undefined = agents === undefined || limit === null || (outcome !== "failed" && outcome !== "partial") ? undefined : {
    name: alarmName(number, "pause"), key: `${number} pause`, who: number, title: "Pause failed", since: limit.since,
    wrong: `has a usage pause that failed or missed someone. ${limit.text}`, todo: "Open the agents' threads or pause them by hand.", agents: pm.length > 0 ? pm : agents, given: { at: limit.since, unless: `${number} pause owed` },
  };
  if (braid) {
    raise(number, "pause", holdsOf(pauseFault), pauseFault);
  }
  return {
    stall,
    overdue: late,
    idle,
    broken: braid ? waitStall(number, sig, awake, raise) : null,
    limit: limit === null ? null : { ...plain, kind: "limit", text: limit.text, verb: "for", age: age(limit.since, sig.now), since: limit.since, ...toldLine(sig, pauseFault) },
  };
}

/** A strand's need on its braid's card: its lines under it name the strand too, so the card can show one on its own (0169). */
const ofStrand = (need: Need, who: string | null): Need => ({ ...need, who, ...(need.also === undefined ? {} : { also: ofStrand(need.also, who) }) });

/** `need` with `alarm` as the last line under it, once. */
function under(need: Need, alarm: Need): Need {
  if (need.kind === alarm.kind && need.text === alarm.text) {
    return need;
  }
  return { ...need, also: need.also === undefined ? alarm : under(need.also, alarm) };
}

/** Whether a paused item's pause needs the user (`pauseBroken`); `shown` is what `withStalls` made of it. */
const pauseBroke = (paused: unknown, shown: Own | null, s: Stalls): boolean => paused !== null && shown?.need != null && (s.limit !== null || s.overdue !== null || shown.need.kind === "stalled");

/**
 * What the stall steps make of `own`: a stall replaces it; a broken wait is the need when nothing else is, else shown under
 * it; a pause's alarm replaces all but a need of the user, under which it shows. The alarm is a limit, or an
 * overdue resume: of a braid nobody works on, whatever is open (a request with the PM, a wait, pending checks, nothing),
 * and of any item that asks the user.
 */
function withStalls(own: Own | null, s: Stalls): Own | null {
  if (s.stall !== null) {
    return asking(s.stall);
  }
  if (s.broken !== null && own === null) {
    return asking(s.broken);
  }
  const shown = s.broken !== null && own?.need != null && own.need.kind !== "stalled" ? { ...own, need: { ...own.need, also: s.broken } } : own;
  const alarm = s.limit ?? (s.idle || shown?.need != null ? s.overdue : null);
  if (alarm === null) {
    return shown;
  }
  // A PR to merge is no question: the alarm replaces it.
  if (shown?.need == null || shown.need.kind === "review") {
    return asking(alarm);
  }
  return { ...shown, need: under(shown.need, alarm) };
}

/**
 * Whether the braid waits on something of its own, so isn't idle (0086/J): an item PR or the planning PR of it whose checks
 * run, or a handover of its coordinator still open (to the user or the PM). A thread that watches a PR needs no rule here:
 * T3 gives it a pending background task, so it counts as running (`working`, src/board/t3.ts).
 */
function waitsOnPr(number: string, gh: Github, sig: Signals): boolean {
  const checking = [...gh.prs].some(([key, pr]) => key.slice(0, 4) === number && pr.state === "open" && pr.checks === "pending") || gh.planning?.get(number)?.checks === "pending";
  return checking || openItemRequests(sig).some((r) => r.id.slice(0, 4) === number && r.kind === "review" && askerOf(r) === "coordinator");
}

/**
 * The long turns of an item's running threads, and for a braid of its coordinator. Their sightings go to `out`, so the
 * clock knows when each run was first seen; a held, paused or Done item shows none.
 */
function longsOf(key: string, t3: T3, sig: Signals, out: Alarm[], done: boolean): LongTurn[] {
  const raise = raiseTo(sig, out);
  const saw = (thread: string, run: string): void => void out.push({ id: thread, reason: "turn", holds: true, run });
  const coordinator = key.includes("/") ? undefined : t3.coordinators?.get(key);
  const threads = [
    ...(t3.threads.get(key) ?? []).map((t) => ({ id: t.id, who: `${key} ${t.role}`, role: t.role as string })),
    ...(coordinator === undefined ? [] : [{ id: coordinator.id, who: `${key} coordinator`, role: "coordinator" }]),
  ];
  const found = threads.flatMap((t) => {
    const long = longTurnOf(t.id, t.who, t3, sig, saw);
    return long === null ? [] : [{ long, role: t.role }];
  });
  if (done || found.length === 0) {
    return [];
  }
  const agents = agentsOf(key.slice(0, 4), sig, t3);
  const shown = found.map(({ long, role }) => {
    // One fault per thread and turn. A coordinator's own starts at the PM. A declared time that passed is a new fault: the first agent hears it at once.
    const turn = `${long.thread}@${long.run}`;
    const fault: Fault | undefined = agents === undefined ? undefined : {
      name: alarmName(key, `${role === "worker" ? "long" : `${role}-long`}-${long.thread}`), key: `${turn} long`, who: key, title: "Long turn", thread: long.thread, run: long.run,
      since: long.past ?? long.since, after: long.past === undefined ? LONG_MS : 0,
      wrong: long.text.replace(/^Long turn: /, "has a long turn: "), todo: `If it is long on purpose, say so: braid long ${key} <duration> "<what>" --thread ${long.thread}.`,
      agents: role === "coordinator" ? agents.filter((a) => a.role === "pm") : agents,
    };
    if (fault !== undefined) {
      // One that works is told to nobody; null keeps what was told of it before.
      raise(turn, "long", long.working === true ? null : true, fault);
    }
    return { ...long, ...(long.working === true ? {} : toldLine(sig, fault)) };
  });
  return pausedBraid(key, sig) ? [] : shown;
}

/**
 * `own` with the long turns, shown as a pause alarm is: a need already there stays, each long turn under it;
 * anything else gives way to the first (a handover stays among the requests, so Merge stays).
 */
function withLong(own: Own | null, long: readonly LongTurn[], now: Date): Own | null {
  return long.reduce<Own | null>((at, t) => {
    const need: Need = { ...plain, kind: "long turn", text: t.text, verb: "for", age: age(t.since, now), since: t.since, link: t.link, ...(t.told === undefined ? {} : { told: t.told }), ...(t.alarm === undefined ? {} : { alarm: t.alarm }) };
    return at?.need != null && at.need.kind !== "review" ? { ...at, need: under(at.need, need) } : { ...at, reason: "long turn", need };
  }, own);
}

/**
 * An item's lane and, beside it, what it needs (0205/D). The lane is its work, first match winning: Done (its status as `statusOf`
 * reads it: a merged PR, or an old stored Done; an open request stays as its need there, so no question is lost); Held while its braid
 * is held or paused; Working when started (In Progress) or an agent runs; else To Do. The line (`queuedLane`) is the braid's. The need,
 * first match winning: an open request other than a `review`, the newest; an open `review` request; an agent's pending question; an
 * item accepted at its open PR's head (`accepted`) waiting for the merge; a broke alarm (`checks failed`, `stalled`, after ten
 * minutes), which a stall, a pause's alarm and a long turn join. An `ask:<key>` label sets neither; it comes back as `ask` (none once
 * the PR is merged) for the flag. It writes nothing: the alarm conditions it saw come back as `alarms`.
 */
export function derive(word: Status, labels: readonly string[], key: string, gh: Github, t3: T3 = NO_T3, sig: Signals = noSignals(), accepted: string | null = null, prOf: PullRequest | null = gh.prs.get(key) ?? null, unfinished: readonly string[] = [], awake: T3 = t3, braidDone = false): Derived {
  // An older word from a caller (`In Progress`) reads as its new one, as in `statusOf`.
  const status = statusWord(word) ?? word;
  const pr = prOf;
  const agents = t3.threads.get(key) ?? [];
  const activity = activityOf(agents, pr);
  // An accepted PR into a braid branch is the coordinator's merge, never the user's (a handover to them is a request of its own).
  const waitsAccepted = accepted !== null && pr?.state === "open";
  const coordinatorMerges = waitsAccepted && /^braid\//.test(pr?.base ?? "");
  const alarms: Alarm[] = [];
  const raise = raiseTo(sig, alarms);
  // A dropped item is finished with, as a Done one: it shows in Done (0162 decision 19) and raises no alarm.
  if (finished(status)) {
    alarms.push({ id: key, reason: "red", holds: false });
    raise(key, "checks failed", false);
    raise(key, "stalled", false);
    raise(key, "merge", false);
    if (!key.includes("/")) {
      raise(`${key} wait`, "stalled", false);
    }
    // An open request doesn't go with its item (0082, answer 6B): it stays the need, routed as ever; lane and reason say Done.
    const asked = asksOf(key, sig, t3);
    const pmAsk = asked.user.find((n) => n.by === "pm") ?? null;
    longsOf(key, awake, sig, alarms, true);
    return { lane: "Done", pr, reason: null, need: headline(asked.user)?.need ?? null, ask: null, agents, activity: null, pause: null, pm: asked.pm, pmAsk, asks: asked.user, waitingOn: null, alarms, long: [] };
  }
  const label = labels.find((l) => l.startsWith("ask:") && l.length > 4);
  const ask = label === undefined ? null : label.slice(4);
  const asked = asksOf(key, sig, t3);
  const pm = asked.pm;
  const pmAsk = asked.user.find((n) => n.by === "pm") ?? null;
  const question = agents.some((t) => t.pending > 0);
  // To Review is only what waits on the user: not a PR the PM is still checking.
  const pmChecks = pm?.kind === "review" && pm.forwarded !== true && asked.lined !== undefined && pr !== null && forMerge(asked.lined, pr.number);
  const waitsMerge = waitsAccepted && !coordinatorMerges && !pmChecks;
  const busy = asked.coordinator || asked.own || question || waitsAccepted;
  // The alarms: the condition, only while nothing else already has the user's attention.
  const known = gh.status.state === "ok" && t3.status.state === "ok";
  const checking = pr?.state === "open" && (pr.checks === "pending" || pr.checks === "failing");
  const number = key.slice(0, 4);
  const climbers = agentsOf(number, sig, awake);
  const names = pr?.failed ?? [];
  const what = `Checks failed${names.length > 0 ? `: ${names.join(", ")}` : ""}`;
  const red = pr?.state === "open" && pr.checks === "failing";
  // A check passed when every run of its name did; one that is pending or not reported (a re-run, a push) isn't forgotten.
  const passed = (pr?.runs ?? []).map((r) => r.name).filter((name) => (pr?.runs ?? []).every((r) => r.name !== name || r.result === "passing"));
  // Before the alarm, which this may drop: its first sighting seeds a record that has none yet.
  alarms.push({ id: key, reason: "red", holds: gh.status.state !== "ok" ? null : red ? true : pr === null || pr.state !== "open" || pr.checks === "passing" ? false : null, live: names, passed });
  const wait = red ? expectedBy(key, names, sig) : null;
  const expected = wait === null ? null : `${what} · expected until ${clock(wait.doneWhen.slice("time:".length), sig.now)}: ${wait.text}`;
  const checksFault: Fault | undefined = climbers === undefined ? undefined : {
    name: alarmName(key, "checks"), key: `${key} checks failed`, who: key, title: "Checks failed",
    wrong: `checks failed on its PR${names.length > 0 ? ` (${names.join(", ")})` : ""} and nobody works on them`, todo: `Fix the PR or re-run the check; if it is expected, say so: braid wait ${key} "<why>" --until <time>.`, agents: climbers,
  };
  const failed = raise(key, "checks failed", known ? red && agents.length === 0 && wait === null : null, checksFault, undefined, busy);
  // An accepted PR of a programme's braid with no open request for its merge: the PM is told, then the user.
  // A programme's braid tells its PM first; without a PM the user has it at once (no agent to tell, so the card says nothing of a climb).
  const programme = runByProgramme(sig.plans, key, sig.closed);
  const mergeAsked = pr !== null && asked.all.some((r) => forMerge(r, pr.number));
  // A merge put off on purpose (0227) shows nowhere; its clock is dropped, so the fault starts when the wait ends.
  const planned = waitsMerge && !mergeAsked && mergePlanned(key, sig, t3);
  const unasked = waitsMerge && !mergeAsked && !planned;
  const mergeFault: Fault | undefined = climbers === undefined || !unasked || pr === null ? undefined : {
    name: alarmName(key, "merge"), key: `${key} merge`, who: key, title: `PR #${pr.number} waits for its merge`, merge: true,
    wrong: `has PR #${pr.number} accepted and no request for its merge open`, todo: "Merge it, or ask for the merge.", agents: programme ? climbers.filter((a) => a.role === "pm") : [],
  };
  raise(key, "merge", known ? waitsMerge && !planned : null, mergeFault, undefined, mergeAsked);
  // The braid's running coordinator (`working()`, as in the braid-level stall) holds the stall off, a strand's too. It still isn't an agent of the card (D46).
  const coordinating = awake.coordinators?.has(key.slice(0, 4)) === true;
  // A started strand behind a sibling it depends on is parked, not stalled.
  const waitingOn = status === "Working" && unfinished.length > 0 && !busy && !checking && agents.length === 0 ? unfinished.join(", ") : null;
  // An open wait of the braid on another braid, or a timed wait still ahead, is the coordinator waiting on purpose: no item of it reads stalled; a broken wait on a braid does, on the braid.
  // A braid in its programme's line waits for its turn on purpose: never stalled or nudged (0171, as D0145.2 for queued braids).
  // An open request on its braid that blocks a strand (`braid requests`: "blocks <strand>") is what it waits for, so it isn't idle.
  const blocked = key.includes("/") && openItemRequests(sig).some((r) => r.id.slice(0, 4) === number && r.kind !== "look" && sig.unblocks?.(r).includes(key) === true);
  const off = busy || blocked || waitingOn !== null || waits(key.slice(0, 4), sig).length > 0 || queueSlotOf(key.slice(0, 4), sig) !== null || status !== "Working" || checking;
  const holds = known ? agents.length === 0 && !coordinating : null;
  const stalls = stallsOf({ id: key, key, holds, off, words: "Stalled: nobody is working and nothing was asked", waiting: waitsOnPr(key.slice(0, 4), gh, sig) }, sig, t3, raise, awake);
  const asks: Own | null =
    headline(asked.user) ??
    (question
        ? { reason: "question", need: { ...plain, kind: "question", text: "An agent asked a question: answer it in its thread", verb: "asked", age: null, since: null } }
        : waitsMerge && !planned && pr !== null
          ? { reason: null, need: { ...plain, kind: "review", text: `Merge PR #${pr.number}`, verb: "asked", age: null, since: null, pr: pr.number, ...toldLine(sig, mergeFault) } }
          : failed !== null
            ? { reason: "checks failed", need: { ...plain, kind: "checks failed", text: `${what}; fix or retry`, verb: "for", age: age(failed, sig.now), since: failed, ...toldLine(sig, checksFault) } }
            : null);
  // Held or paused, an unasked merge has no alarm to mark the card: the card carries it apart from its needs, so whatever need ends on top, it isn't off the board (0205/F).
  const heldMerge: BrokeMark | null = mergeFault === undefined || pr === null || !hushed(sig, "merge") ? null : { name: mergeFault.name, title: `Merge PR #${pr.number}`, line: null, left: null, user: false, merge: true };
  const paused = ownPause(key, sig);
  const stalled = withStalls(asks, stalls);
  // `awake` names every thread, the coordinator's in wrap-up too.
  const long = longsOf(key, awake, sig, alarms, braidDone);
  const own = withLong(stalled, long, sig.now);
  const lane = laneOfWork(status, paused !== null, agents.length > 0);
  const pause = paused === null ? null : pauseView(paused, sig.now);
  const reason = own?.reason ?? null;
  const need = own?.need ?? null;
  return { lane, pr, reason, need, ...(lane !== "Done" && pauseBroke(paused, stalled, stalls) ? { pauseBroken: true as const } : {}), ask, agents, activity, pause, pm, pmAsk, asks: asked.user, waitingOn, alarms, long, ...(heldMerge === null ? {} : { heldMerge }), ...(expected === null ? {} : { expected }) };
}

/**
 * The lane of an item that isn't finished: Held, else Working when started or an agent runs (an open PR alone is not, 0145), else what
 * its status says. What it needs never enters (0205/D).
 */
const laneOfWork = (status: Status, held: boolean, runs: boolean): Lane =>
  finished(status) ? "Done" : held ? "Held" : (statusWord(status) ?? status) === "Working" || runs ? "In Progress" : laneOfStatus(status);

/** Most urgent first. */
const URGENCY: readonly Lane[] = LANES;

/** A braid with strands sits in its most urgent strand's lane, in Done when all are done. */
export function laneOfLanes(lanes: readonly Lane[]): Lane {
  return URGENCY.find((lane) => lanes.includes(lane)) ?? "To Do";
}

/** The thread to open for an item: a running worker's, else the first agent's; T3 gives a subagent its own link. */
export function threadLink(agents: readonly T3Thread[]): string | null {
  return pickThread(agents)?.link ?? null;
}

function pickThread(agents: readonly T3Thread[]): T3Thread | undefined {
  return agents.find((t) => t.role === "worker") ?? agents[0];
}

export type ThreadRole = T3Thread["role"];

/** The role (read from the thread's title) of the thread `openThread` picks; the Open thread button shows its emoji. */
export function openThreadRole(key: string, agents: readonly T3Thread[], t3: T3, lane: Lane): ThreadRole | null {
  return (pickThread(agents) ?? (lane === "Done" ? undefined : pickThread(t3.idle?.get(key) ?? [])))?.role ?? null;
}

/** The thread to open for an item: a running agent's, else the newest idle (not running, not archived) thread of the item; an idle one never for a Done item (its old threads outlive `braid clean`). */
export function openThread(key: string, agents: readonly T3Thread[], t3: T3, lane: Lane): string | null {
  return threadLink(agents) ?? (lane === "Done" ? null : threadLink(t3.idle?.get(key) ?? []));
}

/**
 * The open review request of an item as Merge on request needs it, or null when there is none, whatever questions are open
 * beside it (the Questions panel and the merge action name the review itself, `req`). The
 * reason is the first thing that stops the board from asking the coordinator: no coordinator thread on
 * the request, no PR read, or checks that aren't green.
 */
export function mergeOf(key: string, gh: Github, sig: Signals, t3: T3 = NO_T3, req: Request | undefined = openItemRequests(sig).findLast((r) => r.id === key && r.kind === "review" && askerOf(r) === "coordinator")): MergeInfo | null {
  if (req === undefined || req.kind !== "review" || req.pr === undefined) {
    return null;
  }
  // A handover the PM is still checking isn't the user's to merge yet.
  if ((req.to === "pm" || req.forwarded !== undefined) && !("via" in routeOf(req, sig.now, t3, pausedBraid(key, sig)))) {
    return null;
  }
  const pr = [...gh.prs.values()].find((p) => p.number === req.pr);
  const names = pr?.failed ?? [];
  const reason =
    req.thread === null
      ? "no coordinator thread on the review request"
      : pr === undefined || pr.state !== "open"
        ? "the PR isn't open (or GitHub can't be read)"
        : pr.checks === "failing"
          ? `Checks failed${names.length > 0 ? `: ${names.join(", ")}` : ""}`
          : pr.checks === "pending"
            ? "Checks are still running."
            : pr.checks === "none"
              ? "the PR has no checks"
              : null;
  return { pr: req.pr, head: req.head ?? pr?.head ?? null, target: pr?.base ?? null, branch: pr?.branch ?? null, checks: pr?.checks ?? null, runs: pr?.runs ?? [], reason };
}

/**
 * A braid with strands: Done when its own status is (its PR merged, or an old stored Done); else the lane of its most urgent open
 * strand, or of its final PR's wrap-up (`own`). When that comes out To Do but the braid has started (stored In Progress, or a strand is Done), it is
 * Working: the work is between strands, or its coordinator wraps up. Every strand Done is no Done braid.
 */
export function braidLane(word: Status, strands: readonly { readonly lane: Lane; readonly dropped?: unknown }[], own: { readonly lane: Lane } | null): Lane {
  const status = statusWord(word) ?? word;
  if (finished(status)) {
    return "Done";
  }
  const lane = laneOfLanes([...strands.map((s) => s.lane).filter((l) => l !== "Done"), ...(own === null ? [] : [own.lane])]);
  return lane === "To Do" && (status === "Working" || strands.some((s) => s.lane === "Done" && !s.dropped)) ? "In Progress" : lane;
}

const ACTIVITY: readonly Activity[] = ["agent", "review", "checks"];

/** `board` from `braids/0009-board/…`: the slug of a braid folder; null when it has none. */
const slugOf = (folder: string): string | null => /^braids\/\d{4}-([a-z0-9][a-z0-9-]*)$/.exec(folder)?.[1] ?? null;

/** The warning for a coordinator thread that runs on a provider or model other than BRAID.md's; null when they match or BRAID.md names none. */
export function coordinatorWarning(thread: Pick<T3Coordinator, "provider" | "model">, ctx: StartContext): string | null {
  const want = ctx.expected;
  // A thread T3 can't describe (provider and model both unknown) is not a wrong model.
  if (want === null || (thread.provider == null && thread.model == null) || (thread.provider === want.provider && thread.model === want.model)) {
    return null;
  }
  return `The coordinator runs on ${thread.provider ?? "an unknown provider"} / ${thread.model ?? "an unknown model"}; BRAID.md names ${want.provider} / ${want.model}.`;
}

/**
 * Start on a braid. Every braid on the board is in braids/, so the coordinator's branch is always
 * `coordinator/<number>-<slug>` (the braid branch itself is held by no one, and Git allows a branch in one
 * worktree only; the coordinator switches to it). It starts from the braid branch when the brief was read
 * from one, else from the main branch, where the item exists without a branch. Both bases are remote
 * branches (`origin/…`): the local ones go stale. Off when the braid isn't To Do, a coordinator runs, T3 can't be read, or it needs
 * the user (0205/D: what kept it out of To Do before).
 */
export function startOf(braid: Braid, lane: Lane, t3: T3, ctx: StartContext, status: Status = braid.brief.status, need: Need | null = null): StartInfo {
  const slug = slugOf(braid.folder) ?? "braid";
  const source = braid.source?.branch ?? null;
  const planned = source !== null && /(^|\/)braid\/\d{4}-/.test(source);
  // A started braid in the line is resumed by the PM's continue, never a second coordinator (0171).
  const reason = t3.coordinators?.has(braid.number) === true ? "a coordinator for this braid is running" : lane === "Queued" && (statusWord(status) ?? status) === "Working" ? "it has started and waits in the line for the PM's continue" : lane !== "To Do" && lane !== "Queued" ? "the braid isn't To Do" : need !== null && need.kind !== "look" ? (need.verb === "asked" ? "it waits for your answer" : "something of it broke") : t3.status.state !== "ok" ? "T3 isn't reachable" : null;
  return {
    base: `origin/${planned ? (source ?? "").replace(/^origin\//, "") : ctx.main}`,
    branch: `coordinator/${braid.number}-${slug}`,
    planned,
    expected: ctx.expected === null ? null : `${ctx.expected.provider} / ${ctx.expected.model}`,
    reason,
  };
}

/** The idle coordinator's link of a Done card, for its push only (0069/F). */
function doneLinkOf(number: string, t3: T3, lane: Lane): { readonly doneLink?: string } {
  const c = lane === "Done" && t3.coordinators?.get(number) === undefined ? t3.idleCoordinators?.get(number) : undefined;
  return c?.link == null ? {} : { doneLink: c.link };
}

function coordinatorOf(number: string, t3: T3, ctx: StartContext, lane: Lane, status: Status, sig: Signals, raise: Raise): CoordinatorInfo | null {
  const c = t3.coordinators?.get(number) ?? (lane === "Done" ? undefined : t3.idleCoordinators?.get(number));
  const warning = c === undefined ? null : coordinatorWarning(c, ctx);
  // A coordinator on another model than BRAID.md's is an alarm of a started braid: the PM is told, then the user.
  const agents = agentsOf(number, sig, t3);
  const wrong = agents !== undefined && warning !== null && lane !== "Done";
  const unstarted = (statusWord(status) ?? status) !== "Working";
  const fault: Fault | undefined = !wrong || unstarted ? undefined : {
    name: alarmName(number, "model"), key: `${number} model`, who: number, title: "Wrong model",
    wrong: `runs on the wrong model. ${warning}`, todo: "Tell the user, or hand the braid to a coordinator on BRAID.md's model.", agents: agents.filter((a) => a.role === "pm"),
  };
  // A braid not started yet (its coordinator plans it) raises nothing, and the same wrong model isn't told again once it has.
  raise(number, "model", agents === undefined || (wrong && unstarted) ? null : wrong, fault);
  return c === undefined ? null : { link: c.link, warning, ...toldLine(sig, fault) };
}

/**
 * A braid that would read To Do is Working while it is being planned: a coordinator thread of it runs, or a planning PR
 * into its braid branch is open (checks activity while that PR's checks run). Only To Do is lifted; the coordinator is still no agent.
 */
function planned(number: string, lane: Lane, gh: Github, t3: T3): { readonly lane: Lane; readonly activity: Activity | null } | null {
  const plan = gh.planning?.get(number);
  if (lane !== "To Do" || (plan === undefined && t3.coordinators?.has(number) !== true)) {
    return null;
  }
  return { lane: "In Progress", activity: plan?.checks === "pending" ? "checks" : null };
}

/** When an item became Done: the commit that stored its Done, else its PR's merge. */
function doneAtOf(item: Item, pr: PullRequest | null, sig: Signals, status: Status = item.brief.status): string | null {
  // A dropped item is over when it was dropped: the event's time (0162/D).
  if (status === "Dropped") {
    return droppedOf(status, sig.lifecycle?.get(item.brief.id))?.at ?? null;
  }
  return (item.brief.status === "Done" ? sig.doneAt?.(item.folder, item.source) : null) ?? (pr?.state === "merged" ? (pr.mergedAt ?? null) : null);
}

/** A card with the broke conditions its derivation saw (nothing is written for them until the step after it). */
export type Carded = BraidCard & { readonly alarms: readonly Alarm[] };

/**
 * Whether braid `number`'s alarms send nothing (0205/B): held or its programme snoozed is `all`; paused for a limit is `paused`, which
 * leaves the pause's own alarms. A snoozed question of it, or a braid not active (queued or not started, with nothing of it running),
 * is `soft`, which leaves its merge (0205/F); with a limit pause as well it is `all`.
 */
function hushOf(braid: Braid, status: Status, gh: Github, t3: T3, sig: Signals): Signals["hush"] {
  const number = braid.number;
  const pause = sig.pauses?.get(number);
  const slug = programmeOfRequest({ id: number }, sig.plans);
  const word = statusWord(status) ?? status;
  const asleep = !runsNow(number, gh, t3) && (queueSlotOf(number, sig) !== null || (braid.unreadable === undefined && word !== "Working" && !finished(word)));
  if ((pause !== undefined && reasonOf(pause) === "hold") || (slug !== null && programmeSnooze(slug, sig) !== null)) {
    return "all";
  }
  const soft = asleep || snoozedMarks(number, sig).snoozed !== undefined;
  if (pause !== undefined) {
    return soft ? "all" : "paused";
  }
  return soft ? "soft" : undefined;
}

export function toCard(braid: Braid, gh: Github, read: T3 = NO_T3, signals: Signals = noSignals(), ctx: StartContext = NO_START): Carded {
  const t3 = t3For(read, braid.number);
  // Read alone, a braid's requests unblock what its own briefs and waits show; `deriveBoard` gives it every braid's.
  const full = withUnblocks([braid], gh, signals);
  const alarms: Alarm[] = [];
  // What each item reads as (record, PRs, stored status): the one input of the lanes below.
  const reviews = new Set(openItemRequests(full).filter((r) => r.kind === "review" && askerOf(r) === "coordinator").map((r) => r.id));
  const st = braidStatuses(braid, full.lifecycle ?? new Map(), gh.prs, reviews);
  const statusOfItem = (id: string, stored: Status) => st.get(id) ?? { status: stored, accepted: null };
  // An item braid can't read is nothing of what it makes of its brief: its status is the record's last word, else Planned (0205/D).
  const recorded = (id: string): { status: Status; accepted: null } => ({ status: statusOf("Planned", full.lifecycle?.get(id), null).status, accepted: null });
  const self = braid.unreadable === undefined ? statusOfItem(braid.number, braid.brief.status) : recorded(braid.number);
  // Held, snoozed, not active or paused: what the braid's alarms send and say of it (`hushOf`).
  const sig: Signals = { ...full, hush: hushOf(braid, self.status, gh, t3, full) };
  const raise = raiseTo(sig, alarms);
  if (braid.unreadable === undefined) {
    raise(braid.number, "unreadable", false);
  }
  const { lastActivity } = sig;
  const stale = lastActivity !== undefined && isStale(braid, self.status, gh, t3, () => lastActivity(braid), sig.now) ? { stale: true as const } : {};
  const strands: StrandCard[] = braid.strands.map((s) => {
    if (s.unreadable !== undefined) {
      const u = unreadableOwn(s, s.brief.id, sig, t3, raise);
      const was = recorded(s.brief.id).status;
      const lane = laneOfWork(was, ownPause(s.brief.id, sig) !== null, false);
      return {
        id: s.brief.id, title: s.brief.title, status: was, lane, branch: s.source?.branch ?? null, pr: null, reason: u.reason, need: u.need, ask: null, running: false, activity: null, thread: null, threadRole: null,
        merge: null, doneAt: lane === "Done" ? doneAtOf(s, null, sig, was) : null, pause: null, pm: null, pmAsk: null, asks: [], waitingOn: null, long: [], section: lane === "To Do" ? sectionOf(was) : null, dropped: droppedOf(was, sig.lifecycle?.get(s.brief.id)),
      };
    }
    raise(s.brief.id, "unreadable", false);
    const own = statusOfItem(`${braid.number}/${s.letter}`, s.brief.status);
    // The siblings it depends on that aren't Done; a dropped one holds it too (`dependencyBlock`: only Done releases).
    const sibling = new Map<string, Status>(braid.strands.map((x) => [`${braid.number}/${x.letter}`, statusOfItem(`${braid.number}/${x.letter}`, x.brief.status).status]));
    const deps = s.brief.dependencies.filter((id) => sibling.has(id));
    const unfinished = deps.filter((id) => sibling.get(id) !== "Done");
    const droppedDeps = finished(own.status) ? [] : deps.filter((id) => sibling.get(id) === "Dropped");
    const d0 = derive(own.status, s.brief.labels, `${braid.number}/${s.letter}`, gh, t3, sig, own.accepted, undefined, unfinished, t3, finished(self.status));
    // A dependency that was dropped is said on the card whatever the strand's state: "waiting on dropped 0001/A: …" (0162/A).
    const d = droppedDeps.length === 0 ? d0 : { ...d0, waitingOn: `dropped ${droppedDeps.join(", ")}: drop it too or change its dependencies` };
    alarms.push(...d.alarms);
    return {
      id: s.brief.id,
      title: s.brief.title,
      status: own.status,
      lane: d.lane,
      branch: s.source?.branch ?? null,
      pr: d.pr,
      reason: d.reason,
      need: d.need,
      ...(d.pauseBroken === true ? { pauseBroken: true as const } : {}),
      ...(d.heldMerge === undefined ? {} : { heldMerge: d.heldMerge }),
      ...(d.expected === undefined ? {} : { expected: d.expected }),
      ask: d.ask,
      running: d.agents.length > 0,
      activity: d.activity,
      thread: openThread(`${braid.number}/${s.letter}`, d.agents, t3, d.lane),
      threadRole: openThreadRole(`${braid.number}/${s.letter}`, d.agents, t3, d.lane),
      merge: mergeOf(`${braid.number}/${s.letter}`, gh, sig, t3),
      doneAt: d.lane === "Done" ? doneAtOf(s, d.pr, sig, own.status) : null,
      pause: d.pause,
      pm: d.pm,
      pmAsk: d.pmAsk,
      asks: d.asks,
      waitingOn: d.waitingOn,
      long: d.long,
      section: d.lane === "To Do" ? sectionOf(own.status) : null,
      dropped: droppedOf(own.status, sig.lifecycle?.get(`${braid.number}/${s.letter}`)),
    };
  });
  if (strands.length === 0) {
    const derived: Derived = braid.unreadable === undefined ? derive(self.status, braid.brief.labels, braid.number, gh, t3, sig, self.accepted) : { ...unreadableOwn(braid, braid.number, sig, t3, raise), lane: laneOfWork(self.status, ownPause(braid.number, sig) !== null, false), pr: null, ask: null, agents: [], activity: null, pause: null, pm: null, pmAsk: null, asks: [], waitingOn: null, alarms: [], long: [] };
    alarms.push(...derived.alarms);
    // A held or paused braid with nothing to show is Held too (derive gave it that lane), so planning lifts only a To Do one.
    const lift = planned(braid.number, derived.lane, gh, t3);
    const lifted = lift === null ? derived : { ...derived, ...lift };
    const slot = queueSlotOf(braid.number, sig);
    const lane = queuedLane(lifted.lane, self.status, slot, runsOrUnknown(braid.number, gh, t3), pausedBraid(braid.number, sig));
    const waitsOn = waitsOnOf(braid.number, lane, gh, t3, sig, slot);
    const own = { ...lifted, lane };
    const steps = stepsOf(braid.brief.body);
    return { ...stale, ...(own.heldMerge === undefined || lane === "Done" ? {} : { heldMerge: own.heldMerge }), ...(own.expected === undefined ? {} : { expected: own.expected }), ...switchOf(braid.number, lane, sig, t3), waitsOn, queue: slot, heldFrom: lane === "Held" ? heldFromOf(slot, self.status, own.agents.length > 0 || lift !== null || t3.coordinators?.has(braid.number) === true) : null, heldByLimit: null, section: lane === "To Do" ? sectionOf(self.status) : null, dropped: droppedOf(self.status, sig.lifecycle?.get(braid.number)), id: braid.brief.id, title: braid.brief.title, status: self.status, lane: own.lane, labels: braid.brief.labels, branch: braid.source?.branch ?? null, pr: own.pr, reason: own.reason, need: own.need, ...(own.pauseBroken === true ? { pauseBroken: true as const } : {}), ask: own.ask, running: own.agents.length > 0, activity: own.activity, done: 0, total: 0, ...(steps.length === 0 ? {} : { steps }), strands, thread: openThread(braid.number, own.agents, t3, own.lane), threadRole: openThreadRole(braid.number, own.agents, t3, own.lane), merge: mergeOf(braid.number, gh, sig, t3), start: startOf(braid, own.lane, t3, ctx, self.status, own.need), coordinator: coordinatorOf(braid.number, t3, ctx, own.lane, self.status, sig, raise), ...doneLinkOf(braid.number, t3, own.lane), doneAt: own.lane === "Done" ? doneAtOf(braid, own.pr, sig, self.status) : null, pause: own.lane === "Done" ? null : derived.pause, pm: derived.pm, pmAsk: derived.pmAsk, asks: derived.asks, programme: null, waits: waitsOf(braid.number, sig, t3), long: derived.long, alarms, ...snoozedMarks(braid.number, sig) };
  }
  // A braid with strands is never worked on by a thread of its own (a thread on its branch is the coordinator),
  // so its own derive sees no agents. It counts when it has a request, or when its final PR is open with every
  // strand Done; before that the strands decide. The one alarm it has is the braid-level `stalled`: In Progress, nothing asked,
  // no strand at work (a parked one doesn't count) or needing something, no pending checks, and no coordinator thread running.
  // An early PR from the braid branch, merged while strands were open, is shown but isn't the braid's merge (dsyv).
  const shown = gh.prs.get(braid.number) ?? null;
  const pr = shown?.state === "merged" && !finished(self.status) ? null : shown;
  const asked = asksOf(braid.number, sig, t3);
  const pm = braidPmLine(asked.pm, strands);
  // A Done braid keeps its open requests (6B), its final PR merged or not.
  const done = finished(self.status);
  // A merged early PR leaves no coordinator's request to ask about; the PM's own stay.
  let asks = done || pr?.state !== "merged" ? asked.user : asked.user.filter((n) => n.by === "pm");
  const finalPr = pr?.state === "open" && strands.every((s) => s.lane === "Done");
  // A dropped strand is no work done: the card's count and its progress leave it out (0162/D, from 0162/A's report).
  const counted = strands.filter((s) => s.dropped === null);
  // The braid-level stall clock is settled first, so wrap-up's derive keeps its own clock on the braid's number, so this one has its own key and is cleared in wrap-up:
  // a final PR open or merged, an open request or any other condition failing clears it.
  const quiet = strands.every((s) => s.lane === "Done" || (s.need === null ? s.lane === "To Do" || (s.waitingOn !== null && s.lane === "In Progress") || (s.lane === "Held" && !s.running) : false));
  const known = gh.status.state === "ok" && t3.status.state === "ok";
  const off = (asked.coordinator && pr?.state !== "merged") || asked.own || waits(braid.number, sig).length > 0 || queueSlotOf(braid.number, sig) !== null || self.status !== "Working" || (pr?.state === "open" && pr.checks === "pending");
  const holds = finalPr || pr?.state === "merged" || !quiet || t3.coordinators?.has(braid.number) === true ? false : known ? true : null;
  let own: Own | null = null;
  // The wrap-up's lane, which is the braid's own work once every strand is merged.
  let ownLane: { readonly lane: Lane } | null = null;
  let long: readonly LongTurn[] = [];
  let heldMerge: BrokeMark | undefined;
  let expected: string | undefined;
  if (finalPr) {
    // The braid's recorded reviewers (`braid review <n>`) are its agents in wrap-up; the coordinator never counts.
    const reviewers = (t3.threads.get(braid.number) ?? []).filter((t) => t.role !== "worker");
    const d = derive(self.status, braid.brief.labels, braid.number, gh, { ...t3, threads: new Map(reviewers.length > 0 ? [[braid.number, reviewers]] : []), coordinators: new Map() }, sig, self.accepted, pr, [], t3);
    alarms.push(...d.alarms);
    own = d;
    ownLane = d;
    heldMerge = d.heldMerge;
    expected = d.expected;
    asks = d.asks;
    long = d.long;
  } else {
    // Only wrap-up derives the braid's own checks, so a final PR that closed is forgotten here.
    if (gh.status.state === "ok" && shown?.state !== "open") {
      alarms.push({ id: braid.number, reason: "red", holds: false });
    }
    own = braid.unreadable === undefined ? headline(asks) : unreadableOwn(braid, braid.number, sig, t3, raise);
  }
  const pmNeed = asks.find((n) => n.by === "pm") ?? null;
  // Read for a Done braid too, which keeps its alarm clocks right; it shows no stall.
  const stalls = stallsOf({ id: `${braid.number} coordinator`, key: braid.number, holds, off, words: "Stalled: the coordinator stopped and nothing was asked", waiting: waitsOnPr(braid.number, gh, sig) }, sig, t3, raise);
  const paused = ownPause(braid.number, sig);
  own = done ? own : withStalls(own, stalls);
  const ownBroke = !done && pauseBroke(paused, own, stalls);
  // Wrap-up's derive has them already.
  if (!finalPr) {
    long = longsOf(braid.number, t3, sig, alarms, done);
    own = withLong(own, long, sig.now);
  }
  // What of a held braid's own shows that it broke, not only that it asks: it stays ahead of the held strands' needs.
  const broke = (need: Need): boolean => need.kind === "stalled" || need.kind === "limit" || need.kind === "long turn";
  const found = [
    ...(own?.need == null ? [] : [{ group: paused !== null && !done && !broke(own.need) ? 1 : 0, reason: own.reason, need: own.need, who: null as string | null }]),
    ...strands.flatMap((s) => (s.need === null ? [] : [{ group: s.lane === "Done" ? 2 : s.lane === "Held" ? 1 : 0, reason: s.reason, need: s.need, who: s.id as string | null }])),
  ];
  // Beside a long turn, a question left open on a Done strand asks as any other: it stays the headline.
  const ran = found.some((c) => c.need.kind === "long turn");
  const candidates = found.map((c) => (ran && c.group === 2 && c.need.verb === "asked" && c.need.kind !== "review" ? { ...c, group: 0, reason: c.need.kind as Reason } : c));
  // The headline: what a strand at work needs before a held one's, a Done strand's last. Within that a question comes first, then a
  // long turn, then a PR to merge.
  const rank = (c: (typeof candidates)[number]): number => c.group * 4 + (c.need.kind === "long turn" ? 1 : c.need.kind === "review" ? 2 : 0);
  const top = [...candidates].sort((a, b) => rank(a) - rank(b))[0];
  // The long turns of the rest are lines under another's headline, not among its "+N more".
  const folded = top === undefined || top.need.kind === "long turn" ? [] : candidates.filter((c) => c !== top && c.need.kind === "long turn");
  const headed = top === undefined ? null : folded.reduce((need, c) => under(need, ofStrand(c.need, c.who)), ofStrand(top.need, top.who));
  const base = braidLane(self.status, strands, ownLane);
  const lift = planned(braid.number, base, gh, t3);
  // A held or paused braid that isn't Done is in Held, whatever it needs.
  const unqueued: Lane = paused !== null && base !== "Done" ? "Held" : (lift?.lane ?? base);
  const slot = queueSlotOf(braid.number, sig);
  const lane = queuedLane(unqueued, self.status, slot, runsOrUnknown(braid.number, gh, t3), pausedBraid(braid.number, sig));
  // The items whose PM line the card can show, in the order `braidPmLine` takes them: the waits badge names the same request.
  const pmItems = [{ id: braid.number, pm: asked.pm }, ...strands].filter((x) => atPm(x.pm)).map((x) => x.id);
  const waitsOn = waitsOnOf(braid.number, lane, gh, t3, sig, slot, pmItems);
  const running = strands.some((s) => s.running) || (own?.agents?.length ?? 0) > 0;
  return { ...stale,
    ...(lane !== "Done" && (ownBroke || strands.some((s) => s.lane !== "Done" && s.pauseBroken === true)) ? { pauseBroken: true as const } : {}),
    ...switchOf(braid.number, lane, sig, t3),
    waitsOn,
    queue: slot,
    heldFrom: lane === "Held" ? heldFromOf(slot, self.status, running || lift !== null || strands.some((s) => s.lane === "Done" && s.dropped === null) || t3.coordinators?.has(braid.number) === true) : null,
    heldByLimit: null,
    section: lane === "To Do" ? sectionOf(self.status) : null,
    dropped: droppedOf(self.status, sig.lifecycle?.get(braid.number)),
    id: braid.brief.id,
    title: braid.brief.title,
    status: self.status,
    lane,
    labels: braid.brief.labels,
    branch: braid.source?.branch ?? null,
    pr: shown,
    reason: !done && top !== undefined && top.group < 2 ? top.reason : null,
    need: top === undefined || headed === null ? null : { ...headed, who: top.who, more: candidates.length - 1 - folded.length },
    ...(heldMerge === undefined || done ? {} : { heldMerge }),
    ...(expected === undefined || done ? {} : { expected }),
    // The braid's own need too, which a strand's headline would hide from the card's marks.
    ownNeed: own?.need ?? null,
    ask: null,
    running,
    // The braid's own PR (an early one) with checks pending is work of it too: it keeps the PM from a nudge (g718).
    activity: ACTIVITY.find((a) => strands.some((s) => s.activity === a) || own?.activity === a || lift?.activity === a || (a === "checks" && pr?.state === "open" && pr.checks === "pending")) ?? null,
    done: counted.filter((s) => s.lane === "Done").length,
    total: counted.length,
    strands,
    thread: openThread(braid.number, own?.agents ?? [], t3, lane),
    threadRole: openThreadRole(braid.number, own?.agents ?? [], t3, lane),
    merge: own === null || pr?.state === "merged" ? null : mergeOf(braid.number, gh, sig, t3),
    start: startOf(braid, lane, t3, ctx, self.status, top?.need ?? null),
    coordinator: coordinatorOf(braid.number, t3, ctx, lane, self.status, sig, raise),
    ...doneLinkOf(braid.number, t3, lane),
    doneAt: lane === "Done" ? (doneAtOf(braid, pr, sig, self.status) ?? strands.map((s) => s.doneAt).filter((d) => d !== null).sort().pop() ?? null) : null,
    pause: paused === null || lane === "Done" ? null : pauseView(paused, sig.now),
    pm,
    pmAsk: pmNeed ?? ((s) => (s?.pmAsk == null ? null : { ...s.pmAsk, who: s.id }))(strands.find((x) => x.pmAsk !== null)),
    asks,
    programme: null,
    waits: waitsOf(braid.number, sig, t3),
    long,
    alarms,
    ...snoozedMarks(braid.number, sig),
  };
}

/** The badge of a braid's snoozed questions, its strands' too (0183/C), soonest end first; nothing when none is snoozed. */
function snoozedMarks(number: string, sig: Signals): { readonly snoozed?: readonly SnoozedMark[] } {
  const marks = openItemRequests(sig).flatMap((r): SnoozedMark[] => {
    const s = braidOfId(r.id) === number ? snoozedNow(r, sig) : null;
    return s === null ? [] : [{ handle: handleOf(r), item: r.id, until: s.until, by: s.by }];
  });
  return marks.length === 0 ? {} : { snoozed: marks.sort((a, b) => a.until.localeCompare(b.until)) };
}

/** Whether a timed wait's time is still to come (0075/G); its time passed, it no longer holds anything off, as when the board's wake closed it. */
const timeAhead = (r: Request, now: Date): boolean => {
  const due = Date.parse(/^time:(.+)$/.exec(r.doneWhen)?.[1] ?? "");
  return !Number.isNaN(due) && now.getTime() < due;
};

/**
 * The timed wait by which failed checks of item `key` are expected (0221): of the item or its braid, its time still ahead, opened after
 * the board first saw each of the red checks fail. Of several, the one that lasts longest. A queued record says nothing of checks.
 */
function expectedBy(key: string, names: readonly string[], sig: Signals): Request | null {
  const seen = (names.length > 0 ? names : [""]).map((name) => Date.parse(sig.redSince?.(key, name) ?? sig.now.toISOString()));
  const since = Math.max(...seen);
  const found = (sig.waits ?? []).filter((r) => (r.id === key || r.id === key.slice(0, 4)) && isTimedWait(r) && !isQueued(r) && timeAhead(r, sig.now) && Date.parse(r.at) >= since);
  return found.sort((a, b) => a.doneWhen.localeCompare(b.doneWhen)).at(-1) ?? null;
}

/** The open waits of braid `number` and its strands: on another braid, a timed wait whose time is still to come, or a queued record (open until lifted, 0145). Each is the coordinator waiting on purpose. */
const waits = (number: string, sig: Signals): Request[] => (sig.waits ?? []).filter((r) => braidOfId(r.id) === number && (!isTimedWait(r) || isQueued(r) || timeAhead(r, sig.now)));

/**
 * Whether the merge of item `key` is put off on purpose (0227): an open wait on it or on its braid, timed and still ahead, or on another
 * braid and not broken (its estimate not passed, its addressee not gone). A queued record is the PM's go, not a wait for the merge.
 */
function mergePlanned(key: string, sig: Signals, t3: T3): boolean {
  return (sig.waits ?? []).some((r) => {
    if ((r.id !== key && r.id !== key.slice(0, 4)) || isQueued(r)) {
      return false;
    }
    if (isTimedWait(r)) {
      return timeAhead(r, sig.now);
    }
    const behindPause = sig.pauses?.has(braidOfId(r.id) ?? "") === true || sig.pauses?.has(r.to ?? "") === true;
    return missedEta(r, sig.now) === null && (behindPause || addresseeOf(r, t3, sig.plans)?.to !== "gone");
  });
}

/** Whether a live check of the PM's that names braid `number` runs now. */
export const pmChecked = (number: string, t3: T3): boolean => (t3.pmChecks ?? []).some((text) => new RegExp(`(^|\\D)${number}(\\D|$)`).test(text));

/**
 * Whether something of braid `number` runs now (0145): its coordinator's thread (a sprinter's too), an agent of one of its items, the PM's
 * checker naming it, or a PR of it (its planning PR too) with checks pending. Working means this; started alone is not.
 */
export function runsNow(number: string, gh: Github, t3: T3): boolean {
  return (
    t3.coordinators?.has(number) === true ||
    [...t3.threads].some(([key, agents]) => key.slice(0, 4) === number && agents.length > 0) ||
    pmChecked(number, t3) ||
    [...gh.prs].some(([key, p]) => key.slice(0, 4) === number && p.state === "open" && p.checks === "pending") ||
    gh.planning?.get(number)?.checks === "pending"
  );
}

/**
 * Whether something of braid `number` runs, for the line's lane rule (0171): T3 unread counts as running, so a blind read moves no
 * Working braid to Queued.
 */
const runsOrUnknown = (number: string, gh: Github, t3: T3): boolean => t3.status.state !== "ok" || runsNow(number, gh, t3);

/** The words of the `line` badge: a Working braid in its programme's line (0171, decision 2). */
export const LINE_WORDS = "back to the line after this step";

/** The ids of braid `number`'s running threads: its coordinator's and its items'. */
function threadIds(number: string, t3: T3): string[] {
  const coordinator = t3.coordinators?.get(number);
  return [...(coordinator === undefined ? [] : [coordinator.id]), ...[...t3.threads].flatMap(([key, agents]) => (key.slice(0, 4) === number ? agents.map((a) => a.id) : []))];
}

/** When the oldest turn of braid `number`'s threads that runs now began (0180/B); nothing when T3 doesn't say. */
function stepSinceOf(number: string, t3: T3): { readonly stepSince?: string } {
  const first = threadIds(number, t3).flatMap((id) => {
    const at = t3.turns?.get(id)?.startedAt ?? null;
    return at === null || Number.isNaN(Date.parse(at)) ? [] : [at];
  }).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  return first === undefined ? {} : { stepSince: first };
}

/** Whether every thread of braid `number` that runs began its turn after the braid went into the line: it was told to continue. Not known is no. */
function toldSince(number: string, slot: QueueSlot, t3: T3): boolean {
  const ids = threadIds(number, t3);
  const since = Date.parse(slot.since ?? "");
  return ids.length > 0 && ids.every((id) => Date.parse(t3.turns?.get(id)?.startedAt ?? "") > since);
}

/**
 * Why braid `number` waits on purpose, first match winning (0145, 0171, 0180): held by a switch while something of it still runs (the `hold` badge), in its programme's line while something of it still runs (the
 * `line` badge: it goes back to the line after this step), an open queued record of a braid in no running programme (the PM's go, from
 * before 0171), an open request of it to the PM, an open wait on another braid, a timed wait still ahead. It is the badge of a Working card
 * (0162/D). Null when it isn't started, is Done, Held or Queued, something of it runs (but for `line`), T3 can't be read (so what runs
 * can't be told), or it waits for none of these. The one place a Working card's reason is decided.
 */
export function waitsOnOf(number: string, lane: Lane, gh: Github, t3: T3, sig: Signals, slot: QueueSlot | null = null, pmItems: readonly string[] = []): WaitsView | null {
  if (lane === "Done" || lane === "Held" || lane === "To Do" || lane === "Queued" || t3.status.state !== "ok") {
    return null;
  }
  const now = sig.now;
  const over = sig.pauses?.get(number);
  if (over !== undefined && !heldItself(over) && lane === "In Progress") {
    return { reason: "hold", label: "the hold", words: STOPPING_WORDS, since: over.at, age: age(over.at, now), until: null, passed: false };
  }
  // A record from before 0171 (outside the line) says nothing while something runs: the go may have come (decision 7). Nor does a place
  // in the line older than the turns that run: the braid was told to continue since (0180).
  if (slot !== null && slot.outside !== true && lane === "In Progress" && !toldSince(number, slot, t3)) {
    const since = slot.since ?? now.toISOString();
    return { reason: "line", label: "the line", words: LINE_WORDS, since, age: age(since, now), until: null, passed: false };
  }
  if (runsNow(number, gh, t3)) {
    return null;
  }
  const mine = (r: Request): boolean => braidOfId(r.id) === number;
  const view = (reason: WaitsReason, label: string, r: Request, until: string | null = null): WaitsView => ({ reason, label, words: r.text.trim() === "" ? null : r.text, since: r.at, age: age(r.at, now), until, passed: until !== null && now.getTime() >= Date.parse(until) });
  const open = (sig.waits ?? []).filter(mine);
  const queued = open.filter((r) => isQueued(r)).at(-1);
  if (queued !== undefined) {
    return view("pm-go", "PM's go", queued, queued.queue?.until ?? null);
  }
  // Still with the PM: not forwarded, and not escalated to the user by its timeout or a gone PM. The one the card's PM line shows
  // (`asksOf`, `braidPmLine`): of the first item in `pmItems` (the braid, then its strands in run order), the last request of that item.
  const withPm = openItemRequests(sig).filter((r) => mine(r) && askerOf(r) === "coordinator" && r.to === "pm" && snoozedNow(r, sig) === null && !("via" in routeOf(r, now, t3, pausedBraid(number, sig))));
  const first = pmItems.find((id) => withPm.some((r) => r.id === id)) ?? withPm.at(-1)?.id;
  const toPm = withPm.filter((r) => r.id === first).at(-1);
  if (toPm !== undefined) {
    return { ...view("pm", "the PM", toPm), ...(toPm.kind === "review" && toPm.pr !== undefined ? { words: `PR #${toPm.pr} handed to the PM` } : {}) };
  }
  const onBraid = open.find((r) => r.to !== undefined && BRAID_TO.test(r.to));
  if (onBraid !== undefined) {
    return view("braid", `braid ${onBraid.to ?? ""}`, onBraid);
  }
  const timed = open.find((r) => isTimedWait(r) && !isQueued(r) && timeAhead(r, now));
  return timed === undefined ? null : view("time", `until ${clock(timed.doneWhen.slice("time:".length), now)}`, timed, timed.doneWhen.slice("time:".length));
}

/**
 * A braid's place in the line of a running programme: its plan file's `queue:` (0162/B), the position and the length. Null when no plan that
 * still runs lists it. A braid is in at most one line (`braid check --plan` refuses two rows).
 */
export function queueSlotOf(number: string, sig: Pick<Signals, "plans" | "waits">): QueueSlot | null {
  for (const read of sig.plans ?? []) {
    const plan = read.plan;
    const line = plan?.queue ?? [];
    const at = plan === null || !planRuns(plan) ? -1 : line.findIndex((e) => e.braid === number);
    const e = line[at];
    if (e !== undefined) {
      return { place: at + 1, of: line.length, programme: read.slug, since: e.since, ...(e.row === undefined ? {} : { row: e.row }) };
    }
  }
  // An open wait for the PM's go from before 0171 (decision 7): after the numbered places, in record time order, "not in the line".
  const plan = planOfBraid(number, sig.plans, true);
  if (plan?.plan == null || !planRuns(plan.plan)) {
    return null;
  }
  // A plan read by hand (an older reader, a test) may have no `queue` at all: an empty line.
  const line = (plan.plan.queue as readonly QueueEntry[] | undefined) ?? [];
  const rows = new Set(plan.plan.rows.flatMap((r) => (r.braid === null ? [] : [r.braid])));
  const inLine = new Set(line.flatMap((e) => (e.braid === null ? [] : [e.braid])));
  const old = outsideRecords(sig.waits ?? [], (n) => rows.has(n) && !inLine.has(n));
  const k = old.findIndex((r) => braidOfId(r.id) === number);
  const r = old[k];
  return r === undefined ? null : { place: line.length + k + 1, of: line.length, programme: plan.slug, since: r.at, outside: true };
}

/** The open records from before 0171 of braids that wait for the PM's go outside the line (`keep` says which braids count), one per braid, oldest first. */
export function outsideRecords(waits: readonly Request[], keep: (braid: string) => boolean): Request[] {
  const firsts = new Map<string, Request>();
  for (const r of [...waits].filter((x) => isQueued(x) && x.state === "open").sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    const n = braidOfId(r.id);
    if (n !== null && keep(n) && !firsts.has(n)) {
      firsts.set(n, r);
    }
  }
  return [...firsts.values()];
}

/**
 * The lane of a braid by the line (0162/B, 0171 decision 2): Planned and in the line is Queued; started and in the line is Queued while
 * nothing of it runs (`runs`), and stays Working (with the `line` badge) while something does. Every other lane keeps itself: a hold of
 * its own is Held, a Backlog braid (a row being planned) stays Not started. Held by a switch (`under`,
 * 0180), a started braid nothing of runs waits in Queued, in a line or not, so Working empties.
 */
const queuedLane = (lane: Lane, status: Status, slot: QueueSlot | null, runs: boolean, under = false): Lane =>
  slot === null ? (under && lane === "In Progress" && !runs ? "Queued" : lane) : lane === "To Do" && (statusWord(status) ?? status) === "Planned" ? "Queued" : lane === "In Progress" && !runs ? "Queued" : lane;

/** Where a hold gives the braid back: its place in the line, else Working (started, or something of it runs), else Not started. */
const heldFromOf = (slot: QueueSlot | null, status: Status, started: boolean): HeldFrom => (slot !== null && slot.outside !== true ? "Queued" : (statusWord(status) ?? status) === "Working" || started ? "In Progress" : slot !== null ? "Queued" : "To Do");

/** A started braid's progress, as a Queued card and `braid queue --take` say it: `started 1/3` (Done strands of the strands not dropped), `started` for a story; null when not started. */
export function progressOf(card: Pick<BraidCard, "status" | "done" | "total">): string | null {
  return (statusWord(card.status) ?? card.status) !== "Working" ? null : card.total === 0 ? "started" : `started ${card.done}/${card.total}`;
}

/**
 * What a broken wait of braid `number` reads as: the stall, with its reason. Past its estimate at once; a gone addressee
 * (no coordinator thread, and no PM to remind instead) after ten minutes, on the alarm clock as `<number> wait`. Nothing
 * while the braid, or the braid it waits on, is held or paused.
 */
function waitStall(number: string, sig: Signals, t3: T3, raise: Raise): Need | null {
  // A timed wait has no addressee to be gone or late: only waits on another braid break.
  const open = waits(number, sig).filter((r) => !isTimedWait(r));
  const live = sig.pauses?.has(number) === true ? [] : open.filter((r) => sig.pauses?.has(r.to ?? "") !== true);
  /** Every wait is behind a pause (the braid's or its addressee's): neither over nor to be told. */
  const hidden = open.length > 0 && live.length === 0;
  const gone = live.find((r) => addresseeOf(r, t3, sig.plans)?.to === "gone");
  /** A gone addressee behind a pause: beside a live wait too, its clock is neither over nor running. */
  const behind = gone === undefined && open.some((r) => !live.includes(r) && addresseeOf(r, t3, sig.plans)?.to === "gone");
  const since = raise(`${number} wait`, "stalled", hidden || behind || (live.length > 0 && t3.status.state !== "ok") ? null : gone !== undefined);
  const late = live.flatMap((r) => {
    const missed = missedEta(r, sig.now);
    return missed === null ? [] : [{ r, missed }];
  })[0];
  const broke = late !== undefined ? { since: late.missed, words: `${late.r.to ?? ""} past its estimate ${clock(late.missed, sig.now)}` } : since !== null && gone !== undefined ? { since, words: `${gone.to ?? ""}, whose coordinator is gone` } : null;
  const agents = agentsOf(number, sig, t3);
  const fault: Fault | undefined = broke === null || agents === undefined ? undefined : {
    name: alarmName(number, "wait"), key: `${number} wait`, who: number, title: "Wait broken", since: broke.since,
    wrong: `waits on braid ${broke.words}`, todo: "Ask it where it is, or go another way and close the wait.", agents,
  };
  raise(number, "wait", agents === undefined || hidden || (fault === undefined && behind) ? null : fault !== undefined, fault);
  return broke === null ? null : { ...plain, kind: "stalled", text: `Stalled: waiting on braid ${broke.words}`, verb: "for", age: age(broke.since, sig.now), since: broke.since, ...toldLine(sig, fault) };
}

/** The open requests of a braid and its strands that wait on another braid, and its timed waits. */
// A queued record is not among them: the card's queued line says it (0145).
const waitsOf = (number: string, sig: Signals, t3: T3): RequestRow[] =>
  (sig.waits ?? []).filter((r) => (r.id === number || r.id.startsWith(`${number}/`)) && !isQueued(r)).map((r) => rowOf(r, sig.now, t3));

/**
 * The Done strands of a braid that isn't Done and still ask something: their line shows on the compact card whatever the
 * Details setting, as a Done braid's does in the Done lane, so no question is lost (6B).
 */
export const doneAsks = (card: Pick<BraidCard, "lane" | "strands">): StrandCard[] => (card.lane === "Done" ? [] : card.strands.filter((s) => s.lane === "Done" && stillAsks(s)));

/** How many Done braids show at first, and how many more each press of Show more adds. */
export const DONE_PAGE = 10;

/** Whether a card still asks the user something, as a Done one with an open request does (6B). */
export const stillAsks = (card: { readonly need?: Need | null; readonly pmAsk?: Need | null }): boolean => card.need != null || card.pmAsk != null;

/**
 * The Done braids as the lane lists them: those that still ask the user first, so none hides behind Show more; then
 * newest first by the date they became Done; those without a date come last, highest number first.
 */
export function doneNewestFirst<T extends { readonly id: string; readonly doneAt: string | null; readonly need?: Need | null; readonly pmAsk?: Need | null }>(cards: readonly T[]): T[] {
  return [...cards].sort((a, b) => Number(stillAsks(b)) - Number(stillAsks(a)) || (a.doneAt === b.doneAt ? 0 : a.doneAt === null ? 1 : b.doneAt === null ? -1 : a.doneAt < b.doneAt ? 1 : -1) || (a.id < b.id ? 1 : -1));
}

/** The board of a read, and the broke conditions it saw: nothing is written for them until the step after it (`sig.commit(alarms)`). */
/** `sig` with what a request unblocks, derived from the braids (as every reader sees their statuses) and the open requests. */
export function withUnblocks(braids: readonly Braid[], gh: Github, sig: Signals): Signals {
  if (sig.unblocks !== undefined) {
    return sig;
  }
  const facts = braids.map((b) => withStatuses(b, sig.lifecycle ?? new Map(), gh.prs));
  const open = [...openItemRequests(sig), ...(sig.waits ?? [])];
  return { ...sig, unblocks: (r) => unblocksOf(r, facts, open) };
}

export function deriveBoard(repo: string, braids: readonly Braid[], gh: Github, t3: T3 = NO_T3, sig: Signals = noSignals(), ctx: StartContext = NO_START, inbox: InboxData = NO_INBOX, problems: readonly Problem[] = [], limits: LimitsView | null = null, warnings: readonly string[] = []): { readonly board: BoardData; readonly alarms: readonly Alarm[] } {
  const ideas = inbox.ideas.map((i) => {
    const c = ideaPlanning(t3, i.id);
    return c === null ? i : { ...i, planning: { link: c.link } };
  });
  const full = withUnblocks(braids, gh, sig);
  const carded = braids.map((b) => toCard(b, gh, t3, full, ctx));
  const alarms = carded.flatMap((c) => c.alarms);
  // The keys of a turn that ended go; only a read that saw every thread can say which did.
  if (t3.status.state === "ok" && t3.turns !== undefined && (t3.unanswered?.length ?? 0) === 0 && (t3.unasked?.size ?? 0) === 0) {
    alarms.push({ id: "", reason: "turns", holds: null, live: [...t3.turns].map(([thread, t]) => `${thread}@${t.run}`) });
  }
  // A Queued braid whose coordinator's provider (the one BRAID.md's `models.coordinator` names: the limits view lists its roles) is paused for a limit
  // can't start: it reads Held, and the limit's end (the pause's resume) gives it back to the line.
  const limited = limits?.providers.find((p) => p.state === "paused" && p.roles.includes("coordinator"))?.instanceId ?? null;
  const cards: BraidCard[] = carded.map(({ alarms: _seen, ...card }) => (card.lane === "Queued" && limited !== null ? { ...card, lane: "Held" as const, heldFrom: "Queued" as const, heldByLimit: limited } : card));
  const programmes = toProgrammes(repo, sig.plans ?? [], cards, t3, full, gh, alarms);
  const tags = programmeOfBraid(programmes);
  // Hold all (0086/F). An unreadable hold file is unknown: nothing is offered or counted, each open card says so and Start is off.
  const note = sig.pausesNote ?? null;
  const holdAll = note === null ? holdAllView(cards, full.pauses ?? new Map(), t3, sig.now) : { braids: [], threads: 0, held: [], under: [], open: [], on: null };
  const off = startOff(holdAll, note);
  // The braids with a row in a running plan: the line's moves are theirs, as the CLI decides (`braid queue`, Go's place); a sprinter's braid with no row has none.
  const rowed = new Set((sig.plans ?? []).flatMap((r) => (r.plan !== null && planRuns(r.plan) ? r.plan.rows.flatMap((x) => (x.braid === null ? [] : [x.braid])) : [])));
  const shown = cards.map((c) => ({
    ...c,
    ...heldNoteOf(c, rowed.has(c.id)),
    ...(c.lane === "In Progress" ? stepSinceOf(c.id, t3) : {}),
    ...(c.lane === "In Progress" && (c.queue === null || c.queue.outside === true) && rowed.has(c.id) && ((statusWord(c.status) ?? c.status) === "Working" || c.done > 0) && c.pause === null && c.heldWith === undefined ? { requeue: true as const } : {}),
    // A plan that can't be read lists no braid; the hold its text gives them still says whose they are (0180).
    programme: tags.get(c.id) ?? c.heldWith?.programme ?? null,
    ...(note === null || c.lane === "Done" ? {} : { holdFile: note }),
    ...((c.lane !== "To Do" && c.lane !== "Queued") || (off === null && c.heldWith === undefined) ? {} : { start: { ...c.start, reason: off ?? `its programme ${c.heldWith?.programme ?? ""} is held` } }),
  }));
  const queueRows = queueRowsOf(sig.plans ?? [], shown);
  const board: BoardData = { repo, lanes: LANES, queueRows, ...rowsOf(alarms, cards, programmes, t3, full), github: gh.status, t3: t3.status, holdAll, braids: shown, programmes, questions: questionsOf(cards, programmes, t3, full, gh), decided: decidedOf(cards, programmes, full), inbox: { ...inbox, ideas, base: `origin/${ctx.main}`, expected: ctx.expected === null ? null : `${ctx.expected.provider} / ${ctx.expected.model}` }, remote: false, problems, pausesNote: sig.pausesNote ?? null, warnings, limits };
  if (t3.status.state === "ok") {
    alarms.push({ id: "t3", reason: "waits", holds: board.unsure?.length ? null : true, live: [...t3Waits(t3).keys()] });
  }
  return { board, alarms };
}

/** What a held card with a row in a running plan says of where Go will put it (0171, decision 8): its place kept, else the front for a started braid. */
function heldNoteOf(c: BraidCard, rowed: boolean): { readonly heldNote?: { readonly was: string; readonly go: string } } {
  if (c.lane !== "Held" || c.heldByLimit !== null || c.pause?.hold === undefined || !rowed) {
    return {};
  }
  if (c.queue !== null && c.queue.outside !== true) {
    return { heldNote: { was: `was Queued (position ${c.queue.place})`, go: `back to its position, ${c.queue.place}` } };
  }
  return (statusWord(c.status) ?? c.status) === "Working" || c.done > 0 ? { heldNote: { was: "was Working", go: "to the front of the line" } } : {};
}

/** The row items of the running lines that no braid card stands for: a row with no braid, or one whose braid is still being planned. */
function queueRowsOf(plans: NonNullable<Signals["plans"]>, cards: readonly BraidCard[]): QueueRow[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  return plans.flatMap((read) => {
    const plan = read.plan;
    if (plan === null || !planRuns(plan)) {
      return [];
    }
    const line = (plan.queue as readonly QueueEntry[] | undefined) ?? [];
    return line.flatMap((e, i): QueueRow[] => {
      if (e.row === undefined) {
        return [];
      }
      const card = e.braid === null ? undefined : byId.get(e.braid);
      const planning = card === undefined ? e.braid === null : (statusWord(card.status) ?? card.status) === "Backlog" && (card.lane === "To Do" || card.lane === "In Progress");
      return planning ? [{ row: e.row, title: plan.rows.find((r) => r.row === e.row)?.title ?? e.row, braid: e.braid, programme: read.slug, place: i + 1, of: line.length }] : [];
    });
  });
}

/** The board of a read without the step after it: no clock time is started, kept or dropped. */
export const toBoard = (...args: Parameters<typeof deriveBoard>): BoardData => deriveBoard(...args).board;

export function toDetail(tree: Tree, braid: Braid, item: Item, gh: Github, t3: T3 = NO_T3, signals: Signals = noSignals(), ctx: StartContext = NO_START): ItemDetail {
  const sig = withUnblocks([braid], gh, signals);
  const tag = planOfBraid(braid.number, sig.plans)?.slug ?? null;
  const { alarms: _seen, ...base } = toCard(braid, gh, t3, sig, ctx);
  const card = { ...base, programme: tag };
  const own = item === braid ? card : card.strands.find((s) => s.id === item.brief.id);
  return {
    id: item.brief.id,
    title: item.brief.title,
    status: own?.status ?? item.brief.status,
    lane: own?.lane ?? laneOfStatus(item.brief.status),
    labels: item.brief.labels,
    dependencies: item.brief.dependencies,
    order: item.brief.order,
    delivery: item.brief.delivery,
    folder: item.folder,
    branch: item.source?.branch ?? null,
    pr: own?.pr ?? null,
    reason: own?.reason ?? null,
    need: own?.need ?? null,
    ask: own?.ask ?? null,
    running: own?.running ?? false,
    activity: own?.activity ?? null,
    thread: own?.thread ?? null,
    threadRole: own?.threadRole ?? null,
    merge: own?.merge ?? null,
    pause: own?.pause ?? null,
    pm: own?.pm ?? null,
    pmAsk: own?.pmAsk ?? null,
    asks: own?.asks ?? [],
    requests: requestsOf(item === braid ? (id) => id === braid.number || id.startsWith(`${braid.number}/`) : (id) => id === item.brief.id, sig, t3),
    brief: item.brief.body.trim(),
    report: item.hasReport ? tree.read(`${item.folder}/report.md`) : null,
    logs: item.logs.map((name) => ({ name, text: tree.read(`${item.folder}/${name}`) ?? "" })),
    braid: card,
  };
}
