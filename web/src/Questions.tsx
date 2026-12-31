// The Questions panel (docs/board.md, "The Questions panel"), between the programmes and the lanes (0183/B), its width dragged
// at its right edge: every active open question of the shown projects, each answered in place; then the folded Not active
// group, the folded Snoozed group (0183/C), and Decided. Below `md` it is the Requests tab, full screen, and the board is the other tab (0084/C).
// Beside the questions it has the rows that are none (0205/C, ./Rows.tsx): merges among them, what broke below, and the alarms still with an agent.
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Tooltip } from "radix-ui";
import { FYI, OUTCOME_LABEL, filterQuestions, groupQuestions, isFiltered, kindWord, nextAfter, onceLettered, outcomeText, idleBraids, ownerCode, shownCount, splitActive, splitQuestions, visibleOrder, withoutOwnLetter, type QuestionGroup } from "../../src/board/question-list.ts";
import { KEY_STEP, QUESTIONS_FIRST, QUESTIONS_MIN, SHIFT_STEP, TWO_LINES_BELOW, keyWidth } from "../../src/board/widths.ts";
import { Controls, useQuestionView } from "./QuestionControls.tsx";
import { CLOSED_PAGE } from "../../src/board/record.ts";
import type { TaggedAgentRow, TaggedDecided, TaggedOutgoing, TaggedQuestion, TaggedRow } from "../../src/board/combined.ts";
import { AgentLine, RowCard } from "./Rows.tsx";
import { SHOW_CARD_EVENT } from "./RequestChip.tsx";
import { afterClicks, cameBack, type CameBack } from "../../src/board/outgoing-view.ts";
import { AlreadyCard, BackNote, CameMark } from "./CameBack.tsx";
import { ANSWER_MAX, type From } from "./api.ts";
import { CloseButton, SendLine, TakenBack, Undelivered, WaitCard, useRequestSend } from "./Close.tsx";
import { useKept } from "./kept.ts";
import { isPhone, scrollSelf, tapOf, useGuard, useWait, useWaits, waits } from "./waits.ts";
import type { Tap, Wait } from "../../src/board/tap.ts";
import { openCard, openedCard, submit, useOpened, useSendList } from "./sends.ts";
import { openedAfter, refusedText, sendKey, type Closed } from "../../src/board/sends.ts";
import { ContextMd } from "./Md.tsx";
import { t3codeUrl } from "../../src/board/marks.ts";
import { clock } from "../../src/board/time.ts";
import { OPEN_IN_T3 } from "../../src/board/question-list.ts";
import { MarkLine, useMark } from "./CardMark.tsx";
import { AskingLink, BlockLine, CodeChip, MergeButton, ProjectContext, ProjectTag, go, goProgramme, useRemembered } from "./App.tsx";
import { BackMark, SnoozeButton, SnoozedGroup, SnoozedLine, kindOf } from "./Snooze.tsx";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

const keyOf = (q: { readonly project: string; readonly code: string }): string => `${q.project}/${q.code}`;
/** How a request's clicks know it: by its name, not its code (sends, waiting taps and what came back). */
const clickKey = (q: { readonly project: string; readonly handle: string }): string => sendKey(q.project, q.handle);

/** `35m` as "35 min", `2h` as "2 h", `3d` as "3 d". */
const waitText = (age: string): string => `${age.slice(0, -1)} ${age.endsWith("m") ? "min" : age.slice(-1)}`;

const when = (at: string): string => clock(at, new Date());

/** By project: what its questions say while the latest read of it failed (question-list.ts, `staleReadNote`); the app provides it. */
export const StaleReadsContext = createContext<ReadonlyMap<string, string>>(new Map());

/** The mark of a question from a stale read: the same dashed edge as its cards, and how old the read is. */
function StaleNote({ note }: { note: string | undefined }) {
  return note === undefined ? null : <div data-stale-read className="text-[11.5px] font-semibold text-red-700">⚠ {note}</div>;
}

/** What Decided says of each closed request, by `project/handle`, for the line of a send whose request left the list. */
export const closedOf = (decided: readonly TaggedDecided[]): ReadonlyMap<string, Closed> => new Map(decided.map((d) => [sendKey(d.project, d.handle), d]));

/** An icon-only button with its words in the tooltip. */
function IconButton({ tip, onClick, children, className = "border-slate-200 bg-white text-slate-700", type = "button", disabled = false }: { tip: string; onClick?: (event: MouseEvent<HTMLElement>) => void; children: ReactNode; className?: string; type?: "button" | "submit"; disabled?: boolean }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type={type}
          aria-label={tip}
          disabled={disabled}
          {...(onClick === undefined ? {} : { onClick })}
          className={`flex size-7 flex-none cursor-pointer items-center justify-center rounded-md border text-[13px] hover:border-blue-600 disabled:cursor-wait disabled:opacity-60 max-md:size-11 ${className}`}
        >
          <span aria-hidden>{children}</span>
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">{tip}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

const Mark = ({ children, tone }: { children: ReactNode; tone: string }) => <span className={`rounded-full px-1.5 text-[10.5px] font-bold uppercase text-white ${tone}`}>{children}</span>;

/** The handle, the escalation mark, and the wait. */
function Head({ q, children }: { q: TaggedQuestion; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <CodeChip code={q.handle} />
      {q.held !== null && <Mark tone="bg-sky-600">⏸ {q.held.as}</Mark>}
      {q.escalated !== null && <Mark tone="bg-red-600">⚠ escalated</Mark>}
      <span className="ml-auto whitespace-nowrap text-[11.5px] text-slate-500">{waitText(q.age)}</span>
      {children}
    </div>
  );
}

function Who({ q }: { q: { readonly project: string; readonly who: string } }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500">
      <ProjectTag name={q.project} />
      <span>{q.who}</span>
    </div>
  );
}

/** A request on a held or paused braid: who holds it, whether it pushed, and when the answer is acted on. */
function HeldNote({ q }: { q: TaggedQuestion }) {
  return q.held === null ? null : <div className="mt-1 rounded bg-sky-50 px-2 py-0.5 text-xs text-sky-900">{q.held.note}</div>;
}

/** What answering unblocks: `blocks 0072/B · decide`; the badge that is true leads it (0183/B), `stops programme <slug>` for a programme's. */
function Blocks({ q }: { q: TaggedQuestion }) {
  return (
    <div className="mt-0.5 text-xs">
      {q.badge !== null && <b className="font-semibold">{q.badge === "stops programme" ? `stops programme ${q.programme ?? ""}` : q.badge} · </b>}
      <BlockLine blocks={q.blocks} act={q.act} />
    </div>
  );
}

/** Whom a PM's question is about (0183/B): `PM · about strand 0004/B Refund rules`, `PM · about plan row P82 · no braid yet`, `PM · working-product's own question`; null for a coordinator's. */
export function aboutLine(q: Pick<TaggedQuestion, "programme" | "about">): string | null {
  if (q.programme === null) {
    return null;
  }
  const a = q.about;
  if (a === null) {
    return `PM · ${q.programme}'s own question`;
  }
  const what = a.id === null ? "" : `${a.id.includes("/") ? "strand" : "braid"} ${a.id} ${a.title}`.trim();
  return a.row === null ? `PM · about ${what}` : `PM · about plan row ${a.row} · ${a.id === null ? "no braid yet" : what}`;
}

/** A review request's PR link and the card's Merge button, with its confirmation. */
function MergeLine({ q }: { q: TaggedQuestion }) {
  const mark = useMark(q.project, q.id);
  if (q.pr === null) {
    return null;
  }
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <div className="mt-1.5 flex items-center gap-2">
        <MergeButton id={q.id} merge={q.merge} />
        {q.pr.url === null ? <span className="text-xs">PR #{q.pr.number}</span> : <a href={q.pr.url} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 no-underline hover:border-blue-600 max-md:min-h-11">Open PR #{q.pr.number} ↗</a>}
      </div>
      {mark?.of === "merge" && <MarkLine mark={mark} />}
    </div>
  );
}

/** What a row or an opened card does without an answer (0084/C): `ack` (an FYI) or `dismiss`, sent at once. */
type Close = (how: "ack" | "dismiss", tap?: Tap) => void;

/** The "✎ Answer" button beside Acknowledge and Dismiss. */
const AnswerButton = ({ onClick, disabled = false }: { onClick: () => void; disabled?: boolean }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 hover:border-blue-600 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:px-3.5 max-md:text-[13px]"
  >
    <span aria-hidden>✎</span> Answer
  </button>
);

/** The one action of a T3 approval or question (0086/K): open its thread in T3, where the user approves or answers it. */
export function OpenInT3({ link }: { link: string | null }) {
  const app = link === null ? null : t3codeUrl(link);
  return app === null ? (
    <span className="text-[11.5px] text-slate-500">Approve or answer it in T3 (the thread's link isn't known)</span>
  ) : (
    <a href={app} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-blue-600 bg-white px-2 py-0.5 text-xs font-semibold text-blue-700 no-underline hover:bg-blue-50 max-md:min-h-11 max-md:px-3.5 max-md:text-[13px]">
      {OPEN_IN_T3}
    </a>
  );
}

export const KIND_TONE: Readonly<Record<string, string>> = { decide: "bg-amber-600", do: "bg-violet-600", merge: "bg-green-600", [FYI]: "bg-slate-500", t3: "bg-sky-700" };

/** What a request blocks, in the one badge a line carries: `stops braid`, `can't start`, `stops programme` only when true (0183/B, decision 10), else `blocks 3`; nothing when it blocks nothing. A Not active row has none. */
function BlocksBadge({ q }: { q: TaggedQuestion }) {
  if (q.badge !== null) {
    return <span data-badge className="flex-none whitespace-nowrap rounded bg-red-100 px-1.5 text-[11px] text-red-800">{q.badge}</span>;
  }
  return q.blocks.length === 0 || q.inactive !== null ? null : <span data-badge className="flex-none whitespace-nowrap rounded bg-amber-100 px-1.5 text-[11px] text-amber-900">blocks {q.blocks.length}</span>;
}

/**
 * A request in a row (0166/A): code, kind, what it blocks and its age, and the question; a click opens it. One line from 520 px of
 * panel width, else two (`twoLines`, 0183/B): the question gets the second line, two lines at most. A PM's question says what it is
 * about; a pinned one also says whose it is; a Not active one why it is there.
 */
function Line({ q, onOpen, pinned, twoLines, refresh }: { q: TaggedQuestion; onOpen: () => void; pinned: boolean; twoLines: boolean; refresh: () => void }) {
  const tone = q.escalated !== null ? "border-l-red-600" : q.t3 ? "border-l-sky-700" : q.rank === "look" ? "border-l-slate-400" : "border-l-amber-500";
  const kind = q.t3 ? "T3" : kindWord(q.kind === "look" ? "look" : q.act);
  const stale = useContext(StaleReadsContext).get(q.project);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={false}
      data-question={q.handle}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`mb-1 cursor-pointer rounded-md border border-l-[3px] border-slate-200 bg-white px-2 py-1 hover:border-blue-600 max-md:px-2.5 max-md:py-2 ${tone} ${stale === undefined ? "" : "border-dashed"}`}
    >
      <div className="flex items-start gap-1.5">
        <span aria-hidden className="mt-1 flex-none text-[10px] text-slate-400">▸</span>
        <span data-owner-code className="mt-px flex-none whitespace-nowrap rounded bg-slate-200 px-1.5 font-mono text-[11px] font-semibold text-slate-700">{ownerCode(q)}</span>
        <span className={`flex-none rounded-full px-1.5 text-[10.5px] font-bold uppercase text-white ${KIND_TONE[q.t3 ? "t3" : q.act] ?? "bg-slate-500"}`}>{kind}</span>
        {q.held !== null && <span className="flex-none text-[11px]" title={q.held.note}>⏸</span>}
        {twoLines ? <span className="flex-1" /> : <span className="min-w-0 flex-1 truncate text-[13px] font-semibold max-md:line-clamp-2 max-md:whitespace-normal">{q.text}</span>}
        <span className={twoLines ? "" : "max-md:hidden"}><BlocksBadge q={q} /></span>
        {q.back != null && q.snoozed == null && <BackMark />}
        <span className="flex-none whitespace-nowrap text-[11.5px] text-slate-500">{waitText(q.age)}</span>
        {q.snoozed == null && <span className="max-md:hidden"><SnoozeButton project={q.project} target={{ handle: q.handle }} of={q.id} label={q.text} kind={kindOf(q)} refresh={refresh} /></span>}
      </div>
      {twoLines && <div data-two-lines className="ml-4 line-clamp-2 break-words text-[13px] font-semibold">{q.text}</div>}
      {!twoLines && (
        <div className="ml-4 flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500 md:hidden empty:hidden">
          <BlocksBadge q={q} />
        </div>
      )}
      {aboutLine(q) !== null && <div data-about className="ml-4 text-[11.5px] text-slate-500">{aboutLine(q)}</div>}
      {q.inactive !== null && q.snoozed == null && <div data-inactive className="ml-4 text-[11.5px] text-violet-800">{q.inactive.note}</div>}
      <SnoozedLine q={q} refresh={refresh} />
      <div className="ml-4 empty:hidden"><StaleNote note={stale} /></div>
      {pinned && (
        <div className="ml-4 flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500">
          {q.escalated !== null && <span className="font-semibold text-red-700">⚠ escalated</span>}
          <ProjectTag name={q.project} />
          <span>{q.owner.programme !== null ? `programme ${q.owner.programme}` : `braid ${q.owner.braid ?? ""} ${q.owner.title}`}</span>
        </div>
      )}
    </div>
  );
}

/** Links the item (or, for a programme's own request, the programme's plan): all an older request without context has. */
function ItemLink({ q }: { q: TaggedQuestion }) {
  return (
    <button
      type="button"
      data-opens-details
      onClick={() => (q.programme === null ? go(q.id, "brief", q.project) : goProgramme(`${q.project}/${q.programme}`))}
      className="cursor-pointer whitespace-nowrap rounded border border-blue-200 bg-white px-1.5 text-[11.5px] text-blue-600 hover:border-blue-600"
    >
      {q.programme === null ? q.id : `🧭 ${q.programme}`}
    </button>
  );
}

/**
 * The roomy card: the context (open, can be folded), the question, one button per likely answer that sends at once (on a phone it picks), and
 * ✎ Custom, which swaps the buttons for a one-line field. A request without options shows the field only.
 */
export function Opened({ q, onSend, onClose, onDone, refresh, came = null }: { q: TaggedQuestion; onSend: (text: string, tap?: Tap) => void; onClose: () => void; onDone: Close; refresh: () => void; came?: CameBack | null }) {
  const { send: pending, at, disabled: busy, done } = useRequestSend(q.project, q.handle);
  const [context, setContext] = useKept(`context:${q.project}/${q.handle}`, true);
  const wait = useWait(q.project, q.handle);
  // A tap that sends is ignored on the phone when its buttons have just moved.
  const answers = useGuard();
  const closes = useGuard();
  const sendTap = useRef<Tap | undefined>(undefined);
  // A refused answer stays in its box, also when the card opens again (before the refusal came, too) or the page was reloaded (0093/B).
  // Both are null until the user acts on this card: what they typed or pressed since is never replaced.
  const [draft, setDraft] = useKept<string | null>(`draft:${q.project}/${q.handle}`, null);
  const [pressed, setPressed] = useKept<boolean | null>(`custom:${q.project}/${q.handle}`, null);
  // What came back keeps its answer: marked on its option, or in the box.
  const kept = came === null || came.snooze || came.close ? null : came.text;
  const mine = kept === null ? -1 : OPTION_LETTERS.findIndex((l) => l === kept.toUpperCase());
  const keptText = kept !== null && mine < 0 ? kept : "";
  const typed = draft ?? (refusedText(pending) || keptText);
  const custom = pressed ?? (refusedText(pending) || keptText) !== "";
  const box = useRef<HTMLDivElement>(null);
  const stale = useContext(StaleReadsContext).get(q.project);
  // A block body: returning what scrollIntoView gives (a promise in newer Chrome) would make React call it as the cleanup.
  useEffect(() => {
    scrollSelf(box.current);
  }, []);
  // A look is seen, not asked: its field opens from "✎ Answer".
  const field = custom || (q.options.length === 0 && q.kind !== "look");
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim() !== "" && !busy) {
      // The text sent again stays in the box while it goes.
      setDraft(typed);
      setPressed(true);
      onSend(typed, sendTap.current);
    }
  };
  const closeWith = (how: "ack" | "dismiss", event: MouseEvent<HTMLElement>) => {
    if (closes.allows()) {
      onDone(how, tapOf(event, how));
    }
  };
  const placeholder = q.act === "do" ? "Say what you did, in one line" : q.act === "merge" ? "Or ask for changes, in one line" : "Your answer, in one line";
  return (
    <div ref={box} data-question={q.handle} className={`mb-2 rounded-xl border bg-white px-4 py-3.5 shadow-md ${q.escalated !== null || came !== null ? "border-red-600" : "border-blue-600"} ${stale === undefined ? "" : "border-dashed"}`}>
      <Head q={q}>
        {came !== null && <CameMark />}
        {q.back != null && q.snoozed == null && <BackMark />}
        {q.snoozed == null && <span className="max-md:hidden"><SnoozeButton project={q.project} target={{ handle: q.handle }} of={q.id} label={q.text} kind={kindOf(q)} refresh={refresh} /></span>}
        <IconButton tip="Close the card" onClick={onClose}>▴</IconButton>
      </Head>
      <div className="mt-1.5"><Who q={q} /></div>
      <Blocks q={q} />
      {q.escalated !== null && <div className="text-[11.5px] text-red-800">{q.escalated}.</div>}
      {aboutLine(q) !== null && <div className="text-[11.5px] text-slate-500">{aboutLine(q)}</div>}
      {q.inactive !== null && q.snoozed == null && <div className="mt-1 rounded bg-violet-50 px-2 py-0.5 text-xs text-violet-900">Not active: {q.inactive.note}. Out of the count until the braid runs.</div>}
      <SnoozedLine q={q} refresh={refresh} />
      <HeldNote q={q} />
      <StaleNote note={stale} />
      <div className="my-3 break-words text-[15.5px] font-semibold leading-snug">{q.text}</div>
      {q.note !== null && <div className="mb-2 text-xs text-slate-500">The PM's note: {q.note}</div>}
      {came !== null && <BackNote came={came} refresh={refresh} onElse={() => setPressed(true)} />}
      {q.context !== null && (
        <div className="mb-2.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <button type="button" aria-expanded={context} onClick={() => setContext(!context)} className="block w-full cursor-pointer text-left text-[11.5px] font-bold uppercase tracking-wide text-slate-500 max-md:min-h-11">
            {context ? "▾" : "▸"} Context
          </button>
          {context && <div className="break-words text-[13px] text-slate-700"><ContextMd text={q.context} /></div>}
        </div>
      )}
      <MergeLine q={q} />
      {q.t3 ? (
        <div className="mt-2"><OpenInT3 link={q.link} /></div>
      ) : done ? null : field ? (
        <form onSubmit={send} className="mt-2 flex items-center gap-1.5">
          <input
            aria-label="Your answer"
            autoFocus={custom}
            value={typed}
            maxLength={ANSWER_MAX}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-blue-600 bg-white px-2.5 py-1.5 max-md:min-h-11"
          />
          <IconButton tip="Send" type="submit" onClick={(e) => (sendTap.current = tapOf(e, "send"))} disabled={busy || typed.trim() === ""} className="border-blue-600 bg-blue-600 text-white">
            ➤
          </IconButton>
          {q.options.length > 0 && <IconButton tip="Back to the options" onClick={() => setPressed(false)}>✕</IconButton>}
        </form>
      ) : (
        q.options.length > 0 && (
          <div ref={answers.ref} onPointerDown={answers.onPointerDown} className="flex flex-col gap-1.5">
            {q.options.map((option, i) => (
              <button
                key={i}
                type="button"
                disabled={busy}
                onClick={(e) => {
                  if (answers.allows()) {
                    onSend(OPTION_LETTERS[i] ?? option, tapOf(e, OPTION_LETTERS[i] ?? ""));
                  }
                }}
                className={`flex w-full cursor-pointer items-baseline gap-2.5 rounded-lg border px-3 py-2 text-left hover:border-blue-600 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 ${mine === i ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white"}`}
              >
                <b className="rounded border border-slate-400 px-1.5 text-xs">{OPTION_LETTERS[i]}</b>
                <span className="min-w-0 break-words">{withoutOwnLetter(option, OPTION_LETTERS[i] ?? "")}</span>
                {mine === i && <span className="ml-auto flex-none text-xs font-semibold text-blue-700 max-md:hidden">your answer</span>}
              </button>
            ))}
          </div>
        )
      )}
      {wait?.state === "back" && <TakenBack />}
      {!done && !q.t3 && (
        <div ref={closes.ref} onPointerDown={closes.onPointerDown} className="mt-2 flex flex-wrap items-center gap-1.5">
          {q.kind === "look" && <CloseButton close="ack" handle={q.handle} disabled={busy} onClose={(e) => closeWith("ack", e)} />}
          {q.kind === "look" && !field && <AnswerButton onClick={() => setPressed(true)} disabled={busy} />}
          {q.kind !== "look" && !field && <IconButton tip="Custom answer" disabled={busy} onClick={() => setPressed(true)}>✎</IconButton>}
          <span className="flex-1" />
          <CloseButton close="dismiss" handle={q.handle} disabled={busy} onClose={(e) => closeWith("dismiss", e)} />
        </div>
      )}
      {/* On a phone the snooze action has its words, beside the answers (frame 8). */}
      {!done && q.snoozed == null && <div className="md:hidden"><SnoozeButton project={q.project} target={{ handle: q.handle }} of={q.id} label={q.text} kind={kindOf(q)} refresh={refresh} phone /></div>}
      <SendLine send={pending} at={at} />
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {!q.t3 && <AskingLink link={q.link} />}
        {q.context === null && <ItemLink q={q} />}
      </div>
    </div>
  );
}

/** A request answered or withdrawn elsewhere while its tap waited: it has left the list, and stays until seen. */
function StoppedCard({ wait }: { wait: Wait }) {
  return (
    <div data-question={wait.handle} role="status" className="mb-2 rounded-xl border border-amber-600 bg-amber-50 px-4 py-3 text-[13px]">
      <CodeChip code={wait.handle} />
      <div className="my-1.5 text-[15px] font-semibold">Nothing was sent: {wait.why}</div>
      <div className="break-words text-slate-600">You had tapped “{wait.label}”.</div>
      <button type="button" onClick={() => waits.dismiss(wait.key)} className="mt-2 min-h-11 w-full cursor-pointer rounded-lg border border-slate-300 bg-white font-semibold">OK</button>
    </div>
  );
}

function Fold({ open, onClick, children }: { open: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-expanded={open} onClick={onClick} className="mb-1.5 mt-2.5 flex w-full cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-slate-500 max-md:min-h-11">
      <span aria-hidden>{open ? "▾" : "▸"}</span> {children}
    </button>
  );
}

function DecidedRow({ d }: { d: TaggedDecided }) {
  const dismissed = d.outcome === "dismissed";
  return (
    <div className={`mb-1.5 rounded-lg border border-l-[3px] border-slate-200 bg-white px-2.5 py-1.5 ${dismissed ? "border-l-slate-400" : "border-l-green-600"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <CodeChip code={d.handle} />
        <span className={`rounded-full px-2 text-[11px] font-semibold ${d.by === "pm" ? "bg-teal-100 text-teal-800" : dismissed ? "bg-slate-200 text-slate-700" : "bg-green-100 text-green-800"}`}>{d.outcome === null ? `decided by ${d.by === "pm" ? "the PM" : "you"}` : OUTCOME_LABEL[d.outcome]}</span>
        <span className="ml-auto whitespace-nowrap text-[11.5px] text-slate-500">{when(d.at)}</span>
      </div>
      <div className="my-0.5 break-words text-[13.5px] font-semibold">{d.text}</div>
      <div className={`mt-1 break-words rounded border-l-[3px] bg-slate-50 px-2 py-0.5 ${dismissed ? "border-slate-400 text-slate-700" : "border-green-600"}`}>{d.outcome === null ? <><b>Answer:</b> {onceLettered(d.answer)}</> : outcomeText(d.outcome, d.handle)}</div>
      {d.reason !== null && <div className="mt-1 break-words rounded border-l-[3px] border-slate-400 bg-slate-50 px-2 py-0.5 text-slate-700"><b>{d.by === "pm" ? "PM's reason:" : "Reason:"}</b> {d.reason}</div>}
      <Undelivered project={d.project} handle={d.handle} why={d.undelivered} retry={d.retry} />
      <div className="mt-1"><Who q={d} /></div>
    </div>
  );
}

/** The panel's content and the answering: what is open; what each send does is kept by request (web/src/sends.ts). `order` is the keys as shown. */
function useAnswering(order: readonly string[], came: ReadonlyMap<string, CameBack>, refresh: () => void) {
  const opened = useOpened();
  const open = openCard;
  const waiting = useWaits().some((w) => w.state === "waiting");
  /** Sends, and moves on at once: the question leaves and the one under it opens. A second answer to one that came back stays until the reply. */
  const go = (q: TaggedQuestion, press: string, label: string, next: string | null, from: From, text?: string) => {
    const key = keyOf(q);
    const again = came.get(clickKey(q))?.kind === "unrecorded";
    void submit(q.project, q.handle, press, label, refresh, text, from, { of: q.id, again });
    if (!again) {
      openCard(openedAfter(openedCard(), key, next, waiting));
    }
  };
  /** A tapped button: on the phone it is only picked, and waits for Send. */
  const tapped = (q: TaggedQuestion, press: string, label: string, tap: Tap | undefined) => {
    // The order as shown when the answer was given: the next question is the one under it.
    const next = nextAfter(order, keyOf(q));
    waits.start({ project: q.project, handle: q.handle, press, label, data: q, send: () => void go(q, press, label, next, { tap }) }, isPhone());
  };
  const send = (q: TaggedQuestion, text: string, tap?: Tap) => {
    const letter = OPTION_LETTERS.indexOf(text as (typeof OPTION_LETTERS)[number]);
    const option = letter >= 0 ? q.options[letter] : undefined;
    // The typed answer takes a second step already: it goes at once.
    if (option !== undefined) {
      tapped(q, text, `${text} · ${withoutOwnLetter(option, text)}`, tap);
    } else {
      go(q, "text", text.trim(), nextAfter(order, keyOf(q)), { tap }, text);
    }
  };
  const close = (q: TaggedQuestion, how: "ack" | "dismiss", tap?: Tap) => tapped(q, how, how === "ack" ? "Acknowledge" : "Dismiss", tap);
  return { opened, open, send, close };
}

type Answering = ReturnType<typeof useAnswering>;

/** What the list holds: a question, or a row that is none. */
type Item = TaggedQuestion | TaggedRow;
const isRow = (q: Item): q is TaggedRow => "row" in q;

function GroupHeader({ g, level, open, onToggle }: { g: QuestionGroup<Item>; level: 1 | 2; open: boolean; onToggle: () => void }) {
  const kind = g.of === "kind";
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={`flex w-full cursor-pointer items-center gap-1.5 border-0 bg-transparent px-0.5 py-1 text-left max-md:min-h-11 ${level === 1 ? "mt-2 border-b border-slate-200 text-[13px] font-bold" : "mt-1.5 text-[12.5px] font-semibold text-slate-700"}`}
    >
      <span aria-hidden className="w-3 text-[10px] text-slate-400">{open ? "▾" : "▸"}</span>
      {g.of === "project" && <ProjectTag name={g.label} />}
      {g.of === "programme" && <span aria-hidden>🧭</span>}
      {kind && <span className={`rounded-full px-1.5 text-[10.5px] font-bold uppercase text-white ${KIND_TONE[g.label] ?? "bg-slate-500"}`}>{g.label}</span>}
      {g.of !== "project" && !kind && <span className="min-w-0 truncate">{g.label}</span>}
      {kind && <span className="font-normal text-slate-500">{KIND_HINT[g.label] ?? ""}</span>}
      <span className="ml-auto flex-none whitespace-nowrap text-[11.5px] font-normal text-slate-500">
        <b className="mr-1 rounded-full bg-slate-100 px-1.5 text-slate-800">{g.items.length}</b>oldest {waitText(g.oldest)}
      </span>
    </button>
  );
}

const KIND_HINT: Readonly<Record<string, string>> = { decide: "a choice only you can make", do: "something only you can do", merge: "a PR waits for your merge", [FYI]: "for your information, nothing blocked" };

/** The folded Not active group (0183/B, decision 8): out of the count, each row saying why; it unfolds by itself when a braid's chip filters the panel to that braid. */
function NotActive({ list, open, onToggle, item }: { list: readonly TaggedQuestion[]; open: boolean; onToggle: () => void; item: (q: TaggedQuestion, pinned: boolean) => ReactNode }) {
  if (list.length === 0) {
    return null;
  }
  return (
    <div data-not-active>
      <Fold open={open} onClick={onToggle}>
        Not active <span className="font-normal normal-case tracking-normal">held, queued, not started</span>
        <span className="ml-auto rounded-full bg-white px-1.5 text-slate-800">{list.length}</span>
      </Fold>
      {open && (
        <>
          <p className="mx-0.5 mb-1.5 text-[11.5px] text-slate-500">Out of the count. They come back by themselves when the braid runs. Still in the list, not here: plan approvals, “before start” questions, a coordinator's question on a braid it is still planning, T3 approvals, braids the board doesn't know.</p>
          {list.map((q) => item(q, false))}
        </>
      )}
    </div>
  );
}

function List({ a, came, grouped, broke, withAgents, tagged, notActive, notActiveOpen, toggleNotActive, snoozed, snoozedOpen, toggleSnoozed, refresh, shut, toggle, twoLines, decided, filtered, idle, clear, present }: { broke: readonly TaggedRow[]; withAgents: readonly TaggedAgentRow[]; tagged: boolean; present: ReadonlySet<string>; a: Answering; came: ReadonlyMap<string, CameBack>; grouped: ReturnType<typeof groupQuestions<Item>>; notActive: readonly TaggedQuestion[]; notActiveOpen: boolean; toggleNotActive: () => void; snoozed: readonly TaggedQuestion[]; snoozedOpen: boolean; toggleSnoozed: () => void; refresh: () => void; shut: ReadonlySet<string>; toggle: (key: string) => void; twoLines: boolean; decided: readonly TaggedDecided[]; filtered: boolean; idle: boolean; clear: () => void }) {
  const [decidedOpen, setDecidedOpen] = useKept("decided-open", false);
  const [shown, setShown] = useKept("decided-shown", CLOSED_PAGE);
  const taps = useWaits();
  const [agentsOpen, setAgentsOpen] = useKept("with-agents-open", false);
  const stale = useContext(StaleReadsContext);
  const rowCard = (r: TaggedRow) => (
    <RowCard key={keyOf(r)} row={r} open={a.opened === keyOf(r)} onToggle={() => a.open(a.opened === keyOf(r) ? null : keyOf(r))} refresh={refresh} tagged={tagged} stale={stale.get(r.project)} />
  );
  // Each question acts in its own project (Merge reads it from the context).
  const item = (q: TaggedQuestion, pinned: boolean) => (
    <ProjectContext key={keyOf(q)} value={q.project}>
      {((wait) =>
        wait?.state === "waiting" ? (
          <div data-question={q.handle}><WaitCard wait={wait} onTakeBack={() => a.open(keyOf(q))} /></div>
        ) : wait?.state === "closed" ? (
          <StoppedCard wait={wait} />
        ) : came.get(clickKey(q))?.kind === "already" ? (
          <AlreadyCard came={came.get(clickKey(q)) as CameBack} question={q} decided={decided} refresh={refresh} />
        ) : a.opened === keyOf(q) || came.has(clickKey(q)) ? (
          <Opened q={q} came={came.get(clickKey(q)) ?? null} refresh={refresh} onSend={(text, tap) => a.send(q, text, tap)} onClose={() => a.open(null)} onDone={(how, tap) => a.close(q, how, tap)} />
        ) : (
          <Line q={q} pinned={pinned} twoLines={twoLines} refresh={refresh} onOpen={() => a.open(keyOf(q))} />
        ))(taps.find((w) => w.key === clickKey(q)))}
    </ProjectContext>
  );
  // What came back stands at the top of its group.
  const first = (list: readonly Item[]): Item[] => [...list].sort((x, y) => Number(!isRow(y) && came.has(clickKey(y))) - Number(!isRow(x) && came.has(clickKey(x))));
  const either = (q: Item, pinned: boolean) => (isRow(q) ? rowCard(q) : item(q, pinned));
  const section = (g: QuestionGroup<Item>, level: 1 | 2) => (
    <div key={g.key} className={level === 2 ? "ml-2.5" : ""}>
      <GroupHeader g={g} level={level} open={!shut.has(g.key)} onToggle={() => toggle(g.key)} />
      {!shut.has(g.key) && (g.children.length > 0 ? g.children.map((c) => section(c, 2)) : <div className={level === 2 ? "ml-2.5" : ""}>{first(g.items).map((q) => either(q, false))}</div>)}
    </div>
  );
  // A filter naming a braid with no open request already has its own line (Controls): no second "nothing matches".
  const empty = grouped.pinned.length === 0 && grouped.groups.length === 0 && broke.length === 0 && !(filtered && idle);
  return (
    <>
      {[...came.values()].filter((c) => !present.has(c.key)).map((c) => (
        <AlreadyCard key={c.id} came={c} decided={decided} refresh={refresh} />
      ))}
      {empty && (
        <p className="mx-0.5 mt-3 text-xs text-slate-500">
          {filtered ? (notActive.length > 0 ? "Nothing here, but Not active below has what matches." : "No open request matches.") : "Nothing waits for you."}
          {filtered && <button type="button" onClick={clear} className="ml-2 cursor-pointer border-0 bg-transparent p-0 text-blue-700 hover:underline">Clear all</button>}
        </p>
      )}
      {grouped.pinned.length > 0 && (
        <div className="mb-1 rounded-lg border border-red-200 bg-red-50 px-1.5 pb-0.5 pt-1">
          <div className="flex items-center gap-1.5 px-0.5 pb-1 text-xs font-bold text-red-800">
            <span aria-hidden>📌</span> Pinned: escalated and T3
            <span className="ml-auto text-[11.5px] font-normal text-slate-500"><b className="mr-1 rounded-full bg-white px-1.5 text-slate-800">{grouped.pinned.length}</b></span>
          </div>
          {first(grouped.pinned).map((q) => either(q, true))}
        </div>
      )}
      {grouped.groups.map((g) => section(g, 1))}
      {broke.length > 0 && (
        <div data-broke className="mt-3 border-t border-slate-200 pt-1.5">
          <div className="flex items-center gap-1.5 px-0.5 pb-1 text-[13px] font-bold text-red-700">
            <span aria-hidden>⚠</span> Something broke
            <span className="ml-auto text-[11.5px] font-normal text-slate-500">{broke.length} · nobody acted</span>
          </div>
          {broke.map(rowCard)}
        </div>
      )}
      {withAgents.length > 0 && (
        <div data-with-agents>
          <Fold open={agentsOpen} onClick={() => setAgentsOpen(!agentsOpen)}>With agents: {withAgents.length}</Fold>
          {agentsOpen && withAgents.map((r) => <AgentLine key={keyOf({ project: r.project, code: r.name })} row={r} tagged={tagged} />)}
        </div>
      )}
      <NotActive list={notActive} open={notActiveOpen} onToggle={toggleNotActive} item={item} />
      <SnoozedGroup list={snoozed} open={snoozedOpen} onToggle={toggleSnoozed} item={(q) => item(q, false)} refresh={refresh} fold={(open, onClick, children) => <Fold open={open} onClick={onClick}>{children}</Fold>} />
      {decided.length > 0 && (
        <>
          <Fold open={decidedOpen} onClick={() => setDecidedOpen(!decidedOpen)}>Decided · {decided.length}{decidedOpen ? " · newest first" : ""}</Fold>
          {decidedOpen && decided.slice(0, shown).map((d) => <DecidedRow key={keyOf(d)} d={d} />)}
          {decidedOpen && decided.length > shown && (
            <button type="button" onClick={() => setShown(shown + CLOSED_PAGE)} className="w-full cursor-pointer rounded-md border border-slate-200 bg-white py-1.5 text-xs hover:border-blue-600 max-md:min-h-11">
              Show more ({decided.length - shown})
            </button>
          )}
        </>
      )}
    </>
  );
}

/** The panel's width as the page gives it (0183/B): the width now, the largest it may take, and the setter that remembers one. */
export interface PanelWidth {
  readonly now: number;
  readonly max: number;
  readonly set: (width: number) => void;
}

/**
 * The panel's right edge (0183/B, frame 3 of the mockups): a `separator` with its value. Drag it; or Tab to it and use ←/→ (16 px,
 * Shift 64 px), Home (smallest), End (largest); double-click or Enter brings the first width back. `drag` is the width while dragged.
 */
function Edge({ width, drag, setDrag }: { width: PanelWidth; drag: number | null; setDrag: (w: number | null) => void }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const [focused, setFocused] = useState(false);
  const shown = drag ?? width.now;
  const clamp = (w: number) => Math.min(width.max, Math.max(QUESTIONS_MIN, Math.round(w)));
  const tip = `Drag to resize · double-click or Enter back to ${QUESTIONS_FIRST} px · ←/→ ${KEY_STEP} px, Shift ${SHIFT_STEP} px, Home smallest, End largest`;
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Width of the Questions panel"
      aria-valuemin={QUESTIONS_MIN}
      aria-valuemax={width.max}
      aria-valuenow={shown}
      tabIndex={0}
      title={tip}
      data-edge
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: width.now };
        setDrag(width.now);
      }}
      onPointerMove={(e) => {
        if (start.current !== null) {
          setDrag(clamp(start.current.w + e.clientX - start.current.x));
        }
      }}
      onPointerUp={(e) => {
        if (start.current !== null) {
          width.set(clamp(start.current.w + e.clientX - start.current.x));
        }
        start.current = null;
        setDrag(null);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDrag(null);
      }}
      onDoubleClick={() => width.set(clamp(QUESTIONS_FIRST))}
      onKeyDown={(e) => {
        const next = keyWidth(width.now, e.key, e.shiftKey, width.max);
        if (next !== null) {
          e.preventDefault();
          width.set(next);
        }
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className={`group absolute -right-[3px] top-0 z-20 h-full w-[6px] cursor-col-resize touch-none outline-none max-md:hidden`}
    >
      <span aria-hidden className={`absolute inset-y-0 left-1/2 -translate-x-1/2 ${drag !== null ? "w-[2px] bg-blue-600" : focused ? "w-[2px] bg-blue-600" : "w-px bg-transparent group-hover:w-[3px] group-hover:bg-blue-400"}`} />
      <span aria-hidden className={`sticky top-1/2 left-0 block h-8 w-[6px] rounded bg-blue-600 ${drag !== null || focused ? "" : "hidden group-hover:block"}`} />
      {drag !== null && <span className="pointer-events-none fixed top-1/2 ml-3 rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold text-white">{drag} px</span>}
      {focused && drag === null && <span role="tooltip" className="pointer-events-none absolute left-3 top-24 w-64 rounded bg-slate-800 px-2 py-1 text-xs text-white">{tip}</span>}
    </div>
  );
}

/** The Not active group's fold, remembered in this browser (0183/B); the Snoozed group's too (0183/C). */
const NOT_ACTIVE_KEY = "braid-questions-not-active";
const SNOOZED_KEY = "braid-questions-snoozed";

/**
 * The panel, left of the lanes (0183/B): open (its width dragged at its edge, scrolling by itself while the lanes scroll) or
 * collapsed to a rail with the open count (Not active left out) and an escalation mark. On a phone it is the Requests tab
 * (`phone`), with no rail, no edge and no collapsing. `projects`: the projects the board shows, for the filters.
 */
export function QuestionsPanel({ questions: read, rows = [], withAgents = [], outgoing = [], decided, open, setOpen, refresh, phone, width, projects }: { rows?: readonly TaggedRow[]; withAgents?: readonly TaggedAgentRow[]; outgoing?: readonly TaggedOutgoing[]; questions: readonly TaggedQuestion[]; decided: readonly TaggedDecided[]; open: boolean; setOpen: (open: boolean) => void; refresh: () => void; phone: boolean; width: PanelWidth; projects: readonly string[] }) {
  const sends = useSendList();
  const cameList = cameBack(outgoing, sends);
  const came = new Map(cameList.map((c) => [c.key, c]));
  const questions = afterClicks(read, sends, cameList);
  const control = useQuestionView([...questions, ...rows, ...withAgents], projects);
  const f = control.view.filter;
  const { active, notActive, snoozed } = splitActive(questions);
  // A request that left the list while its tap waited keeps its place until the user has seen why nothing was sent.
  const stopped = useWaits().flatMap((w) => (w.state === "closed" && w.data !== undefined && !questions.some((q) => clickKey(q) === w.key) ? [w.data as TaggedQuestion] : []));
  const lists = stopped.length === 0 ? { active, notActive, snoozed } : splitActive([...questions, ...stopped]);
  const shown = filterQuestions(lists.active, f);
  const shownNotActive = filterQuestions(lists.notActive, f);
  const shownSnoozed = filterQuestions(lists.snoozed, f);
  // Merges and T3 waits stand among the questions; what broke in its own group below them.
  const shownRows = filterQuestions(rows, f);
  const amongRows = shownRows.filter((r) => r.kind === "merge" || r.kind === "t3");
  const broke = shownRows.filter((r) => r.kind !== "merge" && r.kind !== "t3");
  const [snoozedKept, keepSnoozed] = useRemembered(SNOOZED_KEY, "0");
  const snoozedOpen = snoozedKept === "1";
  const grouped = groupQuestions<Item>([...shown, ...amongRows], control.by);
  // The folded groups (0183/B, leftover d1u8): kept here, so the next question after an answer is taken only from what shows.
  const [shut, setShut] = useKept<ReadonlySet<string>>("shut", new Set());
  const toggle = (key: string) => setShut(shut.has(key) ? new Set([...shut].filter((k) => k !== key)) : new Set([...shut, key]));
  // A click on a card (0220), never a new read: the groups that hold what it opened unfold, and the page scrolls to it.
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const show = (event: Event) => {
      const item = [...shown, ...shownRows].find((q) => keyOf(q) === (event as CustomEvent<string>).detail);
      if (item === undefined) {
        return;
      }
      const holding = (g: QuestionGroup<Item>): string[] => (g.items.includes(item) ? [g.key, ...g.children.flatMap(holding)] : []);
      const open = new Set(grouped.groups.flatMap(holding));
      if ([...open].some((k) => shut.has(k))) {
        flushSync(() => setShut(new Set([...shut].filter((k) => !open.has(k)))));
      }
      const drawn = [...(panel.current?.querySelectorAll<HTMLElement>(isRow(item) ? "[data-row]" : "[data-question]") ?? [])];
      scrollSelf(drawn.find((e) => (isRow(item) ? e.dataset["row"] === item.name && e.dataset["rowProject"] === item.project : e.dataset["question"] === item.handle)) ?? null);
    };
    addEventListener(SHOW_CARD_EVENT, show);
    return () => removeEventListener(SHOW_CARD_EVENT, show);
  });
  // Not active unfolds by itself when a braid's chip filters the panel to braids with such questions (decision 9), or a programme's
  // chip to one that has nothing else, until folded again.
  const [kept, keep] = useRemembered(NOT_ACTIVE_KEY, "0");
  const braids = f.braids.join(",");
  const [foldedFor, setFoldedFor] = useKept<string | null>("folded-for", null);
  const filtered = braids === "" ? f.programmes.join(",") : braids;
  const auto = filtered !== "" && foldedFor !== filtered && shownNotActive.length > 0 && (braids !== "" || shown.length === 0);
  const notActiveOpen = kept === "1" || auto;
  const toggleNotActive = () => {
    if (notActiveOpen) {
      keep("0");
      setFoldedFor(filtered === "" ? null : filtered);
    } else {
      keep("1");
    }
  };
  const a = useAnswering(visibleOrder<Item>(grouped, shut, shownNotActive, notActiveOpen, shownSnoozed, snoozedOpen).filter((q) => !isRow(q)).map(keyOf), came, refresh);
  const present = new Set(questions.map(clickKey));
  const open_ = splitQuestions(active).ranked;
  const count = shownCount<Item>([...questions, ...rows], f);
  const escalated = open_.filter((q) => q.rank === "escalated").length;
  const tip = `${count} request${count === 1 ? "" : "s"}${escalated > 0 ? ` · ${escalated} escalated to you` : ""}${notActive.length > 0 ? ` · ${notActive.length} not active` : ""}${snoozed.length > 0 ? ` · ${snoozed.length} snoozed` : ""}`;
  const [drag, setDrag] = useState<number | null>(null);
  const panelWidth = drag ?? width.now;
  return (
    <>
      {!open && (
        <aside aria-label="Questions" className="flex w-14 flex-none flex-col items-center gap-1.5 self-stretch border-r border-slate-200 bg-white py-3 max-md:hidden">
          <IconButton tip="Open the Questions panel" onClick={() => setOpen(true)}>»</IconButton>
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <button type="button" aria-label={tip} onClick={() => setOpen(true)} className="relative mt-1.5 flex size-9 cursor-pointer items-center justify-center rounded-lg border border-amber-400 bg-amber-100 hover:border-blue-600">
                <span aria-hidden>❓</span>
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">{count}</span>
              </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content side="right" sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">{tip}</Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
          {escalated > 0 && (
            <button type="button" aria-label={`${escalated} escalated to you`} title={`${escalated} escalated to you`} onClick={() => setOpen(true)} className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-red-600 bg-red-50 font-extrabold text-red-600">!</button>
          )}
        </aside>
      )}
      <div className={`relative flex-none self-stretch border-r border-slate-200 bg-white max-md:border-r-0 max-md:bg-transparent ${open ? "" : "md:hidden"} ${phone ? "" : "max-md:hidden"}`}>
        <aside ref={panel} aria-label="Questions" style={{ "--qw": `${panelWidth}px` } as CSSProperties} className="w-[var(--qw)] p-3 text-[13px] md:sticky md:top-0 md:max-h-screen md:overflow-y-auto max-md:w-full">
          {/* On a phone the Requests tab names it. */}
          <div className="flex items-center gap-2 max-md:hidden">
            <span aria-hidden>❓</span>
            <b className="text-[15px]">Questions</b>
            <span className="text-xs text-slate-500">{count}</span>
            <span className="flex-1" />
            <span className="max-md:hidden"><IconButton tip="Collapse the Questions panel" onClick={() => setOpen(false)}>«</IconButton></span>
          </div>
          <Controls control={control} questions={[...active, ...rows]} all={[...questions, ...rows]} shown={count} />
          <List broke={broke} withAgents={filterQuestions(withAgents as readonly TaggedAgentRow[], f)} tagged={projects.length > 1} a={a} came={came} present={present} grouped={grouped} notActive={shownNotActive} notActiveOpen={notActiveOpen} toggleNotActive={toggleNotActive} snoozed={shownSnoozed} snoozedOpen={snoozedOpen} toggleSnoozed={() => keepSnoozed(snoozedOpen ? "0" : "1")} refresh={refresh} shut={shut} toggle={toggle} twoLines={panelWidth < TWO_LINES_BELOW} decided={decided} filtered={isFiltered(f)} idle={idleBraids(questions, f).length > 0} clear={control.clear} />
        </aside>
        {open && <Edge width={width} drag={drag} setDrag={setDrag} />}
      </div>
    </>
  );
}
