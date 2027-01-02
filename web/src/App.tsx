import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog, Tabs, Tooltip } from "radix-ui";
import { ROLES } from "../../src/braids/roles.ts";
import { ContextBox, Md } from "./Md.tsx";
import { TAG_COLOURS } from "./palette.ts";
import { copyText, type CopyEnv } from "../../src/board/copy.ts";
import { LimitChips, LimitsPanel, LimitsStrip } from "./Limits.tsx";
import { T3Button } from "./T3.tsx";
import { MetricsPage } from "./Metrics.tsx";
import { LANE_LABEL, ageText, cardMarks, leadOf, splitId, strandMarks, t3codeUrl, threadEmoji, type Marks } from "../../src/board/marks.ts";
import { closeMode, hashFor, metricsRoute, openMode, parseHash, programmeHash, pushedAfter, type Route } from "../../src/board/route.ts";
import { filterSearch, parseFilter, parseProgramme, programmeSearch, resolveProject, toggleProject } from "../../src/board/filter.ts";
import { DONE_PAGE, doneNewestFirst, stillAsks, type WaitsView } from "../../src/board/model.ts";
import { askWho, holdOnCard, pauseBox, resumeMode, resumeOnCard, usage, type PauseView } from "../../src/board/pause.ts";
import { asksHow, ContinueButton, GoButton, HoldButton, HeldNote, HoldingBox, LinesContext, StartProgramme, SwitchMarks, ThreadLink } from "./Hold.tsx";
import { GroupContext, GroupHeading, groupsOf, headsOf, useFolded, type GroupScope } from "./Groups.tsx";
import { GoesBackMark, PositionBadge, WorkingLane, WorkLine, type WorkingInfo } from "./Working.tsx";
import { HoldAllBanner, HoldAllButton } from "./HoldAll.tsx";
import type { ProgrammeResume, SprinterItem } from "../../src/board/programme.ts";
import type { PmLine as PmHandling } from "../../src/board/pm.ts";
import { CLOSED_PAGE, requestCount, type RequestRow, type RequestsView } from "../../src/board/record.ts";
import { QuestionsPanel, StaleReadsContext, closedOf } from "./Questions.tsx";
import { SEARCH_EVENT } from "./QuestionControls.tsx";
import { QuestionsContext, RequestChip, RowsContext, SHOW_REQUESTS_EVENT } from "./RequestChip.tsx";
import { RefreshContext, Undelivered } from "./Close.tsx";
import { MarkLine, markEdge, MarksContext, useMark } from "./CardMark.tsx";
import { cardMarks as outgoingMarks } from "../../src/board/move-words.ts";
import { Outgoing } from "./Outgoing.tsx";
import { nothingRead, readingLine, stillLoading } from "./reading.ts";
import { areaTop, setAreaTop, useKeptPlace } from "./pageScroll.ts";
import { BringBack, SnoozeButton } from "./Snooze.tsx";
import { untilWords } from "../../src/braids/snooze.ts";
import { act, isAlive, useSendList, useSettle } from "./sends.ts";
import { useSettleWaits } from "./waits.ts";
import type { AllBoard, TaggedLanded, TaggedOutgoing, TaggedQuestion, TaggedRow } from "../../src/board/combined.ts";
import { sendKey } from "../../src/board/sends.ts";
import { afterClicks, cameBack, plainError } from "../../src/board/outgoing-view.ts";
import { DragScope, Face, HeldDrag, isRowItem, MoveButton, MoveButtons, NotStartedLane, PlaceBadge, QueuedLane, rowItem, Toasts, type RowItem } from "./Lanes.tsx";
import { PlanIcon, UnqueueIcon } from "./Icons.tsx";
import { Hinted } from "./Hint.tsx";
import { isActive, kindWord, laneCards, needsSomeone, NO_FILTER, OPEN_IN_T3, OUTCOME_LABEL, onceLettered, outcomeText, shownCount, splitQuestions, staleReadNote } from "../../src/board/question-list.ts";
import { bothFit, LANE_MIN, LANE_STRIP, lanesMin, PROGRAMMES_WIDTH, questionsMax, questionsWidth, RAIL_WIDTH } from "../../src/board/widths.ts";
import { AutonomyChip, AutonomySection, usePhone } from "./Autonomy.tsx";
import { KeptBack, useDrawnAgain, useKept } from "./kept.ts";
import { chipRest } from "../../src/board/autonomy-words.ts";
import { postAction, useSignInNote, useAll, useItem, useTick, type MergeInfo, type StartInfo, type Tick, type InboxEntry, type BraidCard, type ItemDetail, type Lane, type Loaded, type Need, type PullRequest, type ThreadRole, type StrandCard, type ProjectInfo, type TaggedCard, type TaggedProgramme, type TaggedQueueRow } from "./api.ts";
import { SignInLine } from "./SignInLine.ts";
import { isStale } from "../../src/board/live.ts";
import type { BrokeSign, Signs } from "../../src/board/signs.ts";
import { BrokeMarks, useSigns, WaitsMark } from "./Signs.tsx";
import { ageOf, clock } from "../../src/board/time.ts";
import { queuedNotes, type PaceBoard } from "../../src/board/pace-view.ts";

/** Whether the open details were pushed as a history entry (so closing can go back) or arrived with the page. */
let pushedOpen = false;

/** Whether several projects are served: only then an item's address carries its project (`#/p/<name>/0003`). Set by `App`. */
let severalProjects = false;

/** Opens an item's details. From the bare board it adds a history entry; inside open details it replaces, so one Back closes them. */
export function go(id: string, tab = "brief", project: string | null = null): void {
  const target = hashFor(id, tab, severalProjects ? project : null);
  if (openMode(location.hash) === "push") {
    pushedOpen = true;
    location.hash = target;
  } else {
    location.replace(target);
  }
}

/** Closes the details and returns to the board as it was: Back when we pushed the entry, else replace. */
function closeDetails(): void {
  if (closeMode(pushedOpen) === "back") {
    history.back();
  } else {
    location.replace("#/");
  }
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => {
      const next = parseHash(location.hash);
      pushedOpen = pushedAfter(pushedOpen, next);
      setRoute(next);
    };
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

function Status<T>({ loaded, children }: { loaded: Loaded<T>; children: (data: T) => ReactNode }) {
  if (loaded.state === "loading") {
    return <p className="p-6 text-slate-500">Loading…</p>;
  }
  if (loaded.state === "error") {
    return <p className="m-6 rounded-lg bg-red-50 p-4 text-red-800">{loaded.message}</p>;
  }
  return <>{children(loaded.data)}</>;
}

/** One colour per lane; the dot, the column header and the progress bar use them. */
const LANE_DOT: Record<Lane, string> = {
  "To Do": "bg-slate-300",
  "In Progress": "bg-blue-600",
  Queued: "bg-slate-500",
  Held: "bg-sky-600",
  Done: "bg-green-600",
};

function LaneDot({ lane }: { lane: Lane }) {
  return <span className={`size-2 flex-none rounded-full ${LANE_DOT[lane]}`} />;
}

/** A long hover text (T3's error) wraps instead of running off the screen. */
const WRAP = "max-w-sm break-words whitespace-pre-wrap";

/** The icons of a failed thread's reasons (docs/board.md, "Why a thread failed"). */
const FAILURE_ICON = {
  limit: <><path d="M4 18a8.5 8.5 0 1 1 16 0" /><path d="M12 15l4.5-5" /><circle cx="12" cy="16" r="1.5" /></>,
  provider: <><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.3 9.6 4.2 4.2 0 0 0 7 18z" /><path d="M12 9v4M12 15.8v.2" /></>,
  stopped: <><circle cx="12" cy="12" r="9" /><rect x="9" y="9" width="6" height="6" fill="currentColor" /></>,
  other: <><path d="M12 4L2.5 20h19z" /><path d="M12 10v4M12 17v.2" /></>,
} as const;

/** A small round icon with a hover text; the text is also the aria-label. */
function Icon({ tip, children, className = "", wrap = false }: { tip: string; children: ReactNode; className?: string; wrap?: boolean }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <span role="img" aria-label={tip} tabIndex={0} className={`inline-flex size-4 flex-none items-center justify-center ${className}`}>
          {children}
        </span>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={4} className={`z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white ${wrap ? WRAP : "max-w-sm whitespace-pre-line"}`}>
          {tip}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

const svg = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

function ReasonMark({ kind, tooltip, count }: { kind: string; tooltip: string; count?: number }) {
  if (count !== undefined) {
    // Several questions, Details off: the ? icon with their count, whichever is newest.
    return (
      <Icon tip={tooltip} className="relative rounded-full bg-amber-500 text-[11px] font-bold text-white">
        ?<sup aria-hidden className="absolute -top-1.5 left-2.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-amber-500 bg-white px-0.5 text-[9.5px] text-slate-900">{count}</sup>
      </Icon>
    );
  }
  if (kind === "question") {
    return <Icon tip={tooltip} className="rounded-full bg-amber-500 text-[11px] font-bold text-white">?</Icon>;
  }
  if (kind === "checks") {
    return (
      <Icon tip={tooltip} className="rounded-full bg-red-600 text-white">
        <svg {...svg} width={10} height={10} strokeWidth={3.5}><path d="M6 6l12 12M18 6L6 18" /></svg>
      </Icon>
    );
  }
  if (kind === "stalled") {
    return (
      <Icon tip={tooltip} className="text-red-600">
        <svg {...svg} strokeWidth={2.2}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      </Icon>
    );
  }
  if (kind.startsWith("failed-")) {
    return (
      <Icon tip={tooltip} className="text-red-600" wrap>
        <svg {...svg} strokeWidth={2.2}>{FAILURE_ICON[kind.slice(7) as keyof typeof FAILURE_ICON]}</svg>
      </Icon>
    );
  }
  if (kind === "limit") {
    return <Icon tip={tooltip} className="text-amber-500">⚖</Icon>;
  }
  if (kind === "long") {
    return <Icon tip={tooltip} className="text-amber-600">⏱</Icon>;
  }
  if (kind === "look") {
    // A look request or an FYI blocks nothing: a quiet eye, not the amber of a question.
    return (
      <Icon tip={tooltip} className="text-slate-500">
        <svg {...svg} strokeWidth={2.2}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
      </Icon>
    );
  }
  if (kind === "plan") {
    return (
      <Icon tip={tooltip} className="text-amber-500">
        <svg {...svg} strokeWidth={2.2}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 12h6M9 16h4" /></svg>
      </Icon>
    );
  }
  return (
    <Icon tip={tooltip} className="text-amber-500">
      <svg {...svg} fill="currentColor" stroke="none"><path d="M5 2h2v20H5zM8 3h12l-3 5 3 5H8z" /></svg>
    </Icon>
  );
}

/** Reason icons, the review eye, the wrench and the Done tick, in this order. */
function Marks({ marks }: { marks: Marks }) {
  return (
    <span className="inline-flex flex-none items-center gap-1.5">
      {marks.reasons.map((r) => (
        <ReasonMark key={r.kind} kind={r.kind} tooltip={r.tooltip} {...(r.count === undefined ? {} : { count: r.count })} />
      ))}
      {marks.paused !== null && (
        <Icon tip={marks.paused.tooltip} className={PAUSE_TONE[marks.paused.state].icon}>
          <svg {...svg} strokeWidth={2.4}><circle cx="12" cy="12" r="9" /><path d="M10 9v6M14 9v6" /></svg>
        </Icon>
      )}
      {marks.pm !== null && (
        <Icon tip={marks.pm} className="text-teal-700">
          <span aria-hidden>🧭</span>
        </Icon>
      )}
      {marks.review !== null && (
        <Icon tip={marks.review} className="text-violet-600">
          <svg {...svg} strokeWidth={2.2}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
        </Icon>
      )}
      {marks.done && (
        <Icon tip="Done" className="text-green-600">
          <svg {...svg} strokeWidth={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </Icon>
      )}
      {marks.activities.map((a) =>
        a.kind === "agent" ? (
          <Icon key={a.kind} tip={a.tooltip} className="motion-safe:animate-[wob_2s_ease-in-out_infinite] text-blue-600">
            <svg {...svg} strokeWidth={2.2}><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.4-.6-.6-2.4z" /></svg>
          </Icon>
        ) : a.kind === "review" ? (
          <Icon key={a.kind} tip={a.tooltip} className="text-blue-600">
            <svg {...svg} strokeWidth={2.2}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg>
          </Icon>
        ) : (
          <Icon key={a.kind} tip={a.tooltip} className="text-blue-600">
            <svg {...svg} strokeWidth={2.2} className="motion-safe:animate-spin"><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></svg>
          </Icon>
        ),
      )}
    </span>
  );
}

const NEED_TONE = {
  review: "border-violet-600 bg-violet-50 text-violet-900",
  bad: "border-red-600 bg-red-50 text-red-900",
  wait: "border-amber-500 bg-amber-50 text-amber-900",
} as const;

/** A paused braid: sky while it waits for its resume, amber once the resume is overdue. */
const PAUSE_TONE = {
  paused: { icon: "text-sky-600", box: "border-sky-600 bg-sky-50 text-sky-900" },
  pausing: { icon: "animate-pulse text-sky-600", box: "border-sky-600 bg-sky-50 text-sky-900" },
  due: { icon: "text-amber-600", box: "border-amber-500 bg-amber-50 text-amber-900" },
} as const;

/** The card's line for a paused braid in Working or To Do: the pause, and who paused it or when it reads Stalled. */
function PauseLine({ pause }: { pause: PauseView }) {
  return (
    <div className={`mt-1.5 rounded-md border-l-[3px] px-1.5 py-1 text-[12.5px] leading-snug ${PAUSE_TONE[pause.state].box}`}>
      {pause.text}
      <small className="mt-px block text-[11px] text-slate-500">{pause.note}</small>
    </div>
  );
}

/** A Held card's box: who held it, since when, why, what it waits for and the replies; a limit pause says its provider window and when it resumes. */
function HeldBox({ pause, note, over }: { pause: PauseView; note?: TaggedCard["heldNote"]; over?: TaggedCard["heldWith"] }) {
  const hold = pause.hold;
  if (hold === undefined) {
    return <PauseLine pause={pause} />;
  }
  return (
    <div className={`mt-1.5 rounded-md border-l-[3px] px-1.5 py-1 text-[12.5px] leading-snug ${PAUSE_TONE[pause.state].box}`}>
      <b>⏸ Held by {hold.who}</b> · since {hold.since}{note !== undefined && <> · {note.was}</>}
      <br />
      <span className="break-words">{hold.words === null ? "The plan says held" : `“${hold.words}”`}</span>
      {hold.waitsFor !== null && <small className="mt-px block break-words text-[11px] text-slate-500">waits for: {hold.waitsFor}</small>}
      {hold.replies !== "" && <small className="mt-px block text-[11px] text-slate-500">{hold.replies}</small>}
      {over !== undefined && <small className="mt-px block text-[11px] text-slate-500">Its own hold: it stays when {over.programme === null ? "Go all ends Hold all" : `${over.all ? "Hold all or " : ""}${over.programme} is released`}</small>}
      {note !== undefined && <small className="mt-px block text-[11px] text-slate-500">Go: {note.go}</small>}
    </div>
  );
}

/** The mark of a request on a held or paused braid. */
export function HeldChip({ as }: { as: "held" | "paused" }) {
  return <span className="mr-1 whitespace-nowrap rounded-full bg-sky-600 px-1.5 text-[10.5px] font-bold uppercase text-white">{as}</span>;
}

/** `the PM expects to answer by 04:00`. */
const expectsBy = (eta: string): string => `the PM expects to answer by ${clock(eta, new Date())}`;

/** The card's line for a request the PM is handling: it keeps the lane the item's other state gives. */
function PmLine({ pm }: { pm: PmHandling }) {
  if (pm.fyi === true) {
    return (
      <div className="mt-1.5 rounded-md border-l-[3px] border-slate-400 bg-slate-50 px-1.5 py-1 text-[12.5px] leading-snug text-slate-800">
        👁 {pm.text}
        <ContextBox text={pm.context} note={pm.note} />
        <small className="mt-px block text-[11px] text-slate-500">for you to see, {pm.age} ago · nothing waits on it · Acknowledge or Dismiss it in the Questions panel</small>
      </div>
    );
  }
  return (
    <div className="mt-1.5 rounded-md border-l-[3px] border-teal-700 bg-teal-50 px-1.5 py-1 text-[12.5px] leading-snug text-teal-900">
      {pm.held !== undefined && <HeldChip as={pm.held.as} />}🧭 {pm.text}
      {pm.more !== undefined && <b className="ml-1 whitespace-nowrap font-semibold">+{pm.more} more</b>}
      <ContextBox text={pm.context} note={pm.note} />
      <small className="mt-px block text-[11px] text-slate-500">
        {pm.forwarded === true ? `the PM asked you ${pm.age} ago · ${pm.held?.quiet === true ? `no push while ${pm.held.as}` : "it pushes from the PM's thread"}` : `to the PM ${pm.age} ago${pm.eta === undefined ? "" : ` · ${expectsBy(pm.eta)}`} · no push; it comes to you if the PM doesn't answer`}
      </small>
    </div>
  );
}

const toneOf = (need: Need): string => NEED_TONE[need.kind === "review" ? "review" : need.kind === "checks failed" || need.kind === "stalled" || (need.kind === "limit" && need.text.startsWith("Pause failed")) ? "bad" : "wait"];

/** A long turn's line, as 0086/A drew it: what runs and how long, and the link to the thread. */
function LongWords({ need }: { need: Need }) {
  const [, rest = need.text] = /^Long turn: (.*)$/s.exec(need.text) ?? [];
  return (
    <>
      <span aria-hidden>⏱ </span>
      <b>Long turn:</b> {rest}
      {need.link != null && (
        <>
          <br />
          <a href={need.link} onClick={(e) => e.stopPropagation()} className="font-semibold text-blue-700 underline max-md:inline-block max-md:min-h-11 max-md:pt-3">Open thread</a>
        </>
      )}
    </>
  );
}

/** A card's need that is no request (a stall, failing checks, a broken wait), also under a request; requests are the count chip. */
const notRequest = (need: Need | null): Need | null => (need === null ? null : need.code === undefined ? need : notRequest(need.also ?? null));

/** The PM line a braid card keeps: the PM handling it. A forwarded request and an FYI ask the user, so the chip counts them. */
const pmHandling = (pm: PmHandling | null): PmHandling | null => (pm === null || pm.forwarded === true || pm.fyi === true ? null : pm);

/** A braid card's count chip for its and its strands' open requests (0169), from the Questions panel's own list. */
const BraidChip = ({ braid }: { braid: TaggedCard }) => <RequestChip owner={{ braid: `${braid.project}/${braid.id}` }} />;

/** A card whose questions the user snoozed (0183/C, frame 7): it keeps the lane it has without them, says until when, and takes no slot of its programme while nothing of it runs. */
function SnoozedBadge({ braid }: { braid: TaggedCard }) {
  const first = braid.snoozed?.[0];
  if (first === undefined || braid.lane === "Done") {
    return null;
  }
  const n = braid.snoozed?.length ?? 0;
  const day = new Date(first.until).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  return (
    <div data-snoozed-badge title={braid.snoozed?.map((s) => `${s.handle} (${s.item}) until ${untilWords(s.until)}${s.by === "programme" ? ", its programme's snooze" : ""}`).join("\n")} className="mt-1.5 rounded-md bg-violet-50 px-1.5 py-0.5 text-[11.5px] text-violet-800">
      <span aria-hidden>⏰</span> {n === 1 ? "question" : `${n} questions`} snoozed until {day}
      {braid.programme !== null && !braid.running && braid.activity === null && <span className="text-slate-500"> · takes no slot of its programme</span>}
    </div>
  );
}

/**
 * A card's marks (0205/D), Details on or off: that it waits for the user, which opens the panel there, else its count chip (an FYI, a
 * question of no active braid); and what broke. With its strands open, theirs stand on their rows.
 */
function CardSignLines({ braid, signs, open = false }: { braid: TaggedCard; signs: Signs; open?: boolean }) {
  return (
    <>
      {signs.waits === null ? <BraidChip braid={braid} /> : <WaitsMark braid={braid} sign={signs.waits} />}
      <BrokeMarks project={braid.project} signs={open ? signs.broke.filter((s) => s.who === null) : signs.broke} />
    </>
  );
}

/** The marks of a Done braid in its row: an open request stays with it, whatever the Details setting. */
function DoneSigns({ braid }: { braid: TaggedCard }) {
  return <CardSignLines braid={braid} signs={useSigns(braid)} />;
}

/** What answering a request unblocks and what the user does, on one line: `blocks 0072/B, 0072/C · decide`; just `decide` when nothing waits on it. */
export function BlockLine({ blocks, act }: { blocks: readonly string[] | undefined; act: string | undefined }) {
  if (act === undefined) {
    return null;
  }
  return (
    <span className="break-words">
      {blocks !== undefined && blocks.length > 0 && <b className="font-semibold">blocks {blocks.join(", ")} · </b>}
      <b className="whitespace-nowrap rounded-full bg-black/10 px-1.5 text-[10.5px] font-bold uppercase">{act}</b>
    </span>
  );
}

/** A request's handle (`yellow-bear-5asx`), the name to use for it in any thread. A click, tap or Enter copies it and says "copied" for a moment; the card under it stays as it is. */
export function CodeChip({ code }: { code: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = (e: { stopPropagation(): void; preventDefault(): void }) => {
    e.stopPropagation();
    e.preventDefault();
    void copyText(code, { isSecureContext: window.isSecureContext, clipboard: navigator.clipboard, document: document as unknown as CopyEnv["document"] }).then((ok) => {
      setState(ok ? "copied" : "failed");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setState("idle"), 1500);
    });
  };
  return (
    <button type="button" title={`Copy ${code}`} onClick={copy} className="relative cursor-copy whitespace-nowrap rounded border-0 bg-slate-900 p-0 px-1.5 align-baseline font-mono text-[11.5px] font-semibold text-amber-200">
      {code}
      {state !== "idle" && (
        <span role="status" className={`absolute -top-5 left-0 rounded px-1.5 py-px text-[11px] font-medium whitespace-nowrap text-white shadow max-md:inset-0 max-md:flex max-md:min-w-max max-md:items-center max-md:justify-center ${state === "copied" ? "bg-emerald-700" : "bg-red-700"}`}>
          {state === "copied" ? "copied" : "copy failed"}
        </span>
      )}
    </button>
  );
}

/** "Open asking thread": the T3 app link of the thread that asked; nothing when T3 doesn't list it. */
export function AskingLink({ link, t3 = false }: { link: string | null; t3?: boolean | undefined }) {
  const app = link === null ? null : t3codeUrl(link);
  if (app === null) {
    return null;
  }
  return (
    <a href={app} onClick={(e) => e.stopPropagation()} className="ml-1.5 mt-1 inline-block whitespace-nowrap rounded border border-blue-200 bg-white px-1.5 text-[11.5px] text-blue-600 no-underline hover:border-blue-600">
      {t3 ? OPEN_IN_T3 : "↗ Open asking thread"}
    </a>
  );
}

/** What a request waits for, in words. */
function doneWhenText(doneWhen: string): string {
  const i = doneWhen.indexOf(":");
  const value = doneWhen.slice(i + 1);
  return i < 0 ? "done when answered" : doneWhen.startsWith("pr:") ? `done when PR #${value} is merged` : doneWhen.startsWith("braid:") ? `done when ${value} is merged into main` : doneWhen.startsWith("time:") ? `done at ${clock(value, new Date())}` : `done when ${doneWhen}`;
}

/** A timed wait's time (`time:<iso>`) as the card says it: `04:15` today, else the short date and time. */
function untilText(doneWhen: string): string {
  return clock(doneWhen.slice(5), new Date());
}

/** The quiet line on the asking braid's card for a request to another braid, or a timed wait (`to: self`): it doesn't ask the user. */
function WaitLine({ row }: { row: RequestRow }) {
  const timed = row.to === "self";
  return (
    <div className="mt-1.5 rounded-md border-l-[3px] border-slate-300 bg-slate-50 px-1.5 py-1 text-[12.5px] leading-snug text-slate-700">
      {timed ? `Waiting until ${untilText(row.doneWhen)}` : `Waiting on braid ${row.to}`}: <CodeChip code={row.handle} /> {row.text}
      <small className="mt-px block text-[11px] text-slate-500">
        {timed ? "the board wakes it then" : doneWhenText(row.doneWhen)} · {row.item} {timed ? "waits since" : "asked"} {row.age} ago
        <AskingLink link={row.link} />
      </small>
    </div>
  );
}

/** The quiet line of failed checks a timed wait says are expected (0221). */
function ExpectedLine({ text, name, className = "mt-1.5" }: { text: string; name?: string; className?: string }) {
  return (
    <div className={`rounded-md border-l-[3px] border-slate-300 bg-slate-50 px-1.5 py-1 text-[12.5px] leading-snug text-slate-700 ${className}`}>
      {name === undefined ? text : `${name} ${text}`}
    </div>
  );
}

/** The quiet line of a strand parked behind a sibling it depends on. */
function ParkedLine({ strand, name = false, className = "mt-1.5" }: { strand: StrandCard; name?: boolean; className?: string }) {
  return (
    <div className={`rounded-md border-l-[3px] border-slate-300 bg-slate-50 px-1.5 py-1 text-[12.5px] leading-snug text-slate-700 ${className}`}>
      {name ? `${strand.id} waiting` : "Waiting"} on {strand.waitingOn}
    </div>
  );
}

function Badge({ children, tone = "bg-slate-200 text-slate-700" }: { children: ReactNode; tone?: string }) {
  return <span className={`rounded-full px-2 py-px text-[11px] ${tone}`}>{children}</span>;
}

const StartIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 4.5v15l13-7.5z" />
  </svg>
);
const MergeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
    <circle cx="6" cy="5" r="2" />
    <circle cx="6" cy="19" r="2" />
    <circle cx="18" cy="12" r="2" />
    <path d="M6 7v10M8 5c6 0 10 2 10 5" />
  </svg>
);

/** A braid number or strand id in full: the leading zeros in normal weight, the significant digits bold (`00`**`34`**`/A`). */
function Id({ id }: { id: string }) {
  // `id` is an id (`0034/A`) or text that holds ids (an inbox source such as `review 0012/A`).
  return (
    <>
      {id.split(/(\b\d{4}(?:\/[A-Z]{1,2})?\b)/).map((part, i) => {
        if (i % 2 === 0) {
          return part;
        }
        const { zeros, digits, rest } = splitId(part);
        return <span key={i}>{zeros}<b className="font-bold text-slate-900">{digits}</b>{rest}</span>;
      })}
    </>
  );
}

/** A 24 px button; below `md` (a phone) it is at least 44 px. Start and Merge carry their one-word label there; the thread buttons stay an emoji. */
const BUTTON = "flex size-6 items-center justify-center gap-1.5 rounded-md border max-md:size-auto max-md:min-h-11 max-md:min-w-11 max-md:px-4 max-md:text-sm max-md:font-semibold";
const EMOJI_BUTTON = "text-[13px] leading-none max-md:text-xl";

/** The label shown on a phone only; desktop buttons are icon-only with a tooltip. */
const Label = ({ children }: { children: ReactNode }) => <span className="md:hidden">{children}</span>;

/** The project the item being drawn belongs to: every action sends it. */
export const ProjectContext = createContext("");

/** The projects served (in served order) and whether the page tells them apart; one project served looks as it always did. */
interface Scope {
  readonly projects: ReadonlyMap<string, { readonly info: ProjectInfo; readonly index: number }>;
  /** More than one project is served: items are addressed with their project and the project block shows. */
  readonly several: boolean;
  /** More than one project is shown: cards and inbox entries carry a project tag. */
  readonly tagged: boolean;
}
const ScopeContext = createContext<Scope>({ projects: new Map(), several: false, tagged: false });

const colourOf = (index: number) => TAG_COLOURS[index % TAG_COLOURS.length] ?? TAG_COLOURS[0];

/** A project's name with its colour; a ⚠ when its latest read failed (the card shows the older board). */
export function ProjectTag({ name }: { name: string }) {
  const entry = useContext(ScopeContext).projects.get(name);
  const c = colourOf(entry?.index ?? 0);
  const failed = entry?.info.failure != null;
  return (
    <span
      data-project-tag={name}
      title={failed ? `Reading ${name} failed ${ageOf(entry.info.ageMs)} ago: this is its older board` : undefined}
      className={`inline-flex items-center gap-1 rounded-full border bg-white px-1.5 text-[11px] font-semibold ${c.text} ${c.border}`}
    >
      <span className={`size-2 flex-none rounded-full ${c.dot}`} />
      {name}
      {failed && <span aria-label="read failed" className="font-bold text-red-700">⚠</span>}
    </span>
  );
}

/** Whether the server says this page came over Tailscale (`remote` in the board data), not from the local board. */
const RemoteContext = createContext(false);

/**
 * Open thread: a small button that opens the item's thread in the T3 desktop app (the server opens it); on a phone, the
 * thread's `t3code://` app link. Over Tailscale (the server refuses `open` there) only the app link, at every width.
 * Nothing is drawn when there is no thread. `coordinator` is the braid's Coordinator button: the same, for the coordinator
 * thread (the server is asked with `thread: "coordinator"`), a 🧠 and an accent colour.
 */
function OpenThread({ id, link, role = null, coordinator = false, idea = false }: { id: string; link: string | null; role?: ThreadRole | null; coordinator?: boolean; idea?: boolean }) {
  const remoteBoard = useContext(RemoteContext);
  const project = useContext(ProjectContext);
  const [error, setError] = useState<string | null>(null);
  if (link === null) {
    return null;
  }
  const app = t3codeUrl(link);
  const what = coordinator ? "Open the coordinator thread" : "Open thread";
  const emoji = coordinator || idea ? ROLES.coordinator : threadEmoji(role);
  const tone = coordinator ? "border-blue-600 text-blue-700" : "border-slate-200 text-slate-700";
  if (remoteBoard && app === null) {
    return null;
  }
  return (
    <>
      {app !== null && (
        <a href={app} onClick={(e) => e.stopPropagation()} aria-label={`${what} in the T3 app`} title={`${what} in the T3 app`} className={`${BUTTON} ${tone} bg-white no-underline ${remoteBoard ? "" : "md:hidden"}`}>
          <span aria-hidden="true" className={EMOJI_BUTTON}>{emoji}</span>
        </a>
      )}
    {!remoteBoard && (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          aria-label={`${what} in T3`}
          onClick={(e) => {
            e.stopPropagation();
            setError(null);
            postAction("open", idea ? { project, idea: id } : coordinator ? { project, id, thread: "coordinator" } : { project, id }).catch((err: unknown) => setError(err instanceof Error ? err.message : "failed"));
          }}
          className={`${BUTTON} ${app === null ? "" : "max-md:hidden"} ${error === null ? tone : "border-red-600 text-red-700"} bg-white hover:border-blue-600`}
        >
          <span aria-hidden="true" className={EMOJI_BUTTON}>{emoji}</span>
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">{error ?? `${what} in T3`}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
    )}
    </>
  );
}

const short = (head: string | null): string => (head ?? "unknown").slice(0, 7);
const CHECK_MARK = { passing: "text-green-600", failing: "text-red-600", pending: "text-amber-500" } as const;

/**
 * Merge on request: opens the confirmation; on confirm the server asks the coordinator that handed the PR
 * over. Off, with its reason in the tooltip, when there is no open review request or coordinator thread,
 * the checks aren't green, or a click for this head is on its way or out. The dialog closes at the click; the card then says how far it is (0204/D).
 */
export function MergeButton({ id, merge }: { id: string; merge: MergeInfo | null }) {
  const project = useContext(ProjectContext);
  const [open, setOpen] = useState(false);
  const refresh = useContext(RefreshContext);
  const mark = useMark(project, id);
  const asking = mark?.of === "merge" && mark.busy === true && mark.head === merge?.head;
  const reason = merge === null ? "no open review request" : asking ? "the coordinator is being asked" : merge.reason;
  const confirm = () => {
    if (merge?.head == null) {
      return;
    }
    setOpen(false);
    void act(project, "merge", { id, head: merge.head, pr: merge.pr }, refresh);
  };
  if (merge === null || reason !== null) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <span className="inline-flex" tabIndex={0} aria-label={`Merge: ${reason ?? ""}`}>
              <button type="button" disabled aria-label="Merge" className={`${BUTTON} cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400`}>
                <MergeIcon /> <Label>Merge</Label>
              </button>
            </span>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">Merge: {reason}</Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </span>
    );
  }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <Dialog.Trigger asChild>
            <button type="button" aria-label="Merge" onClick={(e) => e.stopPropagation()} className={`${BUTTON} cursor-pointer border-violet-600 bg-violet-600 text-white hover:bg-violet-700`}>
              <MergeIcon /> <Label>Merge</Label>
            </button>
          </Dialog.Trigger>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">Merge: ask the coordinator</Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
        <Dialog.Content onClick={(e) => e.stopPropagation()} className="fixed left-1/2 top-1/2 z-50 w-[440px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xl">
          <Dialog.Title className="text-base font-semibold">Merge PR #{merge.pr}?</Dialog.Title>
          <Dialog.Description className="mb-3 text-slate-500">{id}</Dialog.Description>
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
            <dt className="text-slate-500">PR</dt>
            <dd>#{merge.pr}{merge.branch !== null && <> <code className="break-all text-xs">{merge.branch}</code></>}</dd>
            <dt className="text-slate-500">Head commit</dt>
            <dd><code className="text-xs">{short(merge.head)}</code></dd>
            <dt className="text-slate-500">Merges into</dt>
            <dd><code className="break-all text-xs">{merge.target ?? "unknown"}</code></dd>
            <dt className="text-slate-500">Checks</dt>
            <dd>
              {merge.runs.length === 0 && (merge.checks ?? "unknown")}
              {merge.runs.map((c) => (
                <div key={c.name}><span className={CHECK_MARK[c.result]}>{c.result === "passing" ? "✓" : c.result === "failing" ? "✗" : "…"}</span> {c.name}</div>
              ))}
            </dd>
          </dl>
          <p className="mt-3 text-xs text-slate-500">Tells the coordinator that handed over the PR: “Merge #{merge.pr} at {short(merge.head)}, from the board.” The board does not merge itself.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600">Cancel</Dialog.Close>
            <button type="button" onClick={confirm} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-violet-600 bg-violet-600 px-3 py-1 font-semibold text-white hover:bg-violet-700">
              <MergeIcon /> Ask coordinator to merge
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The warning style of the mockups (`#warn`): a coordinator on another model than BRAID.md names. */
/** The size valve's mark (docs/board.md, "Long threads"): the coordinator's or PM's thread is long, its context large, or its hand-off pending. */
function LongThread({ text }: { text: string }) {
  return (
    <div role="status" data-long-thread title="At a safe moment the board asks this thread for its hand-off, then starts it again in a fresh context" className="mt-1.5 rounded-md border-l-[3px] border-violet-500 bg-violet-50 px-1.5 py-1 text-[12.5px] leading-snug text-violet-900">
      <span aria-hidden>🧵</span> {text}
    </div>
  );
}

function Warn({ children }: { children: ReactNode }) {
  return <div role="status" className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-1.5 py-1 text-[12.5px] leading-snug text-amber-900">{children}</div>;
}

interface Launched {
  readonly link: string | null;
  readonly warning: string | null;
}

/**
 * Start: opens the confirmation; on confirm the dialog closes and the board launches a new coordinator thread for the braid behind it
 * (0204/D). Off, with `Start: <reason>` in the tooltip, when T3 isn't reachable, the braid isn't To Do, a coordinator runs or a Start
 * is on its way.
 */
/** A button with words (Plan it) instead of the 24 px icon. */
const WORDS = "!size-auto px-2 py-0.5 text-xs max-md:min-h-11 max-md:min-w-11";

function StartButton({ id, start, label = "Start" }: { id: string; start: StartInfo; label?: string }) {
  const project = useContext(ProjectContext);
  const [open, setOpen] = useState(false);
  const refresh = useContext(RefreshContext);
  const mark = useMark(project, id);
  const confirm = () => {
    setOpen(false);
    void act(project, "start", { id }, refresh);
  };
  const reason = start.reason ?? (mark?.of === "start" && mark.busy === true ? "a coordinator for this braid is being started" : null);
  if (reason !== null) {
    return (
      <span className="inline-flex items-center gap-1.5">
        {/* A disabled button takes no pointer events: the span does, so a long press says why (0170/D). */}
        <Hinted tip={`${label}: ${reason}`}>
          <span className="inline-flex" tabIndex={0} aria-label={`${label}: ${reason}`}>
            <button type="button" disabled aria-label={label} className={`${BUTTON} ${label === "Start" ? "" : WORDS} pointer-events-none border-slate-200 bg-slate-100 text-slate-400`}>
              {label === "Start" ? <><StartIcon /> <Label>{label}</Label></> : <Face label={label} icon={<PlanIcon />} />}
            </button>
          </span>
        </Hinted>
      </span>
    );
  }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Hinted tip={`${label}: launch a coordinator`}>
        <Dialog.Trigger asChild>
          <button type="button" aria-label={label} onClick={(e) => e.stopPropagation()} className={`${BUTTON} ${label === "Start" ? "" : WORDS} cursor-pointer border-blue-600 bg-blue-600 text-white hover:bg-blue-700`}>
            {label === "Start" ? <><StartIcon /> <Label>{label}</Label></> : <Face label={label} icon={<PlanIcon />} />}
          </button>
        </Dialog.Trigger>
      </Hinted>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
        <Dialog.Content onClick={(e) => e.stopPropagation()} className="fixed left-1/2 top-1/2 z-50 w-[440px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xl">
          <Dialog.Title className="text-base font-semibold">Start braid {id}?</Dialog.Title>
          <Dialog.Description className="mb-3 text-slate-500">A new coordinator thread runs it.</Dialog.Description>
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
            <dt className="text-slate-500">Launches</dt>
            <dd>a new <b>coordinator thread</b> in T3 that runs the braid and starts its workers</dd>
            <dt className="text-slate-500">Model</dt>
            <dd>T3 project default{start.expected !== null && <>; BRAID.md names <code className="text-xs">{start.expected}</code></>}</dd>
            <dt className="text-slate-500">Base branch</dt>
            <dd><code className="break-all text-xs">{start.base}</code>{start.planned ? <> (the braid branch)</> : <> (the main branch; the item has no braid branch yet)</>}</dd>
          </dl>
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600">Cancel</Dialog.Close>
            <button type="button" onClick={confirm} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-blue-600 bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700">
              <StartIcon /> Start coordinator
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const RetryIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <path d="M20 12a8 8 0 1 1-2.3-5.7" />
    <path d="M20 4v5h-5" />
  </svg>
);

/**
 * Resume now (0074/D): an icon-only button (▶, ↻ while a resume is pending) with its words in the tooltip, and a confirmation that
 * says what is sent. The server marks the records; the acting board sends through the one resume path.
 */
function ResumeButton({ tip, retry, title, sub, rows, foot, confirm, body }: { tip: string; retry: boolean; title: string; sub: string; rows: readonly (readonly [string, ReactNode])[]; foot: string; confirm: string; body: object }) {
  const project = useContext(ProjectContext);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await postAction("resume", { project, ...body });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <Hinted tip={tip}>
        <Dialog.Trigger asChild>
          <button type="button" aria-label={tip} onClick={(e) => e.stopPropagation()} className={`${BUTTON} cursor-pointer border-sky-600 bg-sky-600 text-white hover:bg-sky-700`}>
            {retry ? <RetryIcon /> : <StartIcon />}
          </button>
        </Dialog.Trigger>
      </Hinted>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
        <Dialog.Content onClick={(e) => e.stopPropagation()} className="fixed left-1/2 top-1/2 z-50 w-[460px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xl">
          <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mb-3 text-slate-500">{sub}</Dialog.Description>
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-500">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-slate-500">{foot}</p>
          {error !== null && <p role="alert" className="mt-3 rounded-md border-l-[3px] border-red-600 bg-red-50 px-2.5 py-1.5 text-[13px] text-red-900">{error}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600">Cancel</Dialog.Close>
            <button type="button" disabled={busy} onClick={() => void go()} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60">
              {retry ? <RetryIcon /> : <StartIcon />} {busy ? "Sending…" : confirm}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A paused braid's Resume now: directly without a PM, through the PM on a PM-run braid; ↻ while a send is pending. None on a hold. */
function BraidResume({ id, pause }: { id: string; pause: PauseView }) {
  const p = pause.record;
  const mode = resumeMode(p);
  if (mode === null) {
    return null;
  }
  const now = new Date();
  const r = p.resuming;
  const retry = r?.failedSince != null;
  const ask = mode !== "direct";
  const who = askWho(p);
  const tip = retry ? "Retry the resume now" : ask ? (r?.askedAt != null ? `Ask ${who} again to resume` : `Ask ${who} to resume`) : "Resume now";
  const agents = (p.targets ?? []).filter((t) => t.kind !== "pm");
  const rows: [string, ReactNode][] = [
    ["Paused for", `${usage(p)} since ${clock(p.at, now)}`],
    [
      "Sends to",
      ask ? (
        `${who}, one message`
      ) : (
        <>
          {agents.map((t) => (
            <div key={t.thread}>
              {t.item} {t.kind} · <code className="text-xs">{t.thread.slice(0, 12)}…</code>
            </div>
          ))}
        </>
      ),
    ],
    ["Then", ask ? `nothing else: ${who} resumes it with braid resume ${id} --limit` : `clears the board's record for ${id}`],
  ];
  return (
    <ResumeButton
      tip={tip}
      retry={retry}
      title={ask ? `Ask ${who} to resume ${id}?` : `Resume ${id} now?`}
      sub={retry ? `Resume pending since ${clock(r?.failedSince ?? p.at, now)}` : `Paused since ${clock(p.at, now)}`}
      rows={rows}
      foot={ask ? `${who === "the PM" ? "The PM" : "The coordinator"} gets one message naming the paused braid and the command that resumes it. A send T3 can't take is tried again at each refresh; a thread T3 says it can't find is given up after three tries, until the board restarts.` : "Each thread gets its resume text by code, the same path as the board's timer and braid resume --limit. A thread T3 can't reach stays pending and is tried again at each refresh; one T3 says it can't find is given up after three tries, until the board restarts (braid resume --limit still sends)."}
      confirm={ask ? `Ask ${who}` : retry ? "Retry now" : "Resume now"}
      body={{ braid: id }}
    />
  );
}

/**
 * Hold and Go on a braid's card (0086/E, frame 4): Hold on a braid with a thread that isn't held; Go on a held one. On a braid held
 * with its programme, Go says it releases this braid only and offers the programme's Go.
 */
function BraidHoldGo({ braid }: { braid: TaggedCard }) {
  const p = braid.pause;
  const hold = p?.hold;
  const threaded = (braid.coordinator?.link ?? braid.thread) !== null;
  if (hold === undefined || p === null) {
    return holdOnCard(p, braid.lane, threaded) ? (
      <HoldButton
        project={braid.project}
        tip="Hold: stop this braid's threads"
        title={`Hold ${braid.id}?`}
        sub={`${braid.title} · sent to its coordinator and every working thread${braid.programme === null ? "" : ", and the PM of " + braid.programme}. A busy thread gets it at its next turn.`}
        body={{ braid: braid.id }}
      />
    ) : null;
  }
  const record = p.record;
  // The threads besides the coordinator and the PM that were told of the hold: a thread whose send failed gets no go text.
  const told = (record.targets ?? []).filter((t) => t.kind !== "pm" && t.kind !== "coordinator" && !(record.replies?.failed ?? []).includes(t.thread)).length;
  const rows: [string, ReactNode][] = [
    ["Reason", hold.words === null ? "the plan says held" : `“${hold.words}”`],
    ...(hold.waitsFor === null ? [] : [["Waits for", hold.waitsFor] as [string, ReactNode]]),
    ...(record.programme === undefined ? [] : [["Programme", `held with ${record.programme}: this Go releases ${braid.id} only`] as [string, ReactNode]]),
    ["Sends to", record.heldAll !== undefined ? "nobody: Hold all still holds the braid" : `the coordinator${told > 0 ? ` and ${told} thread${told === 1 ? "" : "s"}` : ""}${hold.holding.pm || braid.programme !== null ? ", and the PM" : ""}: a go text`],
    ["Then", record.heldAll !== undefined ? "this hold is cleared; Hold all still holds the braid, and no go text is sent" : `the hold record is cleared and the card returns to its lane${hold.holding.limit === null ? "" : `; the pause for ${hold.holding.limit} stays until its own resume`}`],
  ];
  return (
    <GoButton
      project={braid.project}
      tip={record.programme === undefined ? "Go: release the hold" : "Go: release this braid only"}
      title={`Release ${braid.id}?`}
      sub={`Held by ${hold.who} since ${hold.since}`}
      rows={rows}
      body={{ braid: braid.id }}
      {...(record.programme === undefined ? {} : { alt: { label: `Go for ${record.programme}`, body: { programme: record.programme } } })}
    />
  );
}

/** A paused programme's Resume now: one message asks the PM to resume its braids in its order. */
function ProgrammeResumeButton({ slug, resume }: { slug: string; resume: ProgrammeResume }) {
  const tip = resume.pending ? "Retry the resume now" : resume.askedAt !== null ? "Ask the PM again to resume" : "Ask the PM to resume";
  return (
    <ResumeButton
      tip={tip}
      retry={resume.pending}
      title={`Ask the PM to resume ${slug}?`}
      sub={`${resume.braids.length} braid${resume.braids.length === 1 ? "" : "s"} paused for a limit`}
      rows={[
        ["Paused braids", resume.braids.join(", ")],
        ["Sends to", "the PM, one message"],
      ]}
      foot="The PM resumes each with braid resume <number> --limit, in its order. A send T3 can't take is tried again at each refresh; a thread T3 says it can't find is given up after three tries, until the board restarts."
      confirm="Ask the PM"
      body={{ programme: slug }}
    />
  );
}

/** Open thread where the item has a thread, Coordinator on a braid with a coordinator thread; Start on a To Do braid; Merge where a handed-over PR waits for one. */
function Actions({ id, lane, thread, threadRole = null, coordinator = null, merge, start = null, startLabel }: { id: string; lane: Lane; thread: string | null; threadRole?: ThreadRole | null; coordinator?: string | null; merge: MergeInfo | null; start?: StartInfo | null; startLabel?: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 max-md:gap-2">
      <OpenThread id={id} link={thread} role={threadRole} />
      <OpenThread id={id} link={coordinator} coordinator />
      {start !== null && <StartButton id={id} start={start} {...(startLabel === undefined ? {} : { label: startLabel })} />}
      {lane !== "Done" && merge !== null && <MergeButton id={id} merge={merge} />}
    </span>
  );
}

/** Says which branch a card's state came from, when not from the checked-out files. */
function FromBranch({ branch }: { branch: string }) {
  return (
    <span className="block break-all font-mono text-[11px] text-slate-400" title="State read from this branch">
      from {branch}
    </span>
  );
}

/** A link to the item's PR; clicking it must not open the card. */
function PrLink({ pr }: { pr: PullRequest | null }) {
  if (pr === null) {
    return null;
  }
  return (
    <a
      href={pr.url}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="text-xs text-blue-700 hover:underline"
      title={`Pull request #${pr.number}, ${pr.state}`}
    >
      PR #{pr.number}
    </a>
  );
}

/** "12-08" for an until time, in local time. */
const untilDay = (iso: string): string => {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** A Working braid's waits badge (0145, 0162/D): ⏳ waits on · reason · since · until (· passed), and the coordinator's words under it. */
export function QueuedLine({ queue }: { queue: WaitsView }) {
  return (
    <div role="note" className="mt-1.5 text-xs leading-snug text-slate-700">
      <div className="flex flex-wrap items-center gap-1">
        <span aria-hidden>⏳</span>
        {queue.reason === "hold" ? <b className="font-semibold text-slate-600">stopping for the hold</b> : <><b className="font-semibold text-slate-600">waits on</b> {queue.label}</>} · since {queue.age}
        {queue.until !== null && queue.reason === "pm-go" && <> · until {untilDay(queue.until)}</>}
        {queue.passed && <> · <b className="font-semibold text-amber-700" title="The until time has passed: the PM was reminded once">passed</b></>}
      </div>
      {queue.words !== null && queue.reason !== "hold" && <div className="italic text-slate-500">“{queue.words}”</div>}
    </div>
  );
}

/** A Working braid going back to the line after its step (0171). */
function BackLine({ place }: { place: number | null }) {
  return (
    <div role="note" className="mt-1.5 rounded-md border-l-[3px] border-blue-600 bg-blue-50 px-1.5 py-1 text-xs leading-snug text-blue-900">
      <b>↩ Going back to the queue</b> after this step{place !== null && <> · position {place}</>}
    </div>
  );
}

/** A started braid's line in the Queued lane: its progress, and that the PM's continue resumes it; an old record says it is not in the line. */
function StartedLine({ braid }: { braid: TaggedCard }) {
  if (braid.status === "Planned" && braid.done === 0) {
    // A braid queued after its programme was held says so (0180): it was added since.
    const since = braid.queue?.since ?? null;
    const w = braid.heldWith;
    return w !== undefined && w.since !== null && since !== null && Date.parse(since) > Date.parse(w.since) ? <div className="mt-1 text-xs text-slate-600">New · added {clock(since, new Date())}, after the hold</div> : null;
  }
  const progress = braid.total === 0 ? "Started" : `Started ${braid.done}/${braid.total}`;
  const w = braid.heldWith;
  if (w !== undefined) {
    // Under a hold (0180): when it stopped, and what lets it go on.
    const at = braid.queue?.since ?? w.since;
    return <div className="mt-1 text-xs text-slate-600">{progress} · stopped for {w.by === "all" ? "Hold all" : "the hold"}{at === null ? "" : ` at ${clock(at, new Date())}`}{w.programme === null ? " · goes on after Go all" : ""}</div>;
  }
  return (
    <div className="mt-1 text-xs text-slate-600">
      {progress} · {braid.queue?.outside === true ? <><b>not in the line</b> · waiting since {braid.queue.since === null ? "" : untilDay(braid.queue.since)} (old record)</> : "waits for the PM's “continue”"}
    </div>
  );
}

/** A plan row in the line with no braid card yet (0171): `P73 · not planned yet`, `planning` while its coordinator plans. Reorder and Unqueue only. */
function RowCard({ item, braid, extra }: { item: RowItem; braid: TaggedCard | undefined; extra: ReactNode }) {
  const scope = useContext(ScopeContext);
  const { row } = item;
  const mark = useMark(item.project, row.row);
  const planning = braid !== undefined && (braid.coordinator !== null || braid.lane === "In Progress");
  return (
    <ProjectContext value={item.project}>
      <div className={`mb-2 rounded-lg border bg-slate-50 p-2.5 shadow-sm ${markEdge(mark) ?? "border-dashed border-slate-400"}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <PlaceBadge place={row.place} of={row.of} />
          <span className="text-xs text-slate-500">{row.row}</span>
          <span className="text-[11px] text-slate-500">{row.braid === null ? "not planned yet" : <>{planning ? "planning" : "not planned yet"} · <Id id={row.braid} /></>}</span>
          {scope.tagged && <ProjectTag name={item.project} />}
        </div>
        <div className="my-1 font-semibold">{row.title}</div>
        <div className="mb-1"><ProgrammeTag slug={row.programme} /></div>
        {braid !== undefined && <Marks marks={cardMarks(braid, false)} />}
        <MarkLine mark={mark} />
        {planning && braid?.lane === "In Progress" && <div className="mt-1 text-xs text-blue-600">● coordinator running</div>}
        <div className="mt-2 flex min-h-6 flex-wrap items-center justify-end gap-1.5">
          <MoveButton label="Unqueue" name="unqueue" body={{ project: item.project, id: row.row }} icon={<UnqueueIcon />} hint="Unqueue: take it out of the line" />
          {extra}
        </div>
      </div>
    </ProjectContext>
  );
}

export function Card({ braid, details, extra = null, working = null }: { braid: TaggedCard; details: boolean; extra?: ReactNode; /** In the Working lane (0135/N). */ working?: WorkingInfo | null }) {
  const scope = useContext(ScopeContext);
  const [open, setOpen] = useKept(`strands:${braid.project}/${braid.id}`, false);
  const tier = braid.labels.filter((l) => l.startsWith("tier:"));
  const stale = scope.projects.get(braid.project)?.info.failure != null;
  const mark = useMark(braid.project, braid.id);
  const signs = useSigns(braid);
  // A mark says what an icon of the same need would: with marks, the icons are the flags and the agents' only.
  const icons = cardMarks(braid, details);
  const marked = signs.waits !== null || signs.broke.length > 0;
  // One bar: its strands', or without strands the steps in its brief.
  const steps = braid.steps ?? [];
  const step = steps.find((s) => !s.done);
  const total = braid.total > 0 ? braid.total : steps.length;
  const done = braid.total > 0 ? braid.done : steps.filter((s) => s.done).length;
  return (
    <ProjectContext value={braid.project}>
    <div
      data-opens-details
      className={`mb-2 cursor-pointer rounded-lg border p-2.5 shadow-sm hover:border-blue-600 ${braid.lane === "Queued" ? "bg-slate-50" : "bg-white"} ${markEdge(mark) ?? (stale ? "border-dashed border-slate-300" : braid.lane === "Queued" ? "border-slate-300" : "border-slate-200")}`}
      onClick={() => go(braid.id, "brief", braid.project)}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {braid.lane === "Queued" && braid.queue !== null && <PlaceBadge place={braid.queue.place} of={braid.queue.of} outside={braid.queue.outside === true} />}
        {working !== null && working.position !== null && <PositionBadge position={working.position} />}
        <span className="text-xs text-slate-500"><Id id={braid.id} /></span>
        {braid.status === "Backlog" && <Badge tone="bg-amber-100 text-amber-800">Backlog</Badge>}
        {braid.status === "Dropped" && <Badge tone="bg-slate-200 text-slate-700">Dropped</Badge>}
        {tier.map((l) => (
          <Badge key={l}>{l}</Badge>
        ))}
        {scope.tagged && <ProjectTag name={braid.project} />}
        <PrLink pr={braid.pr} />
        <Marks marks={marked ? { ...icons, reasons: icons.reasons.filter((r) => r.kind === "ask"), review: null } : icons} />
        <span className="flex-1" />
        {(braid.total > 0 || steps.length > 0) && (
          <button
            type="button"
            className="cursor-pointer text-xs text-slate-500"
            aria-expanded={open}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(!open);
            }}
          >
            {open ? "▾" : "▸"} {braid.total > 0 ? "strands" : "steps"}
          </button>
        )}
      </div>
      <div className="my-1 font-semibold">{braid.title}</div>
      {braid.programme !== null && <div className="mb-1"><ProgrammeTag slug={braid.programme} /></div>}
      {braid.branch !== null && <FromBranch branch={braid.branch} />}
      {total > 0 && (
        <div className="flex items-center gap-1.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded bg-slate-200">
            <div className="h-full bg-green-600" style={{ width: `${(done / total) * 100}%` }} />
          </div>
          <span className="text-xs text-slate-500">
            {done}/{total}
            {braid.total > 0 && working?.left != null && <> · <b className="text-slate-800">{working.left}</b></>}
          </span>
        </div>
      )}
      {step !== undefined && braid.lane !== "Done" && !open && <div data-step className="mt-1 break-words text-xs text-slate-600">Step {steps.indexOf(step) + 1}: {step.text}</div>}
      {total === 0 && working?.left != null && <div className="text-xs font-semibold text-slate-800">{working.left}</div>}
      {working?.line != null && <WorkLine line={working.line} />}
      {working?.goesBack === true && <GoesBackMark />}
      {braid.holdFile !== undefined && (
        <div role="note" title={braid.holdFile} className="mt-1.5 rounded-md border-l-[3px] border-red-600 bg-red-50 px-1.5 py-1 text-[12.5px] leading-snug text-red-900">
          <b>⚠ Hold file unreadable</b>: whether this braid is held is unknown; nothing is released or sent
        </div>
      )}
      {braid.lane === "Held" && braid.pause !== null && mark?.kind !== "holding" && <HeldBox pause={braid.pause} note={braid.heldNote} over={braid.heldWith} />}
      {braid.pause?.hold !== undefined && mark?.kind !== "holding" && <HoldingBox holding={braid.pause.hold.holding} />}
      <MarkLine mark={mark}>
        {mark?.kind === "holding" && (braid.pause?.hold?.holding.untold.length ?? 0) > 0 && <div className="mt-0.5">Not told yet: {braid.pause?.hold?.holding.untold.map((t) => <ThreadLink key={t.thread} t={t} />)}</div>}
      </MarkLine>
      {braid.lane === "Queued" && <StartedLine braid={braid} />}
      <SwitchMarks braid={braid} />
      {braid.waitsOn != null && braid.lane !== "Done" && braid.lane !== "Held" && !(braid.waitsOn.reason === "hold" && braid.heldWith !== undefined) && (braid.waitsOn.reason === "line" ? <BackLine place={braid.queue?.place ?? null} /> : <QueuedLine queue={braid.waitsOn} />)}
      {braid.stale === true && (
        <div role="note" title="Working, but no running thread, no open PR and no log entry or commit for 24 hours" className="mt-1.5 text-xs text-slate-500">
          💤 stale
        </div>
      )}
      <CardSignLines braid={braid} signs={signs} open={open} />
      <SnoozedBadge braid={braid} />
      {details && !open && pmHandling(braid.pm) !== null && <PmLine pm={pmHandling(braid.pm) as PmHandling} />}
      {details && !open && braid.waits.map((w) => <WaitLine key={w.code} row={w} />)}
      {braid.expected !== undefined && <ExpectedLine text={braid.expected} />}
      {!open && braid.strands.map((s) => s.expected !== undefined && <ExpectedLine key={s.id} text={s.expected} name={s.id} />)}
      {details && !open && braid.strands.filter((s) => s.waitingOn !== null).map((s) => <ParkedLine key={s.id} strand={s} name />)}
      {open && total > 0 && (
        <div className="mt-2 border-t border-dashed border-slate-200 pt-1">
          {steps.map((s, i) => (
            <div key={i} data-step-row className={`flex gap-1.5 py-0.5 text-[13px] ${s === step ? "font-semibold" : s.done ? "text-slate-500" : ""}`}>
              <span aria-label={s.done ? "done" : "open"} className={`w-4 flex-none ${s.done ? "text-green-700" : "text-slate-400"}`}>{s.done ? "✓" : "○"}</span>
              <span className="min-w-0 flex-1 break-words">{s.text}</span>
            </div>
          ))}
          {braid.strands.map((s) => (
            <div
              key={s.id}
              data-opens-details
              className="flex flex-wrap items-center gap-1.5 py-1 text-[13px] hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                go(s.id, "brief", braid.project);
              }}
            >
              <LaneDot lane={s.lane} />
              <span className="w-14 flex-none text-xs text-slate-500"><Id id={s.id} /></span>
              <span className="flex-1">
                {s.title}
                {s.branch !== null && <FromBranch branch={s.branch} />}
              </span>
              <PrLink pr={s.pr} />
              <Marks marks={strandMarks(s, details)} />
              <span onClick={(e) => e.stopPropagation()}><Actions id={s.id} lane={s.lane} thread={s.thread} threadRole={s.threadRole} merge={null} /></span>
              {details && s.waitingOn !== null && <ParkedLine strand={s} className="ml-[34px] basis-full" />}
              {s.expected !== undefined && <ExpectedLine text={s.expected} className="ml-[34px] basis-full" />}
              <span className="ml-[34px] basis-full empty:hidden"><BrokeMarks project={braid.project} signs={signs.broke.filter((b) => b.who === s.id)} /></span>
            </div>
          ))}
        </div>
      )}
      {(braid.coordinator?.warning ?? null) !== null && braid.coordinator?.alarm === undefined && <Warn>{braid.coordinator?.warning}{braid.coordinator?.told !== undefined && <small className="mt-px block text-[11px]">{braid.coordinator.told}</small>}</Warn>}
      {(braid.valve ?? null) !== null && <LongThread text={braid.valve ?? ""} />}
      {(braid.swamped ?? null) !== null && <Warn>{braid.swamped}</Warn>}
      <div className="mt-2 flex min-h-6 flex-wrap items-center justify-end gap-1.5">
        {asksHow(braid) && <span onClick={(e) => e.stopPropagation()} className="contents"><ContinueButton braid={braid} /></span>}
        <MoveButtons braid={braid} />
        {extra}
        <span onClick={(e) => e.stopPropagation()} className="contents"><BraidHoldGo braid={braid} /></span>
        {resumeOnCard(braid.pause, braid.lane) && <span onClick={(e) => e.stopPropagation()}><BraidResume id={braid.id} pause={braid.pause} /></span>}
        <Actions id={braid.id} lane={braid.lane} thread={braid.total === 0 ? braid.thread : null} threadRole={braid.threadRole} coordinator={braid.coordinator?.link ?? null} merge={null} start={braid.lane === "To Do" && braid.section === "Backlog" ? braid.start : null} startLabel="Plan it" />
      </div>
    </div>
    </ProjectContext>
  );
}

const SWEEP_DUE = 3;

function Chevron({ open }: { open: boolean }) {
  return (
    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`mt-1 flex-none text-slate-500 ${open ? "rotate-90" : ""}`}>
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

/** The header chip: the open counts; it opens the Inbox page. */
function InboxChip({ inbox, on }: { inbox: MergedInbox; on: boolean }) {
  const zero = inbox.leftovers.length === 0 && inbox.ideas.length === 0;
  return (
    <a
      href="#/inbox"
      title="Open the inbox: leftovers and ideas"
      className={`inline-flex items-center gap-1.5 rounded-full border bg-white px-2.5 py-0.5 text-xs no-underline hover:border-blue-600 ${on ? "border-blue-600" : "border-slate-200"} ${zero ? "text-slate-500" : "text-slate-900"}`}
    >
      <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-slate-500">
        <path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" />
      </svg>
      Inbox <b>{inbox.leftovers.length}</b> leftovers <span className="text-slate-300">·</span> <b>{inbox.ideas.length}</b> ideas
    </a>
  );
}

/** A title with `code` spans. */
function Title({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/).map((p, i) => (p.startsWith("`") && p.length > 1 ? <code key={i} className="rounded bg-slate-100 px-1 font-mono text-[12px]">{p.slice(1, -1)}</code> : p))}</>;
}

/** Promote to Braid: opens the confirmation; on confirm the server launches a coordinator thread that plans a braid from the idea. */
function PromoteButton({ entry, expected, base, onLaunched }: { entry: InboxEntry; expected: string | null; base: string; onLaunched: () => void }) {
  const project = useContext(ProjectContext);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launched, setLaunched] = useState<(Launched & { base: string; branch: string }) | null>(null);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      setLaunched(await postAction<Launched & { base: string; branch: string }>("promote", { project, id: entry.id }));
      onLaunched();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const done = launched !== null;
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <Dialog.Trigger asChild>
        <button type="button" aria-label={`Promote to Braid: ${entry.title}`} onClick={(e) => e.stopPropagation()} className={`${PROMOTE} cursor-pointer border-blue-600 bg-blue-600 text-white hover:bg-blue-700`}>
          <PromoteIcon /> Promote to Braid
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
        <Dialog.Content onClick={(e) => e.stopPropagation()} className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[480px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xl">
          <Dialog.Title className="text-base font-semibold">{done ? "Coordinator started" : "Promote this idea to a braid?"}</Dialog.Title>
          <Dialog.Description className="mb-3 text-slate-500">{done ? "It is planning the braid in its own T3 thread." : "A new coordinator plans it; nothing starts until you approve the plan."}</Dialog.Description>
          {done ? (
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px] max-md:grid-cols-1">
              <dt className="text-slate-500">Branch</dt>
              <dd><code className="break-all text-xs">{launched.branch}</code> from <code className="text-xs">{launched.base}</code></dd>
              <dt className="text-slate-500">Next</dt>
              <dd>Open its thread and approve the plan there. The idea stays in the inbox until then.</dd>
            </dl>
          ) : (
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px] max-md:grid-cols-1">
              <dt className="text-slate-500">Idea</dt>
              <dd><b><Title text={entry.title} /></b></dd>
              <dt className="text-slate-500">Launches</dt>
              <dd>a new <b>coordinator thread</b> in T3 that plans a braid from this idea with the braid skill</dd>
              <dt className="text-slate-500">Then</dt>
              <dd>it asks you to approve the plan; after that it takes the idea out of the inbox. The idea stays here until then.</dd>
              <dt className="text-slate-500">Model</dt>
              <dd>T3 project default{expected !== null && <>; BRAID.md names <code className="text-xs">{expected}</code></>}</dd>
              <dt className="text-slate-500">Base branch</dt>
              <dd><code className="break-all text-xs">{base}</code>, branch <code className="break-all text-xs">coordinator/idea-{entry.id}</code></dd>
            </dl>
          )}
          {launched?.warning != null && <Warn>{launched.warning}</Warn>}
          {error !== null && <p role="alert" className="mt-3 rounded-md border-l-[3px] border-red-600 bg-red-50 px-2.5 py-1.5 text-[13px] text-red-900">{error}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="min-h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11 max-md:flex-1">{done ? "Close" : "Cancel"}</Dialog.Close>
            {!done && (
              <button type="button" disabled={busy} onClick={() => void confirm()} className={`${PROMOTE} cursor-pointer border-blue-600 bg-blue-600 text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60`}>
                <PromoteIcon /> {busy ? "Starting…" : "Promote to Braid"}
              </button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const PROMOTE = "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[13px] font-semibold max-md:min-h-11 max-md:flex-1 max-md:px-4 max-md:text-sm";

const PromoteIcon = () => (
  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
  </svg>
);

/** An idea's actions: Promote to Braid, or "Being planned" with Open thread once a coordinator for it runs. */
function IdeaActions({ entry, expected, base }: { entry: InboxEntry; expected: string | null; base: string }) {
  const [started, setStarted] = useState(false);
  if (entry.planning !== null || started) {
    return (
      <span className="flex items-center gap-1.5 max-md:w-full max-md:gap-2">
        <span className="rounded-full bg-violet-50 px-2 text-xs text-violet-700">{entry.planning === null ? "Coordinator started" : "Being planned"}</span>
        {entry.planning !== null && <OpenThread id={entry.id} link={entry.planning.link} idea />}
      </span>
    );
  }
  return <PromoteButton entry={entry} expected={expected} base={base} onLaunched={() => setStarted(true)} />;
}

/** An inbox entry with the project it is from. */
type TaggedEntry = InboxEntry & { readonly project: string };

/** The open entries of the projects shown, each tagged with its project (`note` is the first project's, for its name). */
interface MergedInbox {
  readonly leftovers: readonly TaggedEntry[];
  readonly ideas: readonly TaggedEntry[];
  readonly notes: readonly string[];
}

function mergeInbox(infos: readonly ProjectInfo[]): MergedInbox {
  const tag = (project: string, list: readonly InboxEntry[]): TaggedEntry[] => list.map((e) => ({ ...e, project }));
  return {
    leftovers: infos.flatMap((i) => tag(i.name, i.inbox?.leftovers ?? [])),
    ideas: infos.flatMap((i) => tag(i.name, i.inbox?.ideas ?? [])),
    notes: infos.flatMap((i) => (i.inbox?.note == null ? [] : [i.inbox.note])),
  };
}

function InboxRow({ entry }: { entry: TaggedEntry }) {
  const scope = useContext(ScopeContext);
  const meta = scope.projects.get(entry.project)?.info.inbox;
  const expected = meta?.expected ?? null;
  const base = meta?.base ?? "origin/main";
  const [open, setOpen] = useState(false);
  const preview = entry.kind === "idea" ? entry.text.split("\n").find((l) => l.trim() !== "") ?? "" : "";
  return (
    <ProjectContext value={entry.project}>
    <div className="mb-2 rounded-lg border border-slate-200 bg-white shadow-sm" data-entry={entry.id}>
      <div className="flex items-start max-md:flex-wrap max-md:pb-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 rounded-lg bg-transparent px-2.5 py-2 text-left hover:bg-slate-50 max-md:basis-full">
          <Chevron open={open} />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold"><Title text={entry.title} /></span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              {scope.tagged && <ProjectTag name={entry.project} />}
              {entry.kind === "leftover" && entry.from !== null && <span className="rounded-full bg-indigo-50 px-1.5 font-mono text-[11px] text-indigo-800"><Id id={entry.from} /></span>}
              {entry.passed > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-[11px] text-amber-800" title="A sweep proposed it and you passed it over; at 2 it is dropped">passed over ×{entry.passed}</span>}
              {entry.age !== null && <span className="whitespace-nowrap">{entry.age} ago</span>}
            </span>
            {!open && preview !== "" && <span className="mt-0.5 line-clamp-2 block text-[13px] text-slate-600">{preview}</span>}
          </span>
        </button>
        {entry.kind === "idea" && (
          <span className="flex flex-none px-2.5 py-2 max-md:w-full max-md:py-0 max-md:pl-9">
            <IdeaActions entry={entry} expected={expected} base={base} />
          </span>
        )}
      </div>
      {open && (
        <div className="border-t border-dashed border-slate-200 py-2 pr-3 pl-8">
          <Md text={entry.text} empty="" />
          {entry.ref.length > 0 && <div className="mt-1 text-xs text-slate-500">Links: {entry.ref.join(" · ")}</div>}
          <div className="mt-1 text-xs text-slate-500">{entry.id}</div>
        </div>
      )}
    </div>
    </ProjectContext>
  );
}

function InboxColumn({ title, entries, note, empty }: { title: string; entries: readonly TaggedEntry[]; note?: string; empty: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl bg-slate-200/70 p-3">
      <h2 className="mb-2.5 flex items-baseline gap-2 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
        <span className="text-base text-slate-900">{entries.length}</span>
        {title}
        {note !== undefined && <small className="font-normal tracking-normal normal-case">{note}</small>}
      </h2>
      {entries.length === 0 ? <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-[13px] text-slate-500">{empty}</div> : entries.map((e) => <InboxRow key={`${e.project}/${e.id}`} entry={e} />)}
    </section>
  );
}

/** The inbox: the open leftovers and ideas. An idea can be promoted to a braid; nothing else is written here. */
function InboxPage({ inbox }: { inbox: MergedInbox }) {
  return (
    <main className="max-w-[1200px] px-7 py-5">
      <a href="#/" className="text-[13px] text-blue-600 no-underline">← Board</a>
      <h1 className="text-xl font-bold">Inbox</h1>
      <p className="mb-2 max-w-[80ch] text-slate-500">Small findings agents left behind, and ideas you wrote down. Nothing here needs an answer now: leftovers are swept in one batch; an idea waits until you promote it to a braid, which launches a coordinator that plans it.</p>
      <p className="mb-3 text-xs text-slate-500">
        Read from the local copy of <code>braid-inbox</code>; Refresh fetches the remote first.{inbox.notes.map((n) => <b key={n} className="ml-1 text-amber-700">{n}.</b>)}
      </p>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <InboxColumn
          title="Leftovers"
          entries={inbox.leftovers}
          {...(inbox.leftovers.length >= SWEEP_DUE ? { note: "· sweep due" } : {})}
          empty={<><b className="block text-slate-900">No open leftovers.</b>Agents add them with <code>braid note "…" --from &lt;item&gt;</code>. A sweep is proposed at {SWEEP_DUE}.</>}
        />
        <InboxColumn title="Ideas" entries={inbox.ideas} empty={<><b className="block text-slate-900">No ideas yet.</b>Write one down with <code>$braid-idea &lt;a sentence&gt;</code>.</>} />
      </div>
    </main>
  );
}

const SHORT_LABEL: Record<Lane, string> = { "In Progress": "Working", Queued: "Queued", Held: "Held", "To Do": "Not started", Done: "Done" };

/** Touches starting within this many px of the left or right screen edge are the browser's back and forward gestures, not swipes. */
const EDGE = 30;

/** The day a Done braid became Done, as "Nov 17"; empty when the date isn't known. */
const dayOf = (iso: string | null): string => (iso === null ? "" : new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" }));

/** What a click on a braid that is Done says: held as if open, or released with nothing to start (0204/C). */
export function DoneMark({ braid }: { braid: TaggedCard }) {
  const mark = useMark(braid.project, braid.id);
  return mark === undefined ? null : <div className="px-1 pb-1.5"><MarkLine mark={mark} /></div>;
}

/**
 * The Done lane's body: opened, the 10 newest braids as rows, newest first by the day they became Done, and Show more for
 * the next 10. On a phone, where lanes don't collapse, its own button opens and closes it.
 */
function DoneLane({ cards, open, setOpen }: { cards: readonly TaggedCard[]; open: boolean; setOpen: (open: boolean) => void }) {
  const tagged = useContext(ScopeContext).tagged;
  const [shown, setShown] = useKept("done-shown", DONE_PAGE);
  const [filter, setFilter] = useRemembered("braid-done-filter", "all");
  const which = filter === "merged" || filter === "dropped" ? filter : "all";
  const droppedCount = cards.filter((c) => c.dropped !== null).length;
  const rows = doneNewestFirst(cards).filter((c) => which === "all" || (which === "dropped") === (c.dropped !== null));
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-6 w-full cursor-pointer items-center gap-1 rounded-md px-1 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase max-md:min-h-11 md:hidden">
        <span aria-hidden>{open ? "▾" : "▸"}</span> {open ? "Hide" : "Show"} done{!open && cards.some(stillAsks) ? ` · ${cards.filter(stillAsks).length} asking you` : ""}
      </button>
      {open && (
        <div>
          <div role="group" aria-label="Show in Done" className="mb-1.5 inline-flex max-w-full flex-wrap overflow-hidden rounded-md border border-slate-300 bg-white text-[11.5px]">
            {([["all", `All ${cards.length}`], ["merged", `Merged ${cards.length - droppedCount}`], ["dropped", `Dropped ${droppedCount}`]] as const).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={which === key} onClick={() => { setFilter(key); setShown(DONE_PAGE); }} className={`cursor-pointer px-2 py-0.5 max-md:min-h-11 max-md:px-3 ${which === key ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"}`}>{label}</button>
            ))}
          </div>
          {rows.length === 0 && <div className="rounded-lg border border-dashed border-slate-300 p-3 text-[13px] text-slate-500">Nothing {which === "dropped" ? "dropped" : "merged"}.</div>}
          {rows.slice(0, shown).map((b) => (
            <div key={`${b.project}/${b.id}`} className="border-b border-slate-300/60">
            <button type="button" data-opens-details onClick={() => go(b.id, "brief", b.project)} className="flex w-full cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 px-1 py-1.5 text-left text-[13px] hover:underline max-md:min-h-11">
              <LaneDot lane="Done" />
              <span className="w-10 flex-none text-xs text-slate-500"><Id id={b.id} /></span>
              {tagged && <ProjectTag name={b.project} />}
              {b.programme !== null && <span title={`Run by the programme ${b.programme}`} aria-label={`programme ${b.programme}`} className="flex-none text-xs">🧭</span>}
              <span className="min-w-24 flex-1">{b.title}</span>
              <span className="ml-auto flex-none text-[11px] whitespace-nowrap text-slate-500">{b.dropped === null ? dayOf(b.doneAt) : `dropped ${dayOf(b.dropped.at)}`}</span>
            </button>
            {b.dropped !== null && (
              <ProjectContext value={b.project}>
                <div className="mx-1 mb-1.5 rounded-md border-l-[3px] border-red-500 bg-red-50 px-2 py-1 text-[12.5px] text-red-950">
                  <b>Dropped</b> · why: “{b.dropped.why}”
                  <div className="mt-1 flex justify-end"><MoveButtons braid={b} /></div>
                </div>
              </ProjectContext>
            )}
            <DoneMark braid={b} />
            {/* An open request stays with its Done braid, whatever the Details setting: it isn't lost. */}
            <ProjectContext value={b.project}>
              <div className="px-1 pb-1.5 empty:hidden">
                <DoneSigns braid={b} />
              </div>
            </ProjectContext>
            {pmHandling(b.pm) !== null && <div className="px-1 pb-1.5"><PmLine pm={pmHandling(b.pm) as PmHandling} /></div>}
            </div>
          ))}
          {rows.length > shown && (
            <button type="button" onClick={() => setShown(shown + DONE_PAGE)} className="mt-2 w-full cursor-pointer rounded-md border border-slate-200 bg-white py-1.5 text-xs hover:border-blue-600 max-md:min-h-11 max-md:text-sm">
              Show more ({rows.length - shown})
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The lanes open until the user chooses otherwise: every lane but Done (a long list of finished work). */
const OPEN_LANES: readonly Lane[] = ["In Progress", "Queued", "Held", "To Do"];

/** Which lanes are open (from `md` up), remembered per lane in this browser. Read once by the page: the lanes and the side panels' widths both need it. */
export function useOpenLanes(): readonly [(lane: Lane) => boolean, (lane: Lane, open: boolean) => void] {
  const [stored, store] = useRemembered("braid-lanes", "{}");
  const chosen = useMemo((): Partial<Record<Lane, boolean>> => {
    try {
      const parsed: unknown = JSON.parse(stored);
      return typeof parsed === "object" && parsed !== null ? (parsed as Partial<Record<Lane, boolean>>) : {};
    } catch {
      return {};
    }
  }, [stored]);
  return [(lane) => chosen[lane] ?? OPEN_LANES.includes(lane), (lane, open) => store(JSON.stringify({ ...chosen, [lane]: open }))];
}

/** A collapsed lane: a narrow strip with its dot, count and name; a click opens it. */
function LaneStrip({ lane, cards, onOpen }: { lane: Lane; cards: readonly TaggedCard[]; onOpen: () => void }) {
  const asking = lane === "Done" ? cards.filter(stillAsks).length : 0;
  return (
    <button type="button" aria-expanded={false} title={`Open ${LANE_LABEL[lane]}`} onClick={onOpen} className="flex min-h-48 w-full cursor-pointer flex-col items-center gap-2 rounded-xl bg-slate-200/70 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 hover:bg-slate-300/70 max-md:hidden">
      <LaneDot lane={lane} />
      <span>{cards.length}</span>
      {asking > 0 && <span title="Done braids with an open question" className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">? {asking}</span>}
      <span className="[writing-mode:vertical-rl]">{LANE_LABEL[lane]}</span>
    </button>
  );
}

/** The Held lane: the deliberate holds, then the braids paused for a limit; with headings, one group per project and programme (0180/B). */
export function HeldLane({ cards, details }: { cards: readonly TaggedCard[]; details: boolean }) {
  const scope = useContext(GroupContext);
  const [isFolded, toggle] = useFolded("Held");
  const limitFirst = (list: readonly TaggedCard[]) => [...list.filter((b) => !(b.pause !== null && b.pause.hold === undefined)), ...list.filter((b) => b.pause !== null && b.pause.hold === undefined)];
  const card = (b: TaggedCard) => <HeldDrag key={`${b.project}/${b.id}`} card={b}><Card braid={b} details={details} /></HeldDrag>;
  if (scope.heads !== "none") {
    return (
      <>
        {groupsOf(limitFirst(cards), (c) => c.programme).map((g) => (
          <section key={g.key} aria-label={`${scope.heads === "project" ? `${g.project} · ` : ""}${g.programme ?? "no programme"}`} className="mb-2">
            <GroupHeading project={g.project} programme={g.programme} count={g.items.length} folded={isFolded(g.key)} onToggle={() => toggle(g.key)} />
            {!isFolded(g.key) && g.items.map(card)}
          </section>
        ))}
      </>
    );
  }
  const limit = cards.filter((b) => b.pause !== null && b.pause.hold === undefined);
  const groups = [
    ["On hold", cards.filter((b) => !limit.includes(b))],
    ["Paused for a limit", limit],
  ] as const;
  return (
    <>
      {groups.map(([name, list]) =>
        list.length === 0 ? null : (
          <div key={name}>
            <h4 className="mx-1 mb-1.5 mt-1 text-[11px] font-semibold text-slate-500">{name} · {list.length}</h4>
            {list.map(card)}
          </div>
        ),
      )}
    </>
  );
}

/**
 * The lanes. From `md` up they stand side by side, each collapsing to a strip from its header; on a phone a tab bar with
 * counts shows one lane at a time (Working first), and swiping left or right moves to the next or previous lane.
 */
function Board({ data, details, lanes, notes = [], pace = null, onSort = () => {} }: { /** Why nothing new starts, over the Queued lane. */ notes?: readonly string[]; /** The pace, whose rule sorts Working and whose marks it shows. */ pace?: PaceBoard | null; /** Opens the rule's setting. */ onSort?: () => void; data: { readonly lanes: readonly Lane[]; readonly braids: readonly TaggedCard[]; readonly queueRows?: readonly TaggedQueueRow[] }; details: boolean; lanes: ReturnType<typeof useOpenLanes> }) {
  const [kept, setActive] = useKept<Lane>("lane", data.lanes[0] ?? "In Progress");
  // A lane kept from before an update may be gone (0205/D: Needs You).
  const active = data.lanes.includes(kept) ? kept : (data.lanes[0] ?? kept);
  const [isOpen, setOpen] = lanes;
  // Each open lane keeps its minimum (0183/B): narrower than that, the lanes scroll sideways.
  const columns = data.lanes.map((lane) => (isOpen(lane) ? `minmax(${LANE_MIN}px,1fr)` : `${LANE_STRIP}px`)).join(" ");
  // A braid still being planned whose row holds a place shows once, as the row's card in Queued (0171).
  const rows = (data.queueRows ?? []).map(rowItem);
  const planning = new Set(rows.flatMap((r) => (r.row.braid === null ? [] : [`${r.project}/${r.row.braid}`])));
  // One that needs the user or is held keeps its own card too.
  const braids = data.braids.filter((b) => needsSomeone(b) || b.lane === "Held" || !planning.has(`${b.project}/${b.id}`));
  const lineCards = (cards: readonly TaggedCard[]) => [...cards, ...rows].sort((a, b) => (a.queue?.place ?? Number.MAX_SAFE_INTEGER) - (b.queue?.place ?? Number.MAX_SAFE_INTEGER));
  const count = (lane: Lane) => laneCards(braids, lane).length + (lane === "Queued" ? rows.length : 0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const move = (by: number) => {
    const next = data.lanes[data.lanes.indexOf(active) + by];
    if (next !== undefined) {
      setActive(next);
    }
  };
  return (
    <div>
      <div role="tablist" aria-label="Lanes" className="sticky top-0 z-10 flex border-b border-slate-200 bg-white md:hidden">
        {data.lanes.map((lane) => (
          <button
            key={lane}
            type="button"
            role="tab"
            aria-selected={lane === active}
            onClick={() => setActive(lane)}
            className={`flex min-h-12 flex-1 cursor-pointer flex-col items-center justify-center border-b-[3px] text-[11px] ${lane === active ? "border-amber-500 font-semibold text-slate-900" : "border-transparent text-slate-500"}`}
          >
            <b className="text-base text-slate-900">{count(lane)}</b>
            {SHORT_LABEL[lane]}
          </button>
        ))}
      </div>
      <div
        style={{ "--lanes": columns } as CSSProperties}
        // gap-2.5 and px-3 are LANE_GAP and LANES_PAD (src/board/widths.ts): the lanes' minimum the side panels leave room for.
        className="grid grid-cols-[var(--lanes)] items-start gap-2.5 px-3 py-4 md:overflow-x-auto max-md:grid-cols-1 max-md:gap-3 max-md:p-4 max-md:px-3.5"
        onTouchStart={(e) => {
          const t = e.touches[0];
          // A touch that starts at a screen edge is the browser's back or forward gesture, not a swipe.
          touch.current = t === undefined || t.clientX < EDGE || t.clientX > innerWidth - EDGE ? null : { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0];
          const start = touch.current;
          if (start !== null && t !== undefined && Math.abs(t.clientX - start.x) > 60 && Math.abs(t.clientX - start.x) > 2 * Math.abs(t.clientY - start.y)) {
            move(t.clientX < start.x ? 1 : -1);
          }
          touch.current = null;
        }}
      >
        {data.lanes.map((lane) => {
          const cards = laneCards(braids, lane);
          const open = isOpen(lane);
          // A collapsed lane is a strip from `md` up; a phone's tab always shows its lane (Done has its own button there).
          const body =
            lane === "Done" ? (
              <DoneLane cards={cards} open={open} setOpen={(on) => setOpen(lane, on)} />
            ) : lane === "Held" ? (
              <HeldLane cards={cards} details={details} />
            ) : lane === "Queued" ? (
              <QueuedLane cards={lineCards(cards)} braids={braids} notes={notes} all={[...braids, ...rows]} render={(b, extra) => (isRowItem(b) ? <RowCard item={b} braid={data.braids.find((c) => c.project === b.project && c.id === b.row.braid)} extra={extra} /> : <Card braid={b} details={details} extra={extra} />)} />
            ) : lane === "To Do" ? (
              <NotStartedLane cards={cards} render={(b) => <Card braid={b} details={details} />} />
            ) : lane === "In Progress" ? (
              <WorkingLane cards={cards} pace={pace} onSort={onSort} render={(b, working) => <Card braid={b} details={details} working={working} />} />
            ) : (
              cards.map((b) => <Card key={`${b.project}/${b.id}`} braid={b} details={details} />)
            );
          return (
            <section key={lane} aria-label={LANE_LABEL[lane]} className={`min-w-0 ${open ? "min-h-48 rounded-xl bg-slate-200/70 p-2.5" : "max-md:min-h-48 max-md:rounded-xl max-md:bg-slate-200/70 max-md:p-2.5"} ${lane === active ? "" : "max-md:hidden"}`}>
              {open ? (
                <h3 className="mb-2.5 mt-0.5 max-md:hidden">
                  <button type="button" aria-expanded title={`Collapse ${LANE_LABEL[lane]}`} onClick={() => setOpen(lane, false)} className="flex w-full cursor-pointer justify-between rounded-md px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 hover:bg-slate-300/60">
                    <span className="flex items-center gap-1.5"><LaneDot lane={lane} />{LANE_LABEL[lane]}</span>
                    <span>{count(lane)} <span aria-hidden>«</span></span>
                  </button>
                </h3>
              ) : (
                <LaneStrip lane={lane} cards={cards} onOpen={() => setOpen(lane, true)} />
              )}
              {open ? body : <div className="md:hidden">{body}</div>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** The details' banner with several open requests of the coordinator: each of them, then one closing sentence (0084/C). */
function SeveralAsks({ asks }: { asks: readonly Need[] }) {
  const newest = asks[0];
  if (asks.length < 2 || newest === undefined) {
    return null;
  }
  return (
    <div className={`my-3.5 max-w-[75ch] rounded-lg border-l-[3px] px-3.5 py-2.5 ${toneOf(asks.find((n) => n.kind !== "review") ?? newest)}`}>
      <b className="block text-xs uppercase tracking-wide">Waits for you · {asks.length} open · newest {ageText(newest).replace(/^asked | ago$/g, "")}</b>
      {asks.map((n) => (
        <div key={n.code} className="border-b border-black/10 py-1.5">
          {n.code !== undefined && <CodeChip code={n.handle ?? n.code} />}{" "}<BlockLine blocks={n.blocks} act={n.act} /> <span className="text-[11px] text-slate-500">· {ageText(n)}</span>
          <br />
          {n.text}
          <br />
          <AskingLink link={n.asking ?? null} t3={n.t3} />
        </div>
      ))}
      <div className="mt-1.5 text-[11px] text-slate-500">Answer in the Questions panel or the coordinator thread. Say a question's name in any thread to refer to it.</div>
    </div>
  );
}

function Detail({ item, tab }: { item: ItemDetail; tab: string }) {
  // One banner each for an alarm (a stall, a limit) and a lone request of the coordinator's; several of those share one box below.
  const mine = item.asks.filter((n) => n.by !== "pm");
  const banners = [...(item.need !== null && item.need.code === undefined ? [item.need] : []), ...(mine.length === 1 ? mine : [])];
  const also = item.need?.also;
  const project = useContext(ProjectContext);
  const rows: [string, string][] = [
    ["Stored status", item.status],
    ["Branch", item.branch ?? "working tree"],
    ["Delivery", item.delivery ?? "-"],
    ["Depends on", item.dependencies.length === 0 ? "-" : item.dependencies.join(", ")],
    ["Order", item.order === null ? "-" : String(item.order)],
    ["Folder", item.folder],
  ];
  const pr = item.pr;
  const strand = item.braid.strands.find((s) => s.id === item.id);
  const marks = strand === undefined ? cardMarks(item.braid) : strandMarks(strand);
  const trigger = "cursor-pointer border-b-2 border-transparent px-3.5 py-2 text-slate-500 data-[state=active]:border-blue-600 data-[state=active]:font-semibold data-[state=active]:text-slate-900";
  return (
    <div className="min-h-0 flex-1 overflow-auto px-7 py-5 max-md:px-4">
      <div className="text-xs text-slate-500"><Id id={item.id} /></div>
      <Dialog.Title className="mb-1.5 text-xl font-semibold">{item.title}</Dialog.Title>
      <div className="flex flex-wrap items-center gap-1.5">
        <LaneDot lane={item.lane} />
        <Badge>{LANE_LABEL[item.lane]}</Badge>
        <Marks marks={marks} />
        {item.labels.map((l) => (
          <Badge key={l} tone="bg-indigo-100 text-indigo-800">{l}</Badge>
        ))}
        <span className="flex-1" />
        <Actions id={item.id} lane={item.lane} thread={item.id.includes("/") || item.braid.total === 0 ? item.thread : null} threadRole={item.threadRole} coordinator={item.id.includes("/") ? null : item.braid.coordinator?.link ?? null} merge={item.merge} start={item.id.includes("/") ? null : item.braid.start} />
      </div>
      {!item.id.includes("/") && item.braid.coordinator?.warning != null && <Warn>{item.braid.coordinator.warning}{item.braid.coordinator.told !== undefined && <small className="mt-px block text-[11px]">{item.braid.coordinator.told}</small>}</Warn>}
      {banners.map((need) => (
        <div key={need.code ?? need.text} className={`my-3.5 max-w-[75ch] rounded-lg border-l-[3px] px-3.5 py-2.5 ${toneOf(need)}`}>
          <b className="mb-0.5 block text-xs uppercase tracking-wide">{item.lane === "Held" ? "Held" : need.verb === "asked" && !(need.kind === "review" && need.alarm?.user === true) ? "Waits for you" : "Something broke"}{ageText(need) === "" ? "" : ` · ${ageText(need)}`}</b>
          {need.held !== undefined && <HeldChip as={need.held.as} />}
          {need.code !== undefined && <><CodeChip code={need.handle ?? need.code} />{" "}<BlockLine blocks={need.blocks} act={need.act} /><br /></>}
          {need.text}
          {need.told !== undefined && <small className="mt-0.5 block text-[11px]">{need.told}</small>}
          {need === banners[0] && also !== undefined && <div className={`mt-2 rounded-md border-l-[3px] px-1.5 py-1 ${toneOf(also)}`}>{also.text}</div>}
          {need.code !== undefined && <div className="mt-2 flex flex-wrap items-center gap-1.5"><AskingLink link={need.asking ?? null} t3={need.t3} /><span className="text-[11px] text-slate-500">Say <b>{need.handle ?? need.code}</b> in any thread to refer to it.</span></div>}
          <div className="mt-1.5 text-[11px] text-slate-500">{need.t3 === true ? "Approve or answer it in T3; its mark goes when T3 no longer shows it." : item.lane === "Held" ? (need.code === undefined && need.kind !== "review" ? "The braid deals with it after Go or its resume." : "Answer or merge now; the braid acts on it after Go or its resume.") : need.by === "pm" ? "Answer in the PM thread; its mark goes when the PM closes the request." : need.kind === "review" ? "Merge the PR, or ask the coordinator for changes." : need.kind !== "limit" && item.lane === "Done" ? "This item is Done, but the request is still open: answer it in the coordinator thread." : need.kind === "limit" ? (need.text.startsWith("Pause failed") ? "Check which agents still run on the provider, then resume the braid." : "Wait for the reset, or move the role to another model in BRAID.md and resume the braid.") : "Answer in the coordinator thread; its mark goes when the coordinator acts."}</div>
        </div>
      ))}
      <SeveralAsks asks={item.asks.filter((n) => n.by !== "pm")} />
      {item.asks.filter((n) => n.by === "pm").map((pm) => (
        <div key={pm.code} className={`my-3.5 max-w-[75ch] rounded-lg border-l-[3px] px-3.5 py-2.5 ${toneOf(pm)}`}>
          <b className="mb-0.5 block text-xs uppercase tracking-wide">Waits for you · from the PM{ageText(pm) === "" ? "" : ` · ${ageText(pm)}`}</b>
          {pm.code !== undefined && <><CodeChip code={pm.handle ?? pm.code} />{" "}<BlockLine blocks={pm.blocks} act={pm.act} /><br /></>}
          {pm.text}
          {pm.code !== undefined && <div className="mt-2"><AskingLink link={pm.asking ?? null} /></div>}
          <div className="mt-1.5 text-[11px] text-slate-500">Answer in the PM thread; its mark goes when the PM closes the request.</div>
        </div>
      ))}
      {item.pm !== null && item.pm.fyi !== true && (
        <div role="note" className="my-3.5 max-w-[75ch] rounded-lg border-l-[3px] border-teal-700 bg-teal-50 px-3.5 py-2.5 text-teal-900">
          <b className="mb-0.5 block text-xs uppercase tracking-wide">{item.pm.forwarded === true ? "Asked of you through the PM" : "For the PM"} · {item.pm.age} ago</b>
          {item.pm.text}
          {item.pm.more !== undefined && <b className="ml-1 whitespace-nowrap font-semibold">+{item.pm.more} more{item.pm.forwarded === true ? " with the PM" : ""}</b>}
          {item.pm.eta !== undefined && <div className="mt-1 text-[13px] font-semibold">{expectsBy(item.pm.eta).replace(/^t/, "T")}.</div>}
          <ContextBox text={item.pm.context} note={item.pm.note} />
          <div className="mt-1.5 text-[11px] text-slate-500">{item.pm.forwarded === true ? "The PM forwarded it: it comes to you from the PM's thread. Your own answer still wins." : "It comes to you if the PM doesn't answer in time or forwards it. Your own answer still wins."}</div>
        </div>
      )}
      {item.pause !== null && <PauseBox pause={item.pause} />}
      <dl className="my-3 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-slate-500">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        {pr !== null && (
          <div className="contents">
            <dt className="text-slate-500">Pull request</dt>
            <dd>
              <PrLink pr={pr} /> <span className="text-slate-500">{pr.state}, checks {pr.checks}</span>
            </dd>
          </div>
        )}
      </dl>
      <Tabs.Root value={tab} onValueChange={(t) => go(item.id, t, project)}>
        <Tabs.List className="mb-3.5 flex gap-0.5 border-b border-slate-200">
          <Tabs.Trigger value="brief" className={trigger}>Brief</Tabs.Trigger>
          <Tabs.Trigger value="report" className={trigger}>Report</Tabs.Trigger>
          <Tabs.Trigger value="logs" className={trigger}>Logs ({item.logs.length})</Tabs.Trigger>
          <Tabs.Trigger value="requests" className={trigger}>Requests ({requestCount(item.requests)})</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="brief"><Md text={item.brief} empty="This brief has no text." /></Tabs.Content>
        <Tabs.Content value="report"><Md text={item.report} empty="No report yet." /></Tabs.Content>
        <Tabs.Content value="logs"><Logs logs={item.logs} /></Tabs.Content>
        <Tabs.Content value="requests"><RequestsTab view={item.requests} /></Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

/** The details panel's pause: since when, the window and the resume, who paused it and how to resume by hand. */
function PauseBox({ pause }: { pause: PauseView }) {
  const box = pauseBox(pause, new Date());
  return (
    <div role="note" className={`my-3.5 max-w-[75ch] rounded-lg border-l-[3px] px-3.5 py-2.5 ${PAUSE_TONE[pause.state].box}`}>
      <b className="mb-0.5 block text-xs uppercase tracking-wide">{box.head}</b>
      {box.text}
      <div className="mt-1.5 text-[11px] text-slate-500">{box.foot}</div>
    </div>
  );
}

const REQUEST_STATE: Record<RequestRow["state"], { label: string; tone: string }> = {
  open: { label: "open", tone: "bg-amber-100 text-amber-800" },
  answered: { label: "answered", tone: "bg-green-100 text-green-800" },
  withdrawn: { label: "withdrawn", tone: "bg-slate-100 text-slate-600" },
  met: { label: "met", tone: "bg-violet-100 text-violet-800" },
};

const WHO: Record<string, string> = { user: "you", pm: "the PM", coordinator: "the coordinator", board: "the board" };

const when = (at: string): string => clock(at, new Date());

/** One request: code, state (who answered), kind, the text, the answer or the reason, and the times. */
function RequestCard({ row }: { row: RequestRow }) {
  const project = useContext(ProjectContext);
  const end = row.closed;
  const state = REQUEST_STATE[row.state];
  // A wait (to a braid, or timed) is nobody's decision.
  const wait = /^\d{4}$/.test(row.to) || row.to === "self";
  const label = row.outcome !== null ? OUTCOME_LABEL[row.outcome] : end !== null && row.state === "answered" && !wait ? `decided by ${WHO[end.by] ?? end.by}` : state.label;
  return (
    <div className="my-2 max-w-[75ch] rounded-lg border border-slate-200 px-3 py-2 text-[13.5px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <CodeChip code={row.handle} />
        <span className={`rounded-full px-2 py-px text-[11px] font-semibold ${state.tone}`}>{label}</span>
        {!wait && <Badge>{kindWord(row.kind)}</Badge>}
        {row.state === "open" && !wait && <span className="text-xs"><BlockLine blocks={row.blocks} act={row.act} /></span>}
        {wait && <Badge>{row.act}</Badge>}
        <span className="flex-1" />
        {end !== null ? <span className="text-xs text-slate-500">{when(end.at)}</span> : <AskingLink link={row.link} />}
      </div>
      <div className={`mt-1 ${row.mark === null ? "" : `rounded-md border-l-[3px] px-1.5 py-1 ${NEED_TONE.wait}`}`}>
        {row.mark === null ? row.text : `${row.mark.words} ${row.text}${row.mark.why}`}
      </div>
      <ContextBox text={row.context} />
      {row.outcome !== null && <div className={`mt-1.5 rounded border-l-[3px] bg-slate-50 px-2 py-1 text-[13px] ${row.outcome === "acknowledged" ? "border-green-600" : "border-slate-400 text-slate-700"}`}>{outcomeText(row.outcome, row.handle)}</div>}
      {row.outcome === null && end?.text != null && (
        <div className={`mt-1.5 rounded border-l-[3px] bg-slate-50 px-2 py-1 text-[13px] ${row.state === "answered" ? "border-green-600" : "border-slate-400 text-slate-700"}`}>
          <b>{row.state === "answered" ? "Answer: " : row.state === "met" ? "Met: " : `Withdrawn by ${WHO[end.by] ?? end.by}: `}</b>
          {row.state === "answered" ? onceLettered(end.text) : end.text}
        </div>
      )}
      {end?.reason != null && (
        <div className="mt-1.5 rounded border-l-[3px] border-slate-400 bg-slate-50 px-2 py-1 text-[13px] text-slate-700">
          <b>{row.state === "answered" && end.by === "pm" ? "PM's reason:" : "Reason:"}</b> {end.reason}
        </div>
      )}
      <Undelivered project={project} handle={row.handle} why={row.undelivered} retry={row.retry} />
      <div className="mt-1 text-[11.5px] text-slate-500">
        {row.item} · asked {when(row.at)}
        {row.state === "open" ? ` (${row.age} ago)` : ""} · {doneWhenText(row.doneWhen)}
        {row.note !== null && ` · forwarded: ${row.note}`}
        {row.state === "open" && row.eta !== null && <b className="font-semibold text-slate-700"> · expected by {when(row.eta)}{Date.parse(row.eta) <= Date.now() ? ", missed" : ""}</b>}
      </div>
      {row.history.length > 1 && <RequestHistory row={row} />}
    </div>
  );
}

/** An open request's opening, estimates and reminders, oldest first: who did what when. */
function RequestHistory({ row }: { row: RequestRow }) {
  // The estimate comes from the addressee: another braid's coordinator, or the PM.
  // The same words as `braid requests <code>`: the coordinator is named by its braid.
  const whoOf = (event: string, by: string): string => (by === "coordinator" ? (event === "eta" && /^\d{4}$/.test(row.to) ? `the ${row.to} coordinator` : `the ${row.item.slice(0, 4)} coordinator`) : (WHO[by] ?? by));
  return (
    <ul className="mt-1.5 list-none p-0 text-[12.5px] text-slate-700">
      {row.history.map((e, i) => (
        <li key={i} className="border-l-2 border-slate-200 py-0.5 pl-2.5">
          <span className="inline-block w-24 text-slate-500">{when(e.at)}</span>
          <b className="font-semibold">{e.event}</b>
          {e.event === "eta" && e.text !== null && ` ${when(e.text)}`} by {whoOf(e.event, e.by)}
          {e.event === "reminded" && e.text !== null && ` (${e.text})`}
          {e.reason !== null && `: ${e.reason}`}
        </li>
      ))}
    </ul>
  );
}

/** The Requests tab: open, waiting on another braid, decided (answered), then the withdrawn and met ones, newest first, ten at first. */
function RequestsTab({ view }: { view: RequestsView }) {
  const [shown, setShown] = useState(CLOSED_PAGE);
  const [decidedShown, setDecidedShown] = useState(CLOSED_PAGE);
  const heading = (text: string) => <h3 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">{text}</h3>;
  if (requestCount(view) === 0) {
    return <p className="text-slate-500">No requests yet.</p>;
  }
  return (
    <div>
      {view.open.length > 0 && <>{heading(`Open · ${view.open.length}`)}{view.open.map((r) => <RequestCard key={r.code} row={r} />)}</>}
      {view.waiting.length > 0 && <>{heading(`Waiting · ${view.waiting.length}`)}{view.waiting.map((r) => <RequestCard key={r.code} row={r} />)}</>}
      {view.decided.length > 0 && (
        <>
          {heading(`Decided · ${view.decided.length} · newest first`)}
          {view.decided.slice(0, decidedShown).map((r) => <RequestCard key={r.code} row={r} />)}
          {view.decided.length > decidedShown && (
            <button type="button" onClick={() => setDecidedShown(decidedShown + CLOSED_PAGE)} className="cursor-pointer rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:border-blue-600">
              Show more ({view.decided.length - decidedShown})
            </button>
          )}
        </>
      )}
      {view.closed.length > 0 && (
        <>
          {heading(`Closed · ${view.closed.length} · newest first`)}
          {view.closed.slice(0, shown).map((r) => <RequestCard key={r.code} row={r} />)}
          {view.closed.length > shown && (
            <button type="button" onClick={() => setShown(shown + CLOSED_PAGE)} className="cursor-pointer rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:border-blue-600">
              Show more ({view.closed.length - shown})
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Logs({ logs }: { logs: ItemDetail["logs"] }) {
  const [picked, setPicked] = useState(0);
  const log = logs[picked];
  if (log === undefined) {
    return <p className="text-slate-500">No logs yet.</p>;
  }
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {logs.map((l, i) => (
          <button
            key={l.name}
            type="button"
            onClick={() => setPicked(i)}
            className={`cursor-pointer rounded-full px-2.5 py-px text-xs ${i === picked ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700"}`}
          >
            {l.name.replace(/^log-|\.md$/g, "")}
          </button>
        ))}
      </div>
      <Md text={log.text} empty="This log is empty." />
    </div>
  );
}

/** The braid's contents, a rail beside the details: the braid, its brief and one row per strand. */
function Contents({ braid, current }: { braid: BraidCard; current: string }) {
  const project = useContext(ProjectContext);
  const row = (id: string, label: ReactNode, title: string, strand: StrandCard | null) => (
    <button
      key={id}
      type="button"
      onClick={() => go(id, "brief", project)}
      className={`mt-0.5 flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-left hover:bg-slate-100 ${strand !== null ? "ml-3.5 w-[calc(100%-0.875rem)]" : "w-full"} ${current === id ? "bg-indigo-100 font-semibold" : ""}`}
    >
      {strand !== null && <LaneDot lane={strand.lane} />}
      <span className="min-w-0 flex-1 truncate" title={title}>{label}</span>
      {strand !== null && <Marks marks={strandMarks(strand)} />}
    </button>
  );
  return (
    <nav aria-label={`${braid.id} ${braid.title}`} className="overflow-y-auto overflow-x-hidden border-r border-slate-200 bg-slate-50 p-3.5 max-md:max-h-[34vh] max-md:border-b max-md:border-r-0 max-md:p-3">
      <h2 className="text-[15px] font-semibold"><Id id={braid.id} /> {braid.title}</h2>
      <div className="mb-2 flex items-center gap-1.5 text-xs text-slate-500">
        <LaneDot lane={braid.lane} />
        {LANE_LABEL[braid.lane]}
        <Marks marks={cardMarks(braid)} />
      </div>
      {row(braid.id, "Braid brief", "Braid brief", null)}
      {braid.strands.map((x) => row(x.id, <span><Id id={x.id} /> · {x.title}</span>, `${x.id} · ${x.title}`, x))}
    </nav>
  );
}

/**
 * The item's details: a panel over the right of the board (the whole screen below md). The board
 * stays mounted underneath; Esc, the close button, a click on the board and Back close it.
 */
function DetailsPanel({ id, tab, project, unknown = null, tick }: { id: string; tab: string; project: string; unknown?: string | null; tick: Tick }) {
  const scope = useContext(ScopeContext);
  const fetched = useItem(id, unknown === null ? project : null, tick);
  const served = [...scope.projects.keys()];
  const loaded: Loaded<ItemDetail> = unknown === null ? fetched : { state: "error", message: `No such project: ${unknown}. This board serves ${served.join(", ")}.` };
  const failure = scope.projects.get(project)?.info;
  return (
    <ProjectContext value={project}>
    <Dialog.Root open modal={false} onOpenChange={(open) => { if (!open) closeDetails(); }}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            // A click on another card opens it; a click on a layer above (a confirm dialog) is not outside.
            if (e.target instanceof Element && e.target.closest("[data-opens-details], [role=dialog], [role=tooltip]") !== null) {
              e.preventDefault();
            }
          }}
          className="fixed bottom-0 right-0 top-[45px] z-40 flex w-[min(100vw,max(720px,min(70vw,1200px)))] flex-col border-l border-slate-200 bg-white shadow-[-8px_0_24px_rgba(0,0,0,0.12)] max-md:inset-0 max-md:w-auto max-md:border-0"
        >
          <div className="flex flex-none items-center gap-2 border-b border-slate-200 px-7 py-2 max-md:px-4">
            <button type="button" onClick={closeDetails} className="cursor-pointer text-[13px] text-blue-700 md:hidden">← Board</button>
            {scope.several && unknown === null && <ProjectTag name={project} />}
            <span className="flex-1" />
            <Dialog.Close aria-label="Close details" title="Close (Esc)" className="flex size-8 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-base hover:border-blue-600 max-md:size-11">✕</Dialog.Close>
          </div>
          {scope.several && failure?.failure != null && (
            <div role="note" className="flex-none border-b border-red-200 bg-red-50 px-7 py-1.5 text-xs text-red-800 max-md:px-4">
              <b>{project}: the latest read failed</b> ({failure.failure}). This is its board as of {ageOf(failure.ageMs) === "" ? "never" : `${ageOf(failure.ageMs)} ago`}; actions may be refused until a read succeeds.
            </div>
          )}
          <Status loaded={loaded}>
            {(item) => (
              <div className={`grid min-h-0 flex-1 ${item.braid.strands.length > 0 ? "grid-cols-[280px_minmax(0,1fr)] max-md:grid-cols-1 max-md:grid-rows-[auto_minmax(0,1fr)]" : ""}`}>
                {item.braid.strands.length > 0 && <Contents braid={item.braid} current={id} />}
                <Detail key={item.id} item={item} tab={tab} />
              </div>
            )}
          </Status>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    </ProjectContext>
  );
}

/** The Details setting: whether cards show the line saying what is needed. On by default, kept in a cookie. */
function useDetails(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => !/(?:^|; )details=off/.test(document.cookie));
  return [on, (value) => {
    document.cookie = `details=${value ? "on" : "off"}; max-age=31536000; path=/; samesite=lax`;
    setOn(value);
  }];
}

const OPEN_KEY = "braid-projects-open";

/** Whether the desktop Projects block is open: closed until clicked, then remembered in this browser (local storage). */
function useProjectsOpen(): [boolean, (on: boolean) => void] {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  return [open, (on) => {
    try {
      localStorage.setItem(OPEN_KEY, on ? "1" : "0");
    } catch {
      // Private mode: the state still holds for this page.
    }
    setOpen(on);
  }];
}

type Tone = "ok" | "nr" | "fail" | "none";

/** What a project's line says about it: ready, not ready, a failed read (with how old its board is), or not read yet. */
function readiness(info: ProjectInfo): { tone: Tone; text: string; age: string } {
  const age = ageOf(info.ageMs);
  if (info.failure !== null) {
    return { tone: "fail", text: "Read failed", age: info.readAt === null ? "no board yet" : `board is ${age} old` };
  }
  if (info.problems.length > 0) {
    return { tone: "nr", text: `Not ready · ${info.problems.length} problem${info.problems.length === 1 ? "" : "s"}`, age: age === "" ? "" : `read ${age} ago` };
  }
  if (info.readAt === null) {
    return { tone: "none", text: "Not read yet", age: "" };
  }
  return { tone: "ok", text: "Ready", age: `read ${age} ago` };
}

const TONE: Record<Tone, string> = { ok: "text-green-800", nr: "text-amber-800", fail: "font-semibold text-red-800", none: "text-slate-500" };
const TONE_MARK: Record<Tone, string> = { ok: "✓", nr: "▲", fail: "✕", none: "…" };
const LANES_ORDER: readonly Lane[] = ["In Progress", "Queued", "Held", "To Do", "Done"];

function ReadinessText({ info }: { info: ProjectInfo }) {
  const r = readiness(info);
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs md:whitespace-nowrap ${TONE[r.tone]}`}>
      <span aria-hidden>{TONE_MARK[r.tone]}</span>
      {r.text}
      {r.age !== "" && <span className="font-normal text-slate-500">· {r.age}</span>}
    </span>
  );
}

/** The lane counts of a project. */
function LaneCounts({ info }: { info: ProjectInfo }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {LANES_ORDER.map((lane) => (
        <span key={lane} className={`inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 text-[11.5px] ${info.counts[lane] === 0 ? "text-slate-400" : "text-slate-800"}`}>
          <LaneDot lane={lane} />
          <b>{info.counts[lane]}</b> {SHORT_LABEL[lane].toLowerCase()}
        </span>
      ))}
    </span>
  );
}

/** The boxes under a project's line: a failed read and its readiness problems. */
function ProjectNotes({ info }: { info: ProjectInfo }) {
  return (
    <>
      {info.failure !== null && (
        <div role="note" className="mb-1.5 ml-9 rounded-md border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-800 max-md:ml-2">
          <b>The latest read of {info.name} failed:</b> {info.failure}. {info.readAt === null ? "No board has been read yet." : `Showing the board read ${ageOf(info.ageMs)} ago; its cards have a dashed edge.`} The board retries every 30 s.
        </div>
      )}
      {info.problems.length > 0 && (
        <div role="note" aria-label={`${info.name} is not ready for braid`} className="mb-1.5 ml-9 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 max-md:ml-2">
          <b>{info.name} is not ready for braid.</b> The board shows what it can read.
          <ul className="mt-1 list-disc pl-5">
            {info.problems.map((p) => (
              <li key={p.key}>
                {p.reason}: {p.todo}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** One project's line: tick it to show it, "only" to show just it. */
function ProjectLine({ info, index, on, onToggle, onOnly, big = false }: { info: ProjectInfo; index: number; on: boolean; onToggle: () => void; onOnly: () => void; big?: boolean }) {
  const c = colourOf(index);
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-1.5 py-1 ${on ? "" : "opacity-55"} ${big ? "min-h-14" : "min-h-8"}`}>
      <label className="flex min-w-[9rem] cursor-pointer items-center gap-2 font-bold">
        <input type="checkbox" checked={on} onChange={onToggle} className={big ? "size-5" : "size-4"} />
        <span className={`size-2.5 flex-none rounded-full ${c.dot}`} />
        {info.name}
      </label>
      <LaneCounts info={info} />
      <span className="flex-1" />
      <ReadinessText info={info} />
      <button type="button" onClick={onOnly} className={`cursor-pointer text-xs text-blue-700 ${big ? "min-h-11 px-2 text-sm font-semibold" : ""}`} aria-label={`Show only ${info.name}`}>only</button>
    </div>
  );
}

/** The projects with something to say: a failed read or a readiness problem. */
const troubled = (infos: readonly ProjectInfo[]) => infos.filter((i) => i.failure !== null || i.problems.length > 0);

/**
 * The project filter. On a desktop a block that starts as one summary line (always naming a failed read or a project that
 * isn't ready) and opens to one line per project; on a phone a picker above the lanes that opens a sheet.
 */
function ProjectsBar({ infos, selected, onSelect }: { infos: readonly ProjectInfo[]; selected: readonly string[]; onSelect: (next: string[]) => void }) {
  const served = infos.map((i) => i.name);
  const [open, setOpen] = useProjectsOpen();
  const [sheet, setSheet] = useState(false);
  const bad = troubled(infos);
  const toggle = (name: string) => onSelect(toggleProject(selected, name, served));
  return (
    <>
      <section aria-label="Projects" className="border-b border-slate-200 bg-white px-5 py-1.5 max-md:hidden">
        <div className="flex items-center gap-2.5 text-xs text-slate-500">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-7 flex-1 cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 text-left">
            <b className="text-slate-900">Projects</b>
            <span>{selected.length} of {infos.length} shown</span>
            {bad.map((i) => (
              <span key={i.name} data-problem={i.name} className={`inline-flex items-center gap-1.5 ${TONE[readiness(i).tone]} ${selected.includes(i.name) ? "" : "opacity-60"}`}>
                <span className={`size-2 rounded-full ${colourOf(served.indexOf(i.name)).dot}`} />
                {i.name}: {i.failure !== null ? "read failed" : "not ready"}
              </span>
            ))}
            <span className="flex-1" />
            <span className="text-blue-700">{open ? "▾ Hide projects" : "▸ Show projects"}</span>
          </button>
          {open && selected.length < infos.length && (
            <button type="button" onClick={() => onSelect([...served])} className="cursor-pointer text-blue-700">Show all</button>
          )}
        </div>
        {open && (
          <div className="mt-1 border-t border-slate-100 pt-1">
            {infos.map((info, index) => (
              <div key={info.name}>
                <ProjectLine info={info} index={index} on={selected.includes(info.name)} onToggle={() => toggle(info.name)} onOnly={() => onSelect([info.name])} />
                <ProjectNotes info={info} />
              </div>
            ))}
          </div>
        )}
      </section>
      <div className="md:hidden">
        <Dialog.Root open={sheet} onOpenChange={setSheet}>
          <Dialog.Trigger asChild>
            <button type="button" aria-label="Choose projects" className="mx-3.5 mt-2.5 flex min-h-12 w-[calc(100%-1.75rem)] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-[15px] font-bold">
              <span className="flex gap-0.5">
                {selected.map((n) => <span key={n} className={`size-2.5 rounded-full ${colourOf(served.indexOf(n)).dot}`} />)}
              </span>
              {selected.length === infos.length ? "All projects" : selected.join(" + ")}
              <span className="ml-auto text-[13px] font-normal text-slate-500">{selected.length} of {infos.length} ▾</span>
            </button>
          </Dialog.Trigger>
          {bad.filter((i) => selected.includes(i.name)).map((i) => (
            <div key={i.name} role="note" className={`mx-3.5 mt-2 rounded-lg border-l-[3px] px-2.5 py-1.5 text-[12.5px] ${i.failure !== null ? "border-red-600 bg-red-50 text-red-800" : "border-amber-500 bg-amber-50 text-amber-900"}`}>
              <b>{i.name}:</b> {i.failure !== null ? (i.readAt === null ? "read failed, no board yet" : `read failed, its board is ${ageOf(i.ageMs)} old`) : `not ready for braid · ${i.problems.length} problem${i.problems.length === 1 ? "" : "s"}`}
            </div>
          ))}
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/50" />
            <Dialog.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white pb-4 shadow-[0_-8px_30px_rgba(0,0,0,0.25)]">
              <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-300" />
              <div className="flex items-center justify-between px-5 pt-2">
                <Dialog.Title className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Projects</Dialog.Title>
                {selected.length < infos.length && <button type="button" onClick={() => onSelect([...served])} className="min-h-11 cursor-pointer text-[13px] font-semibold text-blue-700">Show all</button>}
              </div>
              <div className="px-3">
                {infos.map((info, index) => (
                  <div key={info.name} className="border-t border-slate-100 first:border-0">
                    <ProjectLine info={info} index={index} big on={selected.includes(info.name)} onToggle={() => toggle(info.name)} onOnly={() => onSelect([info.name])} />
                    <ProjectNotes info={info} />
                  </div>
                ))}
              </div>
              <Dialog.Close className="mx-5 mt-3 block min-h-12 w-[calc(100%-2.5rem)] cursor-pointer rounded-xl bg-blue-700 text-[15px] font-semibold text-white">
                Show {selected.length === infos.length ? "all" : selected.length} project{selected.length === 1 ? "" : "s"}
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </>
  );
}

// ---- Programmes (docs/board.md, "Programmes"): the panel left of the lanes, its rail, the filter, the details, the phone strip.

const PANEL_KEY = "braid-programmes-open";
const QUESTIONS_KEY = "braid-questions-open";
/** The side panel opened last: the one that stays open where only one fits. */
const LAST_KEY = "braid-side-panel";

/** The width the Questions panel was dragged to (0183/B), in this browser. */
const WIDTH_KEY = "braid-questions-width";

/** A value remembered in this browser (local storage), kept for the page when storage is off. */
export function useRemembered(key: string, fallback: string): [string, (value: string) => void] {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  });
  return [value, (next) => {
    try {
      localStorage.setItem(key, next);
    } catch {
      // not remembered: still applied
    }
    setValue(next);
  }];
}

/** The window's width, kept current. */
function useWindowWidth(): number {
  const [width, setWidth] = useState(() => document.documentElement.clientWidth || innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(document.documentElement.clientWidth || innerWidth);
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);
  return width;
}

type SidePanel = "programmes" | "questions";

/**
 * Whether the programmes panel and the Questions panel are open (not a rail): open until collapsed, then remembered. Where both
 * and the lanes' minimum don't fit the window (`narrow`, 0183/B), only one is open, the one opened last; `programmes` false:
 * there is no programmes panel to share with.
 */
function useSidePanels(programmes: boolean, narrow: boolean): { readonly open: Readonly<Record<SidePanel, boolean>>; readonly set: (panel: SidePanel, on: boolean) => void } {
  const [prog, setProg] = useRemembered(PANEL_KEY, "1");
  const [questions, setQuestions] = useRemembered(QUESTIONS_KEY, "1");
  const [last, setLast] = useRemembered(LAST_KEY, "questions");
  const both = narrow && programmes && prog !== "0" && questions !== "0";
  return {
    open: { programmes: prog !== "0" && !(both && last !== "programmes"), questions: questions !== "0" && !(both && last === "programmes") },
    set: (panel, on) => {
      const [mine, other] = panel === "programmes" ? [setProg, setQuestions] : [setQuestions, setProg];
      mine(on ? "1" : "0");
      if (on) {
        setLast(panel);
        if (narrow && programmes) {
          other("0");
        }
      }
    },
  };
}

/** The programme filter of the page: the key `?programme=` narrows the lanes to, and the setter (null shows all). */
const FilterContext = createContext<{ readonly key: string | null; readonly set: (key: string | null) => void }>({ key: null, set: () => {} });

/** Opens a programme's details over the board, as `go` opens an item's. */
export function goProgramme(key: string): void {
  const target = programmeHash(key);
  if (openMode(location.hash) === "push") {
    pushedOpen = true;
    location.hash = target;
  } else {
    location.replace(target);
  }
}

/** Needs you first (newest ask first, across projects), then Working in project order, then slug. */
function programmeOrder(list: readonly TaggedProgramme[], order: ReadonlyMap<string, number>, forYou: (p: TaggedProgramme) => number): { needs: TaggedProgramme[]; working: TaggedProgramme[]; held: TaggedProgramme[]; snoozed: TaggedProgramme[]; finished: TaggedProgramme[] } {
  const live = list.filter((p) => p.section !== null);
  const newest = (p: TaggedProgramme): string => [p.need?.since, ...asked(p).map((f) => f.need.since)].filter((s) => s != null).sort().pop() ?? "";
  // What the panel holds of a programme puts it under Needs you, also where only an alarm's row does (0205/D).
  const needing = (p: TaggedProgramme): boolean => p.section === "needs" || (p.section !== "finished" && forYou(p) > 0);
  const needs = live.filter(needing).sort((a, b) => newest(b).localeCompare(newest(a)));
  const inProject = (a: TaggedProgramme, b: TaggedProgramme): number => (order.get(a.project) ?? 0) - (order.get(b.project) ?? 0) || a.slug.localeCompare(b.slug);
  const rest = live.filter((p) => !needing(p));
  const working = rest.filter((p) => p.section === "working").sort(inProject);
  const held = rest.filter((p) => p.section === "held").sort(inProject);
  const snoozed = rest.filter((p) => p.section === "snoozed").sort(inProject);
  const finished = live.filter((p) => p.section === "finished").sort((a, b) => (b.closed?.at ?? "").localeCompare(a.closed?.at ?? "") || inProject(a, b));
  return { needs, working, held, snoozed, finished };
}

/** The panel's questions and rows, after the clicks on their way: what every "for you" count reads. */
function useForYou(): readonly (TaggedQuestion | TaggedRow)[] {
  return [...useContext(QuestionsContext), ...useContext(RowsContext)];
}

/** A programme's part of the panel's count. */
const programmeForYou = (items: readonly (TaggedQuestion | TaggedRow)[]) => (p: TaggedProgramme): number => shownCount(items, { ...NO_FILTER, programmes: [p.key] });

/** The header's chip: everything the panel counts, whatever it is filtered to, as the programmes' parts; a click shows the panel (0205/D). */
export function ForYouChip() {
  const count = shownCount(useForYou(), NO_FILTER);
  if (count === 0) {
    return null;
  }
  return (
    <button type="button" data-for-you title="Open the Questions panel" onClick={() => dispatchEvent(new Event(SHOW_REQUESTS_EVENT))} className="cursor-pointer rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900 hover:border-amber-500 max-md:min-h-11">
      <span aria-hidden>❓</span> {count} for you
    </button>
  );
}

/** The phone's programmes strip, with the header's count. */
function PhoneProgrammesForYou({ list }: { list: readonly TaggedProgramme[] }) {
  return <PhoneProgrammes list={list} needsYou={shownCount(useForYou(), NO_FILTER)} />;
}

/** The PM thread button: the server opens the thread (`open` with the programme's slug); on a phone or over Tailscale the app link. */
function PmThread({ p, big = false, icon = false }: { p: TaggedProgramme; big?: boolean; icon?: boolean }) {
  const remoteBoard = useContext(RemoteContext);
  const [error, setError] = useState<string | null>(null);
  if (p.link === null) {
    return null;
  }
  const app = t3codeUrl(p.link);
  const look = `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border bg-white px-2 py-0.5 text-[12.5px] hover:border-blue-600 ${error === null ? "border-teal-600 text-teal-800" : "border-red-600 text-red-700"} ${big ? "min-h-11 flex-1 text-[15px] font-semibold" : "max-md:min-h-11"}`;
  const label = icon ? "" : big ? "Open PM thread" : "PM thread";
  return (
    <>
      {app !== null && (
        <a href={app} onClick={(e) => e.stopPropagation()} aria-label="Open the PM thread in the T3 app" title="Open the PM thread in the T3 app" className={`${look} no-underline ${remoteBoard ? "" : "md:hidden"}`}>
          <span aria-hidden>🧭</span> {label}
        </a>
      )}
      {!remoteBoard && (
        <button
          type="button"
          aria-label="Open the PM thread in T3"
          title={error ?? "Open the PM thread in T3"}
          onClick={(e) => {
            e.stopPropagation();
            setError(null);
            postAction("open", { project: p.project, programme: p.slug }).catch((err: unknown) => setError(err instanceof Error ? err.message : "failed"));
          }}
          className={`${look} cursor-pointer ${app === null ? "" : "max-md:hidden"}`}
        >
          <span aria-hidden>🧭</span> {label}
        </button>
      )}
    </>
  );
}

/** ◎ Only these: narrows the lanes to the programme's braids; pressed again (or Show all) it shows every braid. */
function OnlyThese({ p, short = false, icon = false }: { p: TaggedProgramme; short?: boolean; icon?: boolean }) {
  const filter = useContext(FilterContext);
  const on = filter.key === p.key;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Show every braid" : `Only the braids of ${p.slug}`}
      title={on ? "Show every braid again" : "Only these: show only this programme's braids in the lanes"}
      onClick={(e) => {
        e.stopPropagation();
        filter.set(on ? null : p.key);
      }}
      className={`inline-flex cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[12.5px] max-md:min-h-11 max-md:min-w-11 ${on ? "border-teal-700 bg-teal-700 font-semibold text-white" : "border-slate-200 bg-white text-slate-700 hover:border-blue-600"}`}
    >
      <span aria-hidden>◎</span>
      {!icon && <span className="md:hidden">{short ? "Only" : "Only these"}</span>}
    </button>
  );
}

/** The text of a PM request as lines: `A. …`, `B. …` options become a list. */
function optionLines(text: string): { head: string; options: string[] } {
  const parts = text.split(/\s+(?=[A-H]\.\s)/);
  return { head: parts[0] ?? "", options: parts.slice(1) };
}

/** The requests of a programme's braids that are the user's, forwarded or not, newest first. */
const asked = (p: TaggedProgramme) => [...p.forwards, ...p.requests].sort((a, b) => (b.need.since ?? "").localeCompare(a.need.since ?? ""));

/** A programme's needs: each of the PM's requests with its options, or the stall with what the board saw; then its braids' requests. */
function ProgrammeNeed({ p }: { p: TaggedProgramme }) {
  return (
    <>
      {p.asks.map((need) => <OneNeed key={need.code} p={p} need={need} />)}
      {p.long != null && (
        <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1.5 text-[13px] leading-snug text-amber-950">
          <LongWords need={{ kind: "long turn", text: p.long.text, link: p.long.link } as Need} />
          {p.long.told !== undefined && <small className="mt-0.5 block text-[11px] text-slate-500">{p.long.told}</small>}
        </div>
      )}
      {p.need?.kind === "stalled" && <OneNeed p={p} need={p.need} />}
      {p.need?.t3 === true && <div className="mt-1.5 text-[13px] font-semibold leading-snug text-amber-950">{p.need.text}</div>}
      {asked(p).map((f) => (
        <OneNeed key={`${f.id} ${f.need.code}`} p={p} need={f.need} item={f.id} />
      ))}
    </>
  );
}

/** The silent PM, marked as a card's alarm is (0205/D). */
function ProgrammeStall({ p, need }: { p: TaggedProgramme; need: Need }) {
  const rows = useContext(RowsContext);
  const alarm = need.alarm;
  const row = alarm === undefined ? undefined : rows.find((r) => r.project === p.project && r.name === alarm.name);
  const sign: BrokeSign = {
    key: alarm?.name ?? "stalled",
    title: `The PM is silent${need.age === null ? "" : ` for ${need.age}`}`,
    detail: need.text,
    line: alarm === undefined ? "wake it in the PM thread" : alarm.left !== null ? `you left it at ${alarm.left}` : row === undefined ? alarm.line : null,
    row: row?.name ?? null,
    red: alarm === undefined || alarm.left === null,
    who: null,
  };
  return <BrokeMarks project={p.project} signs={[sign]} />;
}

/** A programme card's needs (0166/B): one count chip for its open requests by kind, the stall and the long turn as short marks. The details page lists the requests in full (`ProgrammeNeed`). */
function ProgrammeCardNeed({ p }: { p: TaggedProgramme }) {
  return (
    <>
      {p.long != null && (
        <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1.5 text-[13px] leading-snug text-amber-950">
          <LongWords need={{ kind: "long turn", text: p.long.text, link: p.long.link } as Need} />
          {p.long.told !== undefined && <small className="mt-0.5 block text-[11px] text-slate-500">{p.long.told}</small>}
        </div>
      )}
      {p.need?.kind === "stalled" && <ProgrammeStall p={p} need={p.need} />}
      {p.need?.t3 === true && <div className="mt-1.5 text-[13px] font-semibold leading-snug text-amber-950">{p.need.text}</div>}
      <RequestChip owner={{ programme: p.key }} emptyText="No open requests" />
    </>
  );
}

function OneNeed({ p, need, item }: { p: TaggedProgramme; need: Need; item?: string }) {
  if (need.kind === "stalled") {
    return (
      <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1.5 text-[13px] leading-snug text-amber-950">
        <b>⏳ Stalled:</b> the PM stopped and none of its braids is running
        <small className="mt-0.5 block text-[11px] text-slate-500">{p.seen ?? ""} · for {need.age ?? "?"} · wake it in the PM thread</small>
        {need.told !== undefined && <small className="mt-0.5 block text-[11px] text-slate-500">{need.told}</small>}
      </div>
    );
  }
  const { lead, rest } = leadOf(need);
  const { head, options } = optionLines(rest);
  return (
    <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-2 py-1.5 text-[13px] leading-snug text-amber-950">
      {need.held !== undefined && <HeldChip as={need.held.as} />}
      {need.code !== undefined && <><CodeChip code={need.handle ?? need.code} />{" "}<BlockLine blocks={need.blocks} act={need.act} /><br /></>}
      <b>{lead}</b> {head}
      {need.code !== undefined && <AskingLink link={need.asking ?? null} t3={need.t3} />}
      <ContextBox text={need.context} />
      {options.length > 0 && (
        <ul className="mt-0.5 list-none pl-1">
          {options.map((o) => (
            <li key={o} className="pl-4 -indent-4">{onceLettered(o)}</li>
          ))}
        </ul>
      )}
      <small className="mt-0.5 block text-[11px] text-slate-500">{item === undefined ? "programme" : `from ${item}`} · {ageText(need)} · {need.t3 === true ? "approve or answer it in T3" : "answer in the Questions panel or the PM thread"}</small>
    </div>
  );
}

/** The mark at the top right of a programme card: ? asks, ⏳ stalled, ⏸ held. */
function ProgrammeMark({ p }: { p: TaggedProgramme }) {
  const going = useMark(p.project, `pm/${p.slug}`)?.kind === "holding"; // not held before its agents were told
  // Only what is active marks the card: a request on a held, queued or not started braid doesn't.
  const forwards = p.forwards.filter((f) => f.inactive !== true);
  const requests = p.requests.filter((f) => f.inactive !== true);
  if (p.need !== null || forwards.length > 0 || requests.length > 0) {
    return (
      <span title={p.need?.kind === "stalled" ? "Stalled" : p.need !== null || forwards.length > 0 ? "The PM asks you" : "A question for you"} className="flex size-5 flex-none items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-white">
        {p.need?.kind === "stalled" ? "⏳" : "?"}
      </span>
    );
  }
  return p.hold !== null && !going ? <span title="Held" className="flex size-5 flex-none items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white">⏸</span> : null;
}

/** A programme's one button (0086/E, frame 5; 0200): Start on a held one, else Hold on one that runs and has braids. */
export function ProgrammeHoldGo({ p }: { p: TaggedProgramme }) {
  if (p.section === "finished") {
    return null;
  }
  if (p.held !== null) {
    return <StartProgramme p={p} />;
  }
  return p.section === null || p.braids.length === 0 ? null : (
    <HoldButton
      project={p.project}
      tip="Hold: stop the PM and its open braids"
      title={`Hold programme ${p.slug}?`}
      sub="Sent to the PM and every working thread of its open braids. Planned rows don't start. A busy thread gets it at its next turn."
      body={{ programme: p.slug }}
    />
  );
}

/** The title of a braid or strand of one project; null for one the page doesn't have. */
export function titleOf(braids: readonly TaggedCard[], project: string, id: string): string | null {
  const braid = braids.find((b) => b.project === project && b.id === id.split("/")[0]);
  return (id.includes("/") ? braid?.strands.find((s) => s.id === id)?.title : braid?.title) ?? null;
}

/** The hold and its button near the top of a programme's details: the panel folded to icons has no card. */
export function ProgrammeHoldRow({ p }: { p: TaggedProgramme }) {
  if (p.section === null || p.section === "finished" || (p.hold === null && p.braids.length === 0)) {
    return null;
  }
  const mark = useMark(p.project, `pm/${p.slug}`);
  return (
    <div data-programme-hold className="my-2 flex items-start gap-2">
      <div className="min-w-0 flex-1 text-[13px]">
        {p.held !== null ? <HeldNote p={p} /> : <span className="text-slate-500">{p.hold === null ? "Not held" : `⏸ ${p.status}`}</span>}
        <MarkLine mark={mark} />
      </div>
      <ProgrammeHoldGo p={p} />
    </div>
  );
}

// The card-chip test renders Card with the panel's list.
export { QuestionsContext };

/** The braids in a programme's line, as a pill. */
export function ProgrammeWaits({ p }: { p: { readonly queued: number } }) {
  if (p.queued === 0) {
    return null;
  }
  return (
    <div data-programme-waits className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
      <span className="rounded-full bg-slate-100 px-2 text-slate-700">{p.queued} {p.queued === 1 ? "braid" : "braids"} waiting for the PM</span>
    </div>
  );
}

/** The programme card's `Next` (0169): one clamped line, the whole text on a click or tap. */
export function NextLine({ text }: { text: string }) {
  const [full, setFull] = useState(false);
  return (
    <button type="button" aria-expanded={full} onClick={() => setFull(!full)} className="mt-1 block w-full cursor-pointer text-left text-[13px] leading-snug text-slate-700 max-md:py-2">
      <span className={`break-words ${full ? "block whitespace-pre-line" : "line-clamp-1"}`}>{text}</span>
    </button>
  );
}

/** Whether the card's status line is the plan's `next`, not a stall or a count. */
const showsNext = (p: TaggedProgramme): boolean => p.need?.kind !== "stalled" && p.next !== null && p.status === `Next: ${p.next}`;

/** One programme in the panel. */
export function ProgrammeCard({ p }: { p: TaggedProgramme }) {
  const scope = useContext(ScopeContext);
  const filter = useContext(FilterContext);
  const dim = filter.key !== null && filter.key !== p.key;
  const on = filter.key === p.key;
  const tone = p.section === "needs" ? "border-amber-400 bg-amber-50/40" : "border-slate-200 bg-white";
  const mark = useMark(p.project, `pm/${p.slug}`);
  return (
    <div data-programme={p.key} className={`mb-2 rounded-lg border p-2.5 shadow-sm ${tone} ${on ? "ring-2 ring-teal-600" : ""} ${dim ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-1.5">
        {scope.tagged && <ProjectTag name={p.project} />}
        <button type="button" data-opens-details onClick={() => goProgramme(p.key)} className="flex min-w-0 cursor-pointer items-center gap-1 font-semibold hover:underline">
          <span aria-hidden>🧭</span>
          <span className="truncate">{p.slug}</span>
        </button>
        <span className="flex-1" />
        <ProgrammeMark p={p} />
      </div>
      {p.goal !== null && <div className="mt-0.5 text-xs leading-snug text-slate-500">{p.goal}</div>}
      {p.error !== null && <div className="mt-1.5 rounded-md border-l-[3px] border-red-600 bg-red-50 px-2 py-1 text-xs text-red-900">{p.error}</div>}
      <ProgrammeCardNeed p={p} />
      {p.error === null && (
        <div className="mt-2 flex items-center gap-1.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded bg-slate-200">
            <div className="h-full bg-green-600" style={{ width: `${p.total === 0 ? 0 : (p.done / p.total) * 100}%` }} />
          </div>
          <span className="text-xs whitespace-nowrap text-slate-500">
            {p.done}/{p.total} done{p.running > 0 ? ` · ${p.running} running` : ""}{p.onHold > 0 ? ` · ${p.onHold} held` : ""}
          </span>
        </div>
      )}
      {p.error === null && <ProgrammeWaits p={p} />}
      {p.error === null && <HeldNote p={p} />}
      {p.error === null && p.held === null && p.hold !== null && (
        <div className={`mt-1.5 rounded-md border-l-[3px] px-2 py-1 text-[12.5px] leading-snug ${p.resume?.pending === true ? "border-amber-500 bg-amber-50 text-amber-900" : "border-sky-600 bg-sky-50 text-sky-900"}`}>
          ⏸ {p.status}
          {p.resume !== null && <small className="mt-px block text-[11px] text-slate-500">{p.resume.note}</small>}
        </div>
      )}
      {p.autonomy != null && (
        <div className="mt-1.5">
          <AutonomyChip p={p} />
        </div>
      )}
      {p.error === null && p.snoozed != null && <ProgrammeSnoozed p={p} />}
      {p.error === null && p.hold === null && (showsNext(p) ? <NextLine text={p.status} /> : <div className="mt-1 text-[13px] leading-snug text-slate-700">{p.need?.kind === "stalled" ? "No braid running" : p.status}</div>)}
      {p.error === null && p.section === "finished" && <div className="mt-1 text-[13px] text-slate-700">{p.closed === null ? "✓ Finished: the plan says done" : `✓ Closed by ${p.closed.by === "user" ? "you" : p.closed.by} · ${clock(p.closed.at, new Date())}`}</div>}
      {p.error === null && p.closable && p.section !== "needs" && <ProgrammeClose p={p} />}
      {p.error === null && <SprintersSection p={p} />}
      {p.error === null && p.holding !== null && mark?.kind !== "holding" && <HoldingBox holding={p.holding} />}
      <MarkLine mark={mark} />
      {(p.valve ?? null) !== null && <LongThread text={p.valve ?? ""} />}
      {(p.swamped ?? null) !== null && <Warn>{p.swamped}</Warn>}
      <div className="mt-2 flex flex-wrap gap-1">
        <PmThread p={p} />
        <OnlyThese p={p} />
        <button type="button" data-opens-details aria-label={`Plan of ${p.slug}`} title="Plan: open the programme's details" onClick={() => goProgramme(p.key)} className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[12.5px] text-slate-700 hover:border-blue-600 max-md:min-h-11">
          <span aria-hidden>≡</span> <span className="md:hidden">Plan</span>
        </button>
        {p.error === null && (p.resume !== null || p.held !== null || (p.section !== null && p.section !== "finished" && p.braids.length > 0)) && <span className="flex-1" />}
        {p.error === null && <ProgrammeHoldGo p={p} />}
        {p.error === null && p.resume !== null && <ProgrammeResumeButton slug={p.slug} resume={p.resume} />}
        {p.error === null && p.snoozed == null && p.section !== null && p.section !== "finished" && <ProgrammeSnooze p={p} />}
      </div>
    </div>
  );
}

/** A programme's ⏰ (0183/C, frame 5): snoozes its questions now and any opened later, until the day chosen. */
function ProgrammeSnooze({ p, phone = false }: { p: TaggedProgramme; phone?: boolean }) {
  const refresh = useContext(RefreshContext);
  return <SnoozeButton project={p.project} target={{ programme: p.slug }} label={`programme ${p.slug}`} kind="programme" refresh={refresh} phone={phone} />;
}

/** A snoozed programme's line on its card (frame 7): until when, with "Bring back". */
function ProgrammeSnoozed({ p }: { p: TaggedProgramme }) {
  const refresh = useContext(RefreshContext);
  if (p.snoozed == null) {
    return null;
  }
  return (
    <div data-programme-snoozed className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-md border-l-[3px] border-violet-500 bg-violet-50 px-2 py-1 text-[12.5px] text-violet-900">
      <span><span aria-hidden>⏰</span> snoozed until {untilWords(p.snoozed.until)}</span>
      <span className="flex-1" />
      <BringBack project={p.project} target={{ programme: p.slug }} refresh={refresh} />
      <small className="block w-full text-[11px] text-slate-500">its questions are out of the lists, the counts and the pushes</small>
    </div>
  );
}

const SPRINTER_DOT = { merge: "bg-amber-500", running: "bg-blue-600", waiting: "bg-slate-500", held: "bg-sky-600", done: "bg-green-600" } as const;
const SPRINTER_TONE = { merge: "font-semibold text-amber-800", running: "text-blue-700", waiting: "text-slate-600", held: "text-sky-800", done: "text-slate-500" } as const;
/** `short`: the details show the hold's or wait's words under the title, so the state beside them is one word. */
const sprinterWord = (s: SprinterItem, short = false): string => (s.state === "merge" ? "waits for your merge" : s.state === "running" ? "running" : s.state === "waiting" ? `⏳ ${short ? "waiting" : s.detail}` : s.state === "held" ? `⏸ ${short ? "held" : s.detail}` : `done ${s.detail.replace(/^merged /, "").split(" · ")[0] ?? ""}`);
/** "1 waits for your merge" in the section's head, or nothing. */
const toMerge = (list: readonly SprinterItem[]): string | null => {
  const n = list.filter((s) => s.state === "merge").length;
  return n === 0 ? null : `${n} wait${n === 1 ? "s" : ""} for your merge`;
};

/** The sprinter's thread (the item's coordinator on the board): the server opens it; on a phone or over Tailscale the app link. */
function SprinterThread({ project, s, big = false }: { project: string; s: SprinterItem; big?: boolean }) {
  const remoteBoard = useContext(RemoteContext);
  const [error, setError] = useState<string | null>(null);
  if (s.link === null) {
    return null;
  }
  const app = t3codeUrl(s.link);
  const look = `inline-flex flex-none items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-white text-[12px] hover:border-blue-600 ${error === null ? "border-slate-200 text-slate-700" : "border-red-600 text-red-700"} ${big ? "px-2 py-0.5" : "size-6"} max-md:min-h-11 max-md:min-w-11`;
  const what = `Open the sprinter's thread of ${s.id}`;
  return (
    <>
      {app !== null && (
        <a href={app} onClick={(e) => e.stopPropagation()} aria-label={`${what} in the T3 app`} title={`${what} in the T3 app`} className={`${look} no-underline ${remoteBoard ? "" : "md:hidden"}`}>
          ↗{big && <span className="max-md:hidden"> Sprinter thread</span>}
        </a>
      )}
      {!remoteBoard && (
        <button
          type="button"
          aria-label={`${what} in T3`}
          title={error ?? `${what} in T3`}
          onClick={(e) => {
            e.stopPropagation();
            setError(null);
            postAction("open", { project, id: s.id, thread: "coordinator" }).catch((err: unknown) => setError(err instanceof Error ? err.message : "failed"));
          }}
          className={`${look} cursor-pointer ${app === null ? "" : "max-md:hidden"}`}
        >
          ↗{big && <span> Sprinter thread</span>}
        </button>
      )}
    </>
  );
}

/**
 * The programme's Sprinters section (0134, docs/design/board-mockups/sprinters.html): its PM's fast-lane items with no plan row,
 * collapsed by default to one line (🏃 Sprinters, the count, and how many wait for your merge); opened, one entry per item.
 * The card and the details share the open state, remembered in this browser per programme.
 */
export function SprintersSection({ p, details = false }: { p: TaggedProgramme; details?: boolean }) {
  const [state, setState] = useRemembered(`braid.programmes.sprinters.${p.key}`, "closed");
  const list = p.sprinters;
  if (list.length === 0) {
    return null;
  }
  const open = state === "open";
  const hint = toMerge(list);
  return (
    <div data-sprinters={p.key} className={details ? "" : "mt-2 border-t border-dashed border-slate-200 pt-1.5"}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Sprinters, ${list.length}${hint === null ? "" : `, ${hint}`}`}
        onClick={() => setState(open ? "closed" : "open")}
        className={`flex w-full cursor-pointer items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase max-md:min-h-11 ${details ? "mb-1 mt-4" : ""}`}
      >
        <span aria-hidden>{open ? "▾" : "▸"}</span>
        <span aria-hidden>🏃</span>
        <span>Sprinters</span>
        <span className="text-slate-700">{list.length}</span>
        {hint !== null && <span className="ml-auto font-medium tracking-normal text-amber-800 normal-case">{hint}</span>}
      </button>
      {open &&
        list.map((s) =>
          details ? (
            <div key={s.id} data-sprinter={s.id} className="flex items-center gap-2 border-b border-slate-200 py-1.5 text-[13.5px] max-md:flex-wrap">
              <span aria-hidden className={`size-2 flex-none rounded-full ${SPRINTER_DOT[s.state]}`} />
              <button type="button" data-opens-details onClick={() => go(s.id, "brief", p.project)} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 text-left hover:underline">
                <b className="flex-none">{s.id}</b>
                <span className="min-w-0">
                  {s.title}
                  <span className="block text-xs text-slate-500">{s.detail}</span>
                </span>
              </button>
              <span className={`flex-none text-xs ${SPRINTER_TONE[s.state]}`}>{sprinterWord(s, true)}</span>
              <SprinterThread project={p.project} s={s} big />
            </div>
          ) : (
            <div key={s.id} data-sprinter={s.id} className="border-b border-slate-100 py-1 last:border-b-0">
              <div className="flex items-center gap-1.5 text-[13px]">
                <span aria-hidden className={`size-2 flex-none rounded-full ${SPRINTER_DOT[s.state]}`} />
                <button type="button" data-opens-details title={s.title} onClick={() => go(s.id, "brief", p.project)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left hover:underline">
                  <b className="flex-none">{s.id}</b>
                  <span className="truncate">{s.title}</span>
                </button>
                <SprinterThread project={p.project} s={s} />
              </div>
              <div className={`ml-3.5 text-[11.5px] ${SPRINTER_TONE[s.state]}`}>{sprinterWord(s)}</div>
            </div>
          ),
        )}
    </div>
  );
}

function SectionHead({ label, count, tone }: { label: string; count: number; tone: string }) {
  return (
    <h3 className="mx-1 mb-1.5 mt-3 flex items-center justify-between text-xs font-semibold tracking-wide text-slate-500 uppercase">
      <span className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${tone}`} />{label}</span>
      <span>{count}</span>
    </h3>
  );
}

/** A programmes group that opens and closes (collapsed by default, remembered in this browser): the head says how many it holds. */
function ProgrammeGroup({ name, label, tone, list, none }: { name: string; label: string; tone: string; list: readonly TaggedProgramme[]; none: string }) {
  const [state, setState] = useRemembered(`braid.programmes.${name}`, "closed");
  const open = state === "open";
  return (
    <div data-group={name}>
      <button type="button" aria-expanded={open} aria-label={`${label}, ${list.length}`} onClick={() => setState(open ? "closed" : "open")} className="mx-1 mb-1.5 mt-3 flex w-[calc(100%-0.5rem)] cursor-pointer items-center justify-between text-xs font-semibold tracking-wide text-slate-500 uppercase max-md:min-h-11">
        <span className="flex items-center gap-1.5"><span aria-hidden>{open ? "▾" : "▸"}</span><span className={`size-2 rounded-full ${tone}`} />{label}</span>
        <span>{list.length}</span>
      </button>
      {open && (list.length === 0 ? <p className="mx-1 text-xs text-slate-500">{none}</p> : list.map((p) => <ProgrammeCard key={p.key} p={p} />))}
    </div>
  );
}

/** Finished? Close it (0086/G): every row done and nobody closed it; Close records the user's close. */
function ProgrammeClose({ p }: { p: TaggedProgramme }) {
  const refresh = useContext(RefreshContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      await postAction("close", { project: p.project, programme: p.slug });
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-1.5 rounded-md border-l-[3px] border-green-600 bg-green-50 px-2 py-1 text-[12.5px] leading-snug text-green-950">
      <b>Finished? Close it.</b> All {p.total} rows are done.
      <div className="mt-1 flex items-center gap-2">
        <button type="button" disabled={busy} onClick={() => void close()} className="cursor-pointer rounded-md border border-green-700 bg-green-700 px-2.5 py-0.5 font-semibold text-white hover:bg-green-800 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">✓ {busy ? "Closing…" : "Close"}</button>
        {error !== null && <span role="alert" className="text-red-800">{error}</span>}
      </div>
    </div>
  );
}

/** The desktop panel left of the lanes: Needs you and Working, or (collapsed) the rail of icons. */
function ProgrammesPanel({ list, open, setOpen }: { list: readonly TaggedProgramme[]; open: boolean; setOpen: (open: boolean) => void }) {
  const scope = useContext(ScopeContext);
  const order = new Map([...scope.projects].map(([name, { index }]) => [name, index]));
  const items = useForYou();
  const { needs, working, held, snoozed, finished } = programmeOrder(list, order, programmeForYou(items));
  const loose = shownCount(items.filter((i) => i.owner.programme === null), NO_FILTER);
  if (!open) {
    return (
      <aside aria-label="Programmes" className="flex w-14 flex-none flex-col items-center gap-1.5 self-stretch border-r border-slate-200 bg-white py-3 max-md:hidden">
        <button type="button" aria-label="Open the programmes panel" title="Open the programmes panel" onClick={() => setOpen(true)} className="mb-1 flex size-7 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-xs hover:border-blue-600">»</button>
        {needs.length > 0 && <span className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">Needs</span>}
        {needs.map((p) => <RailIcon key={p.key} p={p} />)}
        {working.length > 0 && <span className="mt-2 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">Work</span>}
        {working.map((p) => <RailIcon key={p.key} p={p} />)}
        {held.length > 0 && <span className="mt-2 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">Held</span>}
        {held.map((p) => <RailIcon key={p.key} p={p} />)}
        {snoozed.length > 0 && <span className="mt-2 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">Snoozed</span>}
        {snoozed.map((p) => <RailIcon key={p.key} p={p} />)}
      </aside>
    );
  }
  return (
    <aside aria-label="Programmes" className="w-80 flex-none self-stretch border-r border-slate-200 bg-white px-3 py-3 max-md:hidden">
      <div className="mb-1 flex items-center gap-2">
        <span aria-hidden>🧭</span>
        <b className="text-[15px]">Programmes</b>
        <span className="text-xs text-slate-500">{needs.length + working.length + held.length + snoozed.length + finished.length}</span>
        <span className="flex-1" />
        <button type="button" aria-label="Collapse the programmes panel" title="Collapse to icons" onClick={() => setOpen(false)} className="flex size-7 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-xs hover:border-blue-600">«</button>
      </div>
      <SectionHead label="Needs you" count={needs.length} tone="bg-amber-500" />
      {needs.length === 0 ? <p className="mx-1 text-xs text-slate-500">No programme needs you.</p> : needs.map((p) => <ProgrammeCard key={p.key} p={p} />)}
      {loose > 0 && <p className="mx-1 mt-1 text-xs text-slate-500">No programme: {loose}</p>}
      <ProgrammeGroup name="working" label="Working" tone="bg-teal-700" list={working} none="No other programme." />
      <ProgrammeGroup name="held" label="Held / paused" tone="bg-sky-600" list={held} none="No programme is held." />
      {snoozed.length > 0 && <ProgrammeGroup name="snoozed" label="Snoozed" tone="bg-violet-600" list={snoozed} none="No programme is snoozed." />}
      <ProgrammeGroup name="finished" label="Finished" tone="bg-green-600" list={finished} none="No programme is finished." />
    </aside>
  );
}

/** One programme on the rail: amber with ? or ⏳ when it needs you, else 🧭 (⏸ held); its project's colour dot; the name in the tooltip. */
function RailIcon({ p }: { p: TaggedProgramme }) {
  const scope = useContext(ScopeContext);
  const c = colourOf(scope.projects.get(p.project)?.index ?? 0);
  const needs = p.section === "needs";
  const tip = `${scope.several ? `${p.project}/` : ""}${p.slug}${needs ? (p.need?.kind === "stalled" ? ": stalled" : ": the PM asks you") : p.hold !== null ? ": on hold" : ""}`;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" data-opens-details aria-label={tip} onClick={() => goProgramme(p.key)} className={`relative flex size-9 cursor-pointer items-center justify-center rounded-lg border text-base ${needs ? "border-amber-400 bg-amber-100 text-amber-900" : "border-slate-200 bg-white"} hover:border-blue-600`}>
          <span aria-hidden>{needs ? (p.need?.kind === "stalled" ? "⏳" : "?") : p.hold !== null ? "⏸" : p.snoozed != null ? "⏰" : "🧭"}</span>
          {scope.several && <span className={`absolute bottom-0.5 left-0.5 size-2 rounded-full ${c.dot}`} />}
          {needs && <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-white">1</span>}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">{tip}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** The teal bar above the lanes while a programme filter is on. */
function FilterBar({ p, count }: { p: TaggedProgramme; count: number }) {
  const filter = useContext(FilterContext);
  return (
    <div role="status" className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-teal-600 bg-teal-50 px-3 py-2 text-[13px] text-teal-950 max-md:hidden">
      <span aria-hidden>🧭</span>
      <span>
        Showing only the braids of <b className="mx-1">{p.key}</b> ({count}). Your other braids are hidden, and lane counts follow.
      </span>
      <span className="flex-1" />
      <button type="button" onClick={() => filter.set(null)} className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-xs hover:border-blue-600">Show all</button>
    </div>
  );
}

/** The phone: a strip above the lane tabs that opens like a drawer, then the filter chip. */
/** What a click on a programme says on its entry of the phone's strip (0204/H): a Hold or a Start is made from there. */
function ProgrammeMarkLine({ p }: { p: TaggedProgramme }) {
  return <MarkLine mark={useMark(p.project, `pm/${p.slug}`)} />;
}

/** `needsYou`: the panel's count, what its line says needs you (0086/K, 0205/D). */
export function PhoneProgrammes({ list, needsYou, initiallyOpen = false }: { list: readonly TaggedProgramme[]; needsYou: number; initiallyOpen?: boolean }) {
  const scope = useContext(ScopeContext);
  const filter = useContext(FilterContext);
  const [open, setOpen] = useKept("programmes-strip", initiallyOpen);
  const order = new Map([...scope.projects].map(([name, { index }]) => [name, index]));
  const ordered = programmeOrder(list, order, programmeForYou(useForYou()));
  const needs = ordered.needs;
  // The phone strip keeps held programmes with the working ones (it shows them held); finished ones stay off the strip.
  const working = [...ordered.working, ...ordered.held, ...ordered.snoozed];
  const filtered = list.find((p) => p.key === filter.key);
  if (needs.length + working.length === 0 && filtered === undefined) {
    return null;
  }
  return (
    <div className="px-3.5 pt-3 md:hidden">
      <div className={`rounded-xl border ${(needsYou > 0 || needs.length > 0) && !open ? "border-amber-400 bg-amber-50" : "border-teal-600 bg-teal-50"}`}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full cursor-pointer items-center gap-2 px-3.5 text-left">
          <span aria-hidden className="text-lg">🧭</span>
          {open && <b className="text-[15px] text-teal-900">Programmes</b>}
          <span className={open ? "text-xs text-slate-500" : "text-[15px]"}>
            {needsYou > 0 ? <b className={open ? "font-normal" : "text-amber-950"}>{needsYou} {needsYou === 1 ? "needs" : "need"} you</b> : <b>none needs you</b>}
            <span className="text-slate-500"> · {working.length} working</span>
          </span>
          <span className="flex-1" />
          <span aria-hidden className="text-xs text-slate-500">{open ? "▴" : "▾"}</span>
        </button>
        {open && (
          <div className="px-2.5 pb-2.5">
            {needs.map((p) => (
              <div key={p.key} className="mb-2 rounded-lg border border-amber-400 bg-white p-2.5">
                <div className="flex items-center gap-1.5">
                  {scope.tagged && <ProjectTag name={p.project} />}
                  <button type="button" data-opens-details onClick={() => goProgramme(p.key)} className="cursor-pointer font-semibold">🧭 {p.slug}</button>
                  <span className="flex-1" />
                  <ProgrammeMark p={p} />
                </div>
                {p.error === null && p.hold === null && showsNext(p) && <NextLine text={p.status} />}
                <ProgrammeCardNeed p={p} />
                {p.error === null && <HeldNote p={p} />}
                <ProgrammeMarkLine p={p} />
                {p.autonomy != null && (
                  <div className="mt-1.5">
                    <AutonomyChip p={p} />
                  </div>
                )}
                <SprintersSection p={p} />
                <div className="mt-2 flex gap-2">
                  <PmThread p={p} big />
                  <OnlyThese p={p} short />
                  {p.error === null && p.held !== null && <ProgrammeHoldGo p={p} />}
                </div>
                <ProgrammeSnooze p={p} phone />
              </div>
            ))}
            {working.map((p) => {
              const c = colourOf(scope.projects.get(p.project)?.index ?? 0);
              return (
                <div key={p.key} className="mb-2 rounded-lg border border-slate-200 bg-white p-2">
                  <div className="flex items-center gap-2">
                    {scope.several && <span className={`size-2 flex-none rounded-full ${c.dot}`} />}
                    <button type="button" data-opens-details onClick={() => goProgramme(p.key)} className="min-w-0 flex-1 cursor-pointer text-left">
                      <b className="block truncate">{p.hold !== null ? "⏸ " : "🧭 "}{p.slug}</b>
                      <span className="block truncate text-xs text-slate-500">
                        {scope.several ? `${p.project} · ` : ""}
                        {p.snoozed != null ? `snoozed until ${untilWords(p.snoozed.until)} · ` : ""}
                        {p.hold !== null ? "on hold" : `${p.done}/${p.total} done${p.running > 0 ? ` · ${p.running} running` : ""}${p.queued > 0 ? ` · ${p.queued} waiting for the PM` : ""}${p.onHold > 0 ? ` · ${p.onHold} held` : ""}`}
                        {p.autonomy != null && p.autonomy.stored !== null && ` · ${p.autonomy.effective.name} ${chipRest(p.autonomy, new Date())}`}
                        {p.sprinters.length > 0 && <span className={toMerge(p.sprinters) === null ? "" : "font-semibold text-amber-800"}> · 🏃 {p.sprinters.length}{toMerge(p.sprinters) === null ? "" : `, ${p.sprinters.filter((s) => s.state === "merge").length} to merge`}</span>}
                      </span>
                    </button>
                    <PmThread p={p} icon />
                    <OnlyThese p={p} icon />
                  </div>
                  {p.error === null && p.held !== null && p.section !== "finished" && (
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1"><HeldNote p={p} /></div>
                      <ProgrammeHoldGo p={p} />
                    </div>
                  )}
                  <ProgrammeMarkLine p={p} />
                </div>
              );
            })}
          </div>
        )}
      </div>
      {filtered !== undefined && (
        <div className="mt-2 flex min-h-12 items-center gap-2 rounded-xl border border-teal-700 bg-white px-3.5">
          <span className={`size-2 rounded-full ${colourOf(scope.projects.get(filtered.project)?.index ?? 0).dot}`} />
          <span className="text-slate-500">Only:</span>
          <b>🧭 {filtered.slug}</b>
          <span className="flex-1" />
          <button type="button" aria-label="Show every braid" onClick={() => filter.set(null)} className="flex size-11 cursor-pointer items-center justify-center text-lg text-slate-600">✕</button>
        </div>
      )}
    </div>
  );
}

const ROW_TONE: Readonly<Record<string, string>> = { done: "text-slate-500", running: "text-slate-700", queued: "text-slate-600", held: "text-sky-800", planned: "text-slate-500", backlog: "text-slate-400", dropped: "text-slate-400 line-through" };

const DetailHead = ({ children }: { children: ReactNode }) => <h4 className="mb-1 mt-4 text-xs font-semibold tracking-wide text-slate-500 uppercase">{children}</h4>;

/** A programme's details over the right of the board (`#/programme/<project>/<slug>`): what the plan's front matter holds. */
function ProgrammeDetails({ name, list }: { name: string; list: readonly TaggedProgramme[] }) {
  const scope = useContext(ScopeContext);
  const p = list.find((x) => x.key === name);
  return (
    <Dialog.Root open modal={false} onOpenChange={(open) => { if (!open) closeDetails(); }}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (e.target instanceof Element && e.target.closest("[data-opens-details], [role=dialog], [role=tooltip]") !== null) {
              e.preventDefault();
            }
          }}
          className="fixed bottom-0 right-0 top-[45px] z-40 flex w-[min(100vw,max(640px,min(48vw,900px)))] flex-col border-l border-slate-200 bg-white shadow-[-8px_0_24px_rgba(0,0,0,0.12)] max-md:inset-0 max-md:w-auto max-md:border-0"
        >
          <div className="flex flex-none flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-2 max-md:px-4">
            <button type="button" onClick={closeDetails} className="cursor-pointer text-[13px] text-blue-700 md:hidden">← Board</button>
            <Dialog.Title className="flex items-center gap-1.5 text-[17px] font-bold"><span aria-hidden>🧭</span>{p?.slug ?? name}</Dialog.Title>
            {p !== undefined && scope.several && <ProjectTag name={p.project} />}
            <span className="flex-1" />
            {p !== undefined && <PmThread p={p} />}
            {p !== undefined && <OnlyThese p={p} />}
            <Dialog.Close aria-label="Close details" title="Close (Esc)" className="flex size-8 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-base hover:border-blue-600 max-md:size-11">✕</Dialog.Close>
          </div>
          {p === undefined ? (
            <p className="m-6 rounded-lg bg-red-50 p-4 text-red-800">No programme {name} on this board.</p>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto px-5 py-3 max-md:px-4">
              {p.error === null && <ProgrammeHoldRow p={p} />}
              <AutonomySection p={p} />
              {p.snoozed != null && <ProgrammeSnoozed p={p} />}
              {p.snoozed == null && p.section !== null && p.section !== "finished" && <div className="my-2 md:hidden"><ProgrammeSnooze p={p} phone /></div>}
              <ProgrammeNeed p={p} />
              {p.error !== null && (
                <div className="my-2 rounded-md border-l-[3px] border-red-600 bg-red-50 px-2 py-1.5 text-[13px] text-red-900">
                  {p.error}. Fix it with <code>braid check --plan pm/{p.slug}.md</code> on {p.branch}.
                </div>
              )}
              {p.goal !== null && <DetailHead>Goal, in your words</DetailHead>}
              {p.goal !== null && <p>“{p.goal}”</p>}
              {p.rows.length > 0 && <DetailHead>Plan</DetailHead>}
              {p.rows.map((r) => (
                <button
                  key={r.row}
                  type="button"
                  data-opens-details
                  disabled={r.braid === null}
                  onClick={() => {
                    if (r.braid !== null) {
                      go(r.braid, "brief", p.project);
                    }
                  }}
                  className="flex w-full items-center gap-2 border-b border-slate-200 py-1.5 text-left text-[13.5px] enabled:cursor-pointer enabled:hover:underline max-md:min-h-11"
                >
                  <span className="w-8 flex-none text-xs text-slate-500">{r.row}</span>
                  {r.lane !== null ? <LaneDot lane={r.lane} /> : <span aria-hidden className="size-2 flex-none rounded-full border border-dashed border-slate-400" />}
                  {r.braid !== null && <b className="flex-none">{r.braid}</b>}
                  <span className="min-w-0 flex-1">{r.title}</span>
                  <span className={`flex-none text-xs ${ROW_TONE[r.state] ?? "text-slate-500"}`}>{r.waitsOn?.reason === "line" ? "↩ back to the queue after this step" : r.waitsOn?.reason === "hold" ? "⏳ stopping for the hold" : r.waitsOn != null ? `⏳ waits on ${r.waitsOn.label}${r.waitsOn.until !== null && r.waitsOn.reason === "pm-go" ? ` · until ${untilDay(r.waitsOn.until)}` : ""}${r.waitsOn.passed ? " · passed" : ""}` : r.queue != null && r.state === "queued" ? `waiting for the PM #${r.queue.place}` : r.state === "queued" ? "waiting for the PM" : r.state}</span>
                </button>
              ))}
              <SprintersSection p={p} details />
              {p.next !== null && <DetailHead>Next</DetailHead>}
              {p.next !== null && <p>{p.next}</p>}
              {p.handling.length > 0 && <DetailHead>The PM is handling</DetailHead>}
              {p.handling.length > 0 && <p>{p.handling.join(" · ")}</p>}
              {p.error === null && <DetailHead>Last digest · parallel limit · hold</DetailHead>}
              {p.error === null && (
                <p>
                  {p.digest ?? "no digest yet"} · {p.limit === null ? "no limit recorded" : `limit ${p.limit}`}, {p.running} running · {p.queued} waiting for the PM · {p.hold === null ? "no hold" : `held ${p.hold.since === null ? "since: not recorded" : `since ${clock(p.hold.since, new Date())}`}${p.hold.words === "" ? "" : `: “${p.hold.words}”`}`}
                </p>
              )}
              <p className="mt-3 inline-block rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600">Plan file pm/{p.slug}.md on {p.branch}</p>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The 🧭 tag on a card of a braid a programme runs. */
function ProgrammeTag({ slug }: { slug: string }) {
  return (
    <span title={`Run by the programme ${slug}`} className="inline-flex items-center gap-1 rounded-full border border-teal-600 bg-white px-1.5 text-[11px] text-teal-800">
      <span aria-hidden>🧭</span>
      {slug}
    </span>
  );
}

/**
 * The address's filters: the projects shown (`?projects=`, every project without it) and the programme the lanes are
 * narrowed to (`?programme=<project>/<slug>`), each rewritten in the address without a history entry when changed. A
 * programme whose project isn't shown, or that the board doesn't know, is dropped from the address once the board is read.
 */
function useFilters(served: readonly string[], keys: readonly string[] | null): { selected: string[]; setSelected: (next: string[]) => void; programme: string | null; setProgramme: (key: string | null) => void } {
  const [search, setSearch] = useState(location.search);
  useEffect(() => {
    const onChange = () => setSearch(location.search);
    addEventListener("popstate", onChange);
    // The Questions panel writes its own parameters (web/src/QuestionControls.tsx).
    addEventListener(SEARCH_EVENT, onChange);
    return () => {
      removeEventListener("popstate", onChange);
      removeEventListener(SEARCH_EVENT, onChange);
    };
  }, []);
  const write = (query: string) => {
    history.replaceState(null, "", `${location.pathname}${query}${location.hash}`);
    setSearch(query);
  };
  const selected = parseFilter(search, served);
  const programme = keys === null ? null : parseProgramme(search, keys, selected);
  const asked = new URLSearchParams(search).get("programme");
  useEffect(() => {
    if (keys !== null && asked !== null && programme === null) {
      write(programmeSearch(search, null));
    } else if (programme !== null && asked !== programme) {
      write(programmeSearch(search, programme)); // `?programme=<slug>` on a one-project board, written in full
    }
  });
  return {
    selected,
    setSelected: (next) => {
      const keep = programme !== null && next.includes(programme.slice(0, programme.indexOf("/"))) ? programme : null;
      write(programmeSearch(filterSearch(next, served), keep));
    },
    programme,
    setProgramme: (key) => write(programmeSearch(search, key)),
  };
}

/** The phone's two views (0084/C): the lanes, or the Questions panel full screen. Desktop shows both side by side. */
type PhoneView = "board" | "requests";

const PHONE_VIEW_KEY = "braid-phone-view";

/**
 * The phone view: the last one used on this device (local storage); the first time, Requests if something waits on the user
 * at the first read, else Board. Decided once, so answering the last request doesn't switch the tab by itself.
 */
function usePhoneView(ready: boolean, waiting: number): [PhoneView, (view: PhoneView) => void] {
  const [chosen, setChosen] = useState<PhoneView | null>(() => {
    try {
      const kept = localStorage.getItem(PHONE_VIEW_KEY);
      return kept === "board" || kept === "requests" ? kept : null;
    } catch {
      return null;
    }
  });
  const [first, setFirst] = useState<PhoneView | null>(null);
  if (chosen === null && first === null && ready) {
    setFirst(waiting > 0 ? "requests" : "board");
  }
  return [chosen ?? first ?? "board", (view) => {
    try {
      localStorage.setItem(PHONE_VIEW_KEY, view);
    } catch {
      // not remembered: still applied
    }
    setChosen(view);
  }];
}

/**
 * The clocks of the clicks on their way and of the taps that wait, in a component that draws nothing: the page isn't drawn again for them
 * (0204/D). `data`: the latest read, of every project whatever the filter shows: what a send is checked against.
 */
function SettleClicks({ data, at, began }: { data: AllBoard | null; at: number; began: number }) {
  useSettle(
    useMemo(
      () => (data === null ? null : { at, began, open: new Set(data.questions.map((q) => sendKey(q.project, q.handle))), rows: data.outgoing ?? NO_OUTGOING, closed: closedOf(data.decided), landed: data.landed ?? NO_LANDED }),
      [data, at, began],
    ),
  );
  // A tap that waits is not sent once its request is answered or withdrawn elsewhere.
  useSettleWaits(data);
  return null;
}

/** What this page's own clicks change of the page (0204/B, /C): the requests they took or brought back, and what the cards say. A click draws again only what reads these. */
function ClickContexts({ questions, panelRows, rows, landed, children }: { questions: readonly TaggedQuestion[]; panelRows: readonly TaggedRow[]; rows: readonly TaggedOutgoing[]; landed: readonly TaggedLanded[]; children: ReactNode }) {
  const sends = useSendList();
  return (
    <QuestionsContext value={afterClicks(questions, sends, cameBack(rows, sends))}>
      <RowsContext value={panelRows}><MarksContext value={outgoingMarks(rows, sends, isAlive, plainError, Date.now(), landed)}>{children}</MarksContext></RowsContext>
    </QuestionsContext>
  );
}

/** The two-way switch under the project selector (under the header with one project); Requests counts what waits on the user, red when one is escalated. */
export function PhoneSwitch({ view, setView, rows }: { view: PhoneView; setView: (view: PhoneView) => void; rows: readonly TaggedRow[] }) {
  const questions = useContext(QuestionsContext);
  // Not active questions are out of every count (0183/B).
  const waiting = shownCount<TaggedQuestion | TaggedRow>([...questions, ...rows], NO_FILTER);
  const escalated = splitQuestions(questions.filter(isActive)).ranked.some((q) => q.rank === "escalated");
  const tab = (name: PhoneView, label: string, count: number) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === name}
      onClick={() => setView(name)}
      className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg font-bold ${view === name ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}
    >
      {label}
      {count > 0 && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-extrabold text-white ${escalated ? "bg-red-600" : "bg-amber-500"}`}>{count}</span>}
    </button>
  );
  return (
    <div role="tablist" aria-label="Board or requests" className="mx-3.5 mt-2.5 flex gap-1 rounded-xl border border-slate-200 bg-slate-200 p-1 md:hidden">
      {tab("board", "Board", 0)}
      {tab("requests", "Requests", waiting)}
    </div>
  );
}

/** "stale · last updated 14:03" once no read of the board arrived for 90 s; the next one clears it. */
function StaleMarker({ at }: { at: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);
  return isStale(at, now) ? (
    <b role="status" className="text-amber-700">stale · last updated {clock(new Date(at).toISOString(), new Date())} · </b>
  ) : null;
}

const NO_OUTGOING: readonly TaggedOutgoing[] = [];
const NO_LANDED: readonly TaggedLanded[] = [];

export function App() {
  const route = useRoute();
  const [details, setDetails] = useDetails();
  const { tick, refresh } = useTick();
  const all = useAll(tick);
  const infos = all.state === "ready" ? all.data.projects : [];
  const served = infos.map((i) => i.name);
  const keys = all.state === "ready" ? all.data.programmes.map((p) => p.key) : null;
  const { selected, setSelected, programme, setProgramme } = useFilters(served, keys);
  const several = infos.length > 1;
  severalProjects = several;
  const scope: Scope = {
    projects: new Map(infos.map((info, index) => [info.name, { info, index }])),
    several,
    tagged: several && selected.length > 1,
  };
  const shown = infos.filter((i) => selected.includes(i.name));
  const programmes = all.state === "ready" ? all.data.programmes.filter((p) => selected.includes(p.project)) : [];
  const only = programmes.find((p) => p.key === programme) ?? null;
  const readQuestions = all.state === "ready" ? all.data.questions.filter((q) => selected.includes(q.project)) : [];
  const rows = all.state === "ready" ? (all.data.outgoing ?? NO_OUTGOING) : NO_OUTGOING;
  // The panel's rows that are no question (0205/C).
  const panelRows = all.state === "ready" ? (all.data.rows ?? []).filter((r) => selected.includes(r.project)) : [];
  const agentRows = all.state === "ready" ? (all.data.withAgents ?? []).filter((r) => selected.includes(r.project)) : [];
  const decided = all.state === "ready" ? all.data.decided.filter((d) => selected.includes(d.project)) : [];
  const queueRows = all.state === "ready" ? all.data.queueRows.filter((r) => selected.includes(r.project) && (only === null || r.project === only.project && r.programme === only.slug)) : [];
  const board = all.state === "ready" ? { queueRows, lanes: all.data.lanes, braids: all.data.braids.filter((b) => selected.includes(b.project) && (only === null || (b.project === only.project && only.braids.includes(b.id)))) } : null;
  const panel = programmes.some((p) => p.section !== null) || only !== null;
  // The widths (0183/B): the lanes' minimum from the lanes open, both side panels open only where they and that minimum fit.
  const lanesOpen = useOpenLanes();
  const windowWidth = useWindowWidth();
  const laneList = all.state === "ready" ? all.data.lanes : [];
  const minLanes = lanesMin(laneList.filter((l) => lanesOpen[0](l)).length, laneList.filter((l) => !lanesOpen[0](l)).length);
  const sides = useSidePanels(panel, !bothFit(windowWidth, minLanes));
  const [storedWidth, storeWidth] = useRemembered(WIDTH_KEY, "");
  const left = !panel ? 0 : sides.open.programmes ? PROGRAMMES_WIDTH : RAIL_WIDTH;
  const width = { now: questionsWidth(storedWidth, windowWidth, left, minLanes), max: questionsMax(windowWidth, left, minLanes), set: (w: number) => storeWidth(String(w)) };
  const staleReads = new Map(infos.flatMap((i) => {
    const note = staleReadNote(i);
    return note === null ? [] : [[i.name, note] as const];
  }));
  // Not active questions are out of every count (0183/B).
  const waiting = splitQuestions(readQuestions.filter(isActive)).ranked;
  const [view, chooseView] = usePhoneView(all.state === "ready", waiting.length + panelRows.length);
  // On the phone only the chosen view is in the page (0218); each view's scroll place is noted on leaving and restored.
  const phone = usePhone();
  const places = useRef<Partial<Record<PhoneView, number>>>({});
  const setView = (next: PhoneView) => {
    if (next !== view) {
      places.current[view] = areaTop();
    }
    chooseView(next);
  };
  // An effect of the page runs after its children's, so their own scrolls don't override the place.
  useEffect(() => {
    const place = places.current[view];
    if (phone && place !== undefined) {
      setAreaTop(place);
    }
  }, [view]);
  const showQuestions = !phone || view === "requests";
  const showBoard = !phone || view === "board";
  const again = useDrawnAgain(showQuestions, showBoard);
  const showRequests = useRef(() => {});
  showRequests.current = () => {
    setView("requests");
    if (!sides.open.questions) {
      sides.set("questions", true);
    }
  };
  useEffect(() => {
    const show = () => showRequests.current();
    addEventListener(SHOW_REQUESTS_EVENT, show);
    return () => removeEventListener(SHOW_REQUESTS_EVENT, show);
  }, []);
  const inbox = mergeInbox(shown);
  // A project on its first read has nothing to show yet (0097/E).
  const loading = stillLoading(shown);
  const firstRead = readingLine(shown);
  const loaded: typeof all = loading ? { state: "loading" } : all;
  // One project served keeps the page as it was: its notes in the header, its problems in a banner.
  const single = infos.length === 1 ? infos[0] : undefined;
  const notes = shown.flatMap((i) => (i.t3?.state === "unavailable" ? [`T3 unavailable (${i.t3.reason})${several ? ` for ${i.name}` : ""}: no agent states`] : []));
  const pauseNotes = shown.filter((i) => i.pausesNote !== null);
  const resolved = resolveProject(route.project, selected, served);
  const limits = all.state === "ready" && all.data.limits !== null && all.data.limits.providers.length > 0 ? all.data.limits : null;
  const t3 = all.state === "ready" ? (all.data.t3SignIn ?? null) : null;
  const remoteNow = all.state === "ready" && all.data.remote;
  const [limitsOpen, setLimitsOpen] = useState(false);
  const signInNote = useSignInNote();
  // The route state re-renders on every hash change, so reading the hash here is current.
  const hashNow = location.hash;
  const onMetrics = metricsRoute(hashNow) !== null;
  useKeptPlace(hashNow);
  const toggleLimits = () => setLimitsOpen(!limitsOpen);
  const [holdAllOpen, setHoldAllOpen] = useState(false);
  const now = new Date();
  // The lanes' headings by filter, and what holds each line (0180/B): the page shows what the board's model says.
  const groups: GroupScope = {
    heads: headsOf(selected.length, only !== null),
    programmes,
    all: new Map(shown.flatMap((i) => (i.holdAll?.on == null ? [] : [[i.name, i.holdAll.on] as const]))),
    project: (name) => <ProjectTag name={name} />,
  };
  // Every braid and row of the projects shown, whatever the programme filter: what a programme's Start and its dialogs name.
  const lines = all.state === "ready" ? { braids: all.data.braids.filter((b) => selected.includes(b.project)), rows: all.data.queueRows.filter((r) => selected.includes(r.project)).map(rowItem) } : { braids: [], rows: [] };
  return (
    <RemoteContext value={all.state !== "ready" || all.data.remote}>
    <ScopeContext value={scope}>
    <SettleClicks data={all.state === "ready" ? all.data : null} at={all.state === "ready" ? all.at : 0} began={all.state === "ready" ? (all.began ?? all.at) : 0} />
    <ClickContexts questions={readQuestions} panelRows={panelRows} rows={rows} landed={(all.state === "ready" ? all.data.landed : undefined) ?? NO_LANDED}>
    <StaleReadsContext value={staleReads}>
    <FilterContext value={{ key: programme, set: setProgramme }}>
    <RefreshContext value={refresh}>
    <GroupContext value={groups}>
    <LinesContext value={lines}>
    <Tooltip.Provider>
      <Toasts />
      <div className="board-page min-h-screen bg-slate-100 text-sm text-slate-900">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 bg-white px-5 py-2.5">
          <b className="text-base" title="Each braid sits in the lane of its work.">braid · attention board</b>
          {single !== undefined && <span className="text-slate-500 max-md:hidden">Each braid sits in the lane of its work. · {single.repo} · braids/</span>}
          {several && <span className="text-slate-500 max-md:hidden">Each braid sits in the lane of its work.</span>}
          <span className="flex-1" />
          <ForYouChip />
          {all.state === "ready" && <HoldAllButton infos={infos} onHeld={() => setHoldAllOpen(true)} />}
          {limits !== null && <LimitChips view={limits} now={now} onOpen={toggleLimits} />}
          {t3 != null && (
            <span className="flex items-center gap-1.5 max-md:hidden">
              {limits !== null && <span aria-hidden className="h-[22px] w-px bg-slate-200" />}
              <T3Button view={t3} remote={remoteNow} now={now} />
            </span>
          )}
          {all.state === "ready" && <InboxChip inbox={inbox} on={route.inbox} />}
          <a href="#/metrics" title="Open the metrics: what the work costs" className={`rounded-lg border px-2 py-0.5 text-xs ${onMetrics ? "border-slate-900 font-semibold" : "border-slate-200 bg-white"}`}>Metrics</a>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs" title="Show the line on each card saying what is needed; off moves the text into the icon's tooltip">
            <input type="checkbox" checked={details} onChange={(e) => setDetails(e.target.checked)} /> Details
          </label>
          <span className="text-xs text-slate-500">
            {all.state === "ready" && <StaleMarker at={all.at} />}
            {pauseNotes.map((i) => (
              <b key={i.name} title={i.pausesNote ?? ""} className="text-amber-700">.braid/pauses.json{several ? ` of ${i.name}` : ""} could not be read: who is held is unknown · </b>
            ))}
            {notes.length > 0 ? `${notes.join(" · ")} · ` : ""}refreshes every 30 s
          </span>
          <button
            type="button"
            aria-label="Refresh"
            title="Refresh"
            onClick={refresh}
            className="flex size-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:border-blue-600 max-md:size-auto max-md:min-h-11 max-md:px-3 max-md:text-xs"
          >
            <span className="max-md:hidden"><RetryIcon /></span>
            <span className="md:hidden">Refresh</span>
          </button>
        </header>
        {(limits !== null || t3 != null) && <LimitsStrip view={limits} now={now} onOpen={toggleLimits} lead={t3 == null ? undefined : <T3Button view={t3} remote={remoteNow} now={now} phone />} />}
        {limitsOpen && limits !== null && <LimitsPanel view={limits} now={now} onClose={() => setLimitsOpen(false)} project={single?.name ?? null} ask={infos[0]?.name ?? null} titles={(project, id) => (all.state === "ready" ? titleOf(all.data.braids, project, id) : null)} />}
        {several && !nothingRead(infos) && <ProjectsBar infos={infos} selected={selected} onSelect={setSelected} />}
        {firstRead !== null && !onMetrics && (
          <div role="note" aria-label="Projects on their first read" className="border-b border-slate-300 bg-slate-50 px-5 py-2 text-xs text-slate-700">
            <b>{firstRead.head}</b> {firstRead.rest}
          </div>
        )}
        <SignInLine note={signInNote} />
        {single !== undefined && single.problems.length > 0 && (
          <div role="note" aria-label="This project is not ready for braid" className="border-b border-amber-300 bg-amber-50 px-5 py-2 text-xs text-amber-900">
            <b>This project is not ready for braid.</b> The board shows what it can read.
            <ul className="mt-1 list-disc pl-5">
              {single.problems.map((p) => (
                <li key={p.key}>
                  {p.reason}: {p.todo}
                </li>
              ))}
            </ul>
          </div>
        )}
        {shown.some((i) => i.warnings.length > 0) && (
          <div role="note" aria-label="Claude Code settings warning" className="border-b border-amber-300 bg-amber-50 px-5 py-2 text-xs text-amber-900">
            <ul className="list-disc pl-5">
              {shown.flatMap((i) => i.warnings.map((w) => <li key={`${i.name}:${w}`}>{several ? `${i.name}: ` : ""}{w}</li>))}
            </ul>
          </div>
        )}
        {single !== undefined && single.failure !== null && (
          <div role="note" aria-label="The latest read failed" className="border-b border-red-300 bg-red-50 px-5 py-2 text-xs text-red-800">
            <b>The latest read failed:</b> {single.failure}. {single.readAt === null ? "No board has been read yet." : `This is the board read ${ageOf(single.ageMs)} ago.`}
          </div>
        )}
        {all.state === "ready" && <HoldAllBanner infos={infos} programmes={programmes} open={holdAllOpen} setOpen={setHoldAllOpen} />}
        {!route.inbox && !onMetrics && all.state === "ready" && <PhoneSwitch view={view} setView={setView} rows={panelRows} />}
        {onMetrics ? (
          <MetricsPage hash={hashNow} tick={tick} />
        ) : route.inbox ? (
          <Status loaded={loaded}>{() => <InboxPage inbox={inbox} />}</Status>
        ) : (
          <Status loaded={loaded}>
            {() =>
              board === null ? null : (
                <div className="flex items-stretch max-md:flex-col">
                  {panel && !phone && <ProgrammesPanel list={programmes} open={sides.open.programmes} setOpen={(on) => sides.set("programmes", on)} />}
                  {/* Between the programmes and the lanes (0183/B), with its edge to drag; on a phone the Requests tab. */}
                  {showQuestions && <KeptBack value={again.questions}><QuestionsPanel questions={readQuestions} rows={panelRows} withAgents={agentRows} outgoing={rows} decided={decided} open={sides.open.questions} setOpen={(on) => sides.set("questions", on)} refresh={refresh} phone={view === "requests"} width={width} projects={selected} /></KeptBack>}
                  {showBoard && <KeptBack value={again.board}><div className={`min-w-0 flex-1 ${view === "board" ? "" : "max-md:hidden"}`}>
                    {panel && <PhoneProgrammesForYou list={programmes} />}
                    {only !== null && <FilterBar p={only} count={board.braids.length} />}
                    <DragScope><Board data={board} details={details} lanes={lanesOpen} notes={queuedNotes(limits?.pace ?? null, infos.length > 1)} pace={limits?.pace ?? null} onSort={() => setLimitsOpen(true)} /></DragScope>
                  </div></KeptBack>}
                </div>
              )
            }
          </Status>
        )}
        {all.state === "ready" && <Outgoing rows={rows} refresh={refresh} />}
        {route.programme !== null && all.state === "ready" && <ProgrammeDetails name={route.programme} list={all.data.programmes} />}
        {route.id !== null && resolved !== null && all.state === "ready" && <DetailsPanel id={route.id} tab={route.tab} project={"name" in resolved ? resolved.name : ""} unknown={"unknown" in resolved ? resolved.unknown : null} tick={tick} />}
      </div>
    </Tooltip.Provider>
    </LinesContext>
    </GroupContext>
    </RefreshContext>
    </FilterContext>
    </StaleReadsContext>
    </ClickContexts>
    </ScopeContext>
    </RemoteContext>
  );
}
