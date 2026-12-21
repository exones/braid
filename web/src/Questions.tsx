// The Questions panel (docs/board.md, "The Questions panel"), right of the lanes: every open question of the shown projects,
// ranked by what it blocks, each answered in place; then FYIs, and Decided. Below `md` it is the Requests tab,
// full screen, and the board is the other tab (0084/C).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Tooltip } from "radix-ui";
import { FYI, OUTCOME_LABEL, filterQuestions, groupQuestions, isFiltered, kindWord, nextAfter, outcomeText, idleBraids, ownerCode, shownCount, splitQuestions, type QuestionGroup } from "../../src/board/question-list.ts";
import { Controls, useQuestionView } from "./QuestionControls.tsx";
import { CLOSED_PAGE } from "../../src/board/record.ts";
import type { TaggedDecided, TaggedQuestion } from "../../src/board/combined.ts";
import { ANSWER_MAX } from "./api.ts";
import { CloseButton, SendLine, Sending, Undelivered, useRequestSend } from "./Close.tsx";
import { submit } from "./sends.ts";
import { openedAfter, sendKey, type After, type Closed } from "../../src/board/sends.ts";
import { Md } from "./Md.tsx";
import { t3codeUrl } from "../../src/board/marks.ts";
import { OPEN_IN_T3 } from "../../src/board/question-list.ts";
import { AskingLink, BlockLine, CodeChip, MergeButton, ProjectContext, ProjectTag, go, goProgramme } from "./App.tsx";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

const keyOf = (q: { readonly project: string; readonly code: string }): string => `${q.project}/${q.code}`;

/** `35m` as "35 min", `2h` as "2 h", `3d` as "3 d". */
const waitText = (age: string): string => `${age.slice(0, -1)} ${age.endsWith("m") ? "min" : age.slice(-1)}`;

const when = (at: string): string => new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** What Decided says of each closed request, by `project/handle`, for the line of a send whose request left the list. */
export const closedOf = (decided: readonly TaggedDecided[]): ReadonlyMap<string, Closed> => new Map(decided.map((d) => [sendKey(d.project, d.handle), d]));

/** An icon-only button with its words in the tooltip. */
function IconButton({ tip, onClick, children, className = "border-slate-200 bg-white text-slate-700", type = "button", disabled = false }: { tip: string; onClick?: () => void; children: ReactNode; className?: string; type?: "button" | "submit"; disabled?: boolean }) {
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

/** What answering unblocks: `blocks 0072/B · decide`; a programme's own request stops its programme. */
function Blocks({ q }: { q: TaggedQuestion }) {
  return (
    <div className="mt-0.5 text-xs">
      {q.programme !== null && <b className="font-semibold">stops programme {q.programme} · </b>}
      <BlockLine blocks={q.blocks} act={q.act} />
    </div>
  );
}

/** A review request's PR link and the card's Merge button, with its confirmation. */
function MergeLine({ q }: { q: TaggedQuestion }) {
  if (q.pr === null) {
    return null;
  }
  return (
    <div className="mt-1.5 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {q.pr.url === null ? <span className="text-xs">PR #{q.pr.number}</span> : <a href={q.pr.url} target="_blank" rel="noreferrer" className="text-xs text-blue-700 hover:underline">PR #{q.pr.number} ↗</a>}
      <MergeButton id={q.id} merge={q.merge} />
    </div>
  );
}

/** What a row or an opened card does without an answer (0084/C): `ack` (an FYI) or `dismiss`, sent at once. */
type Close = (how: "ack" | "dismiss") => void;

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

const KIND_TONE: Readonly<Record<string, string>> = { decide: "bg-amber-600", do: "bg-violet-600", merge: "bg-green-600", [FYI]: "bg-slate-500", t3: "bg-sky-700" };

/** What a request blocks, in the one badge a line carries: `stops braid`, `stops programme`, `blocks 3`; nothing when it blocks nothing. */
function BlocksBadge({ q }: { q: TaggedQuestion }) {
  if (q.rank === "stops") {
    return <span className="flex-none whitespace-nowrap rounded bg-red-100 px-1.5 text-[11px] text-red-800">{q.programme !== null ? "stops programme" : "stops braid"}</span>;
  }
  return q.blocks.length === 0 ? null : <span className="flex-none whitespace-nowrap rounded bg-amber-100 px-1.5 text-[11px] text-amber-900">blocks {q.blocks.length}</span>;
}

/** A request on one line (0166/A): code, kind, title, what it blocks and its age; a click opens it. A pinned one also says whose it is. */
function Line({ q, onOpen, pinned }: { q: TaggedQuestion; onOpen: () => void; pinned: boolean }) {
  const tone = q.escalated !== null ? "border-l-red-600" : q.t3 ? "border-l-sky-700" : q.rank === "look" ? "border-l-slate-400" : "border-l-amber-500";
  const kind = q.t3 ? "T3" : kindWord(q.kind === "look" ? "look" : q.act);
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
      className={`mb-1 cursor-pointer rounded-md border border-l-[3px] border-slate-200 bg-white px-2 py-1 hover:border-blue-600 max-md:px-2.5 max-md:py-2 ${tone}`}
    >
      <div className="flex items-start gap-1.5">
        <span aria-hidden className="mt-1 flex-none text-[10px] text-slate-400">▸</span>
        <span data-owner-code className="mt-px flex-none whitespace-nowrap rounded bg-slate-200 px-1.5 font-mono text-[11px] font-semibold text-slate-700">{ownerCode(q)}</span>
        <span className={`flex-none rounded-full px-1.5 text-[10.5px] font-bold uppercase text-white ${KIND_TONE[q.t3 ? "t3" : q.act] ?? "bg-slate-500"}`}>{kind}</span>
        {q.held !== null && <span className="flex-none text-[11px]" title={q.held.note}>⏸</span>}
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold max-md:line-clamp-2 max-md:whitespace-normal">{q.text}</span>
        <span className="max-md:hidden"><BlocksBadge q={q} /></span>
        <span className="flex-none whitespace-nowrap text-[11.5px] text-slate-500">{waitText(q.age)}</span>
      </div>
      <div className="ml-4 flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500 md:hidden empty:hidden">
        <BlocksBadge q={q} />
      </div>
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
 * The roomy card: the context (open, can be folded), the question, one button per likely answer that sends at once, and
 * ✎ Custom, which swaps the buttons for a one-line field. A request without options shows the field only.
 */
function Opened({ q, onSend, onClose, onDone }: { q: TaggedQuestion; onSend: (text: string) => void; onClose: () => void; onDone: Close }) {
  const { send: pending, at, disabled: busy, done, sending } = useRequestSend(q.project, q.handle);
  const [context, setContext] = useState(true);
  const [custom, setCustom] = useState(false);
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // A block body: returning what scrollIntoView gives (a promise in newer Chrome) would make React call it as the cleanup.
  useEffect(() => {
    void box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  // A look is seen, not asked: its field opens from "✎ Answer".
  const field = custom || (q.options.length === 0 && q.kind !== "look");
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim() !== "" && !busy) {
      onSend(typed);
    }
  };
  const placeholder = q.act === "do" ? "Say what you did, in one line" : q.act === "merge" ? "Or ask for changes, in one line" : "Your answer, in one line";
  return (
    <div ref={box} data-question={q.handle} className={`mb-2 rounded-xl border bg-white px-4 py-3.5 shadow-md ${q.escalated !== null ? "border-red-600" : "border-blue-600"}`}>
      <Head q={q}>
        <IconButton tip="Close the card" onClick={onClose}>▴</IconButton>
      </Head>
      <div className="mt-1.5"><Who q={q} /></div>
      <Blocks q={q} />
      {q.escalated !== null && <div className="text-[11.5px] text-red-800">{q.escalated}.</div>}
      <HeldNote q={q} />
      {q.context !== null && (
        <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <button type="button" aria-expanded={context} onClick={() => setContext(!context)} className="block w-full cursor-pointer text-left text-[11.5px] font-bold uppercase tracking-wide text-slate-500 max-md:min-h-11">
            {context ? "▾" : "▸"} Context
          </button>
          {context && <div className="break-words text-[13px] text-slate-700"><Md text={q.context} empty="" /></div>}
        </div>
      )}
      <div className="my-3 break-words text-[15.5px] font-semibold leading-snug">{q.text}</div>
      {q.note !== null && <div className="mb-2 text-xs text-slate-500">The PM's note: {q.note}</div>}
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
            onChange={(e) => setTyped(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-blue-600 bg-white px-2.5 py-1.5 max-md:min-h-11"
          />
          <IconButton tip="Send" type="submit" disabled={busy || typed.trim() === ""} className="border-blue-600 bg-blue-600 text-white">
            {sending("text") ? <span className="block size-3 animate-spin rounded-full border-2 border-white border-t-transparent" /> : "➤"}
          </IconButton>
          {q.options.length > 0 && <IconButton tip="Back to the options" onClick={() => setCustom(false)}>✕</IconButton>}
        </form>
      ) : (
        q.options.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {q.options.map((option, i) => (
              <button
                key={i}
                type="button"
                disabled={busy}
                onClick={() => onSend(OPTION_LETTERS[i] ?? option)}
                className={`flex w-full cursor-pointer items-baseline gap-2.5 rounded-lg border bg-white px-3 py-2 text-left hover:border-blue-600 hover:bg-slate-50 disabled:cursor-wait max-md:min-h-11 ${sending(OPTION_LETTERS[i] ?? option) ? "border-blue-600" : "border-slate-200 disabled:opacity-60"}`}
              >
                <b className="rounded border border-slate-400 px-1.5 text-xs">{OPTION_LETTERS[i]}</b>
                <span className="min-w-0 break-words">{option}</span>
                {sending(OPTION_LETTERS[i] ?? option) && <span className="ml-auto flex-none text-xs font-semibold"><Sending /></span>}
              </button>
            ))}
          </div>
        )
      )}
      {!done && !q.t3 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {q.kind === "look" && <CloseButton close="ack" handle={q.handle} disabled={busy} sending={sending("ack")} onClose={() => onDone("ack")} />}
          {q.kind === "look" && !field && <AnswerButton onClick={() => setCustom(true)} disabled={busy} />}
          {q.kind !== "look" && !field && <IconButton tip="Custom answer" disabled={busy} onClick={() => setCustom(true)}>✎</IconButton>}
          <span className="flex-1" />
          <CloseButton close="dismiss" handle={q.handle} disabled={busy} sending={sending("dismiss")} onClose={() => onDone("dismiss")} />
        </div>
      )}
      <SendLine send={pending} at={at} />
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {!q.t3 && <AskingLink link={q.link} />}
        {q.context === null && <ItemLink q={q} />}
      </div>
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
      <div className={`mt-1 break-words rounded border-l-[3px] bg-slate-50 px-2 py-0.5 ${dismissed ? "border-slate-400 text-slate-700" : "border-green-600"}`}>{d.outcome === null ? <><b>Answer:</b> {d.answer}</> : outcomeText(d.outcome, d.handle)}</div>
      {d.reason !== null && <div className="mt-1 break-words rounded border-l-[3px] border-slate-400 bg-slate-50 px-2 py-0.5 text-slate-700"><b>{d.by === "pm" ? "PM's reason:" : "Reason:"}</b> {d.reason}</div>}
      <Undelivered project={d.project} handle={d.handle} why={d.undelivered} retry={d.retry} />
      <div className="mt-1"><Who q={d} /></div>
    </div>
  );
}

/** The panel's content and the answering: what is open; what each send does is kept by request (web/src/sends.ts). `order` is the keys as shown. */
function useAnswering(questions: readonly TaggedQuestion[], order: readonly string[], refresh: () => void) {
  const [opened, setOpened] = useState<string | null>(null);
  const open = (key: string | null) => setOpened(key);
  const [after, setAfter] = useState<After | null>(null);
  const listed = new Set(questions.map(keyOf));
  if (after !== null && !listed.has(after.key)) {
    setAfter(null);
    setOpened(openedAfter(opened, after, listed));
  }
  /** Sends. A recorded one keeps its card, saying "sent", until a read drops it; then the question under it opens. */
  const go = async (q: TaggedQuestion, press: string, label: string, text?: string) => {
    const key = keyOf(q);
    // The order as shown when the answer was given: the next question is the one under it.
    if (await submit(q.project, q.handle, press, label, refresh, text)) {
      setAfter({ key, next: nextAfter(order, key) });
    }
  };
  const send = (q: TaggedQuestion, text: string) => {
    const letter = OPTION_LETTERS.indexOf(text as (typeof OPTION_LETTERS)[number]);
    const option = letter >= 0 ? q.options[letter] : undefined;
    return option !== undefined ? go(q, text, `${text} · ${option}`) : go(q, "text", text.trim(), text);
  };
  const close = (q: TaggedQuestion, how: "ack" | "dismiss") => go(q, how, how === "ack" ? "Acknowledge" : "Dismiss");
  return { opened, open, send, close };
}

type Answering = ReturnType<typeof useAnswering>;

/** The requests as the panel shows them, top to bottom: the keys, for "the next one opens after an answer". */
const shownOrder = (g: { readonly pinned: readonly TaggedQuestion[]; readonly groups: readonly QuestionGroup<TaggedQuestion>[] }): string[] =>
  [...g.pinned, ...g.groups.flatMap((x) => (x.children.length > 0 ? x.children.flatMap((c) => c.items) : x.items))].map(keyOf);

function GroupHeader({ g, level, open, onToggle }: { g: QuestionGroup<TaggedQuestion>; level: 1 | 2; open: boolean; onToggle: () => void }) {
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

function List({ a, grouped, decided, filtered, idle, clear }: { a: Answering; grouped: ReturnType<typeof groupQuestions<TaggedQuestion>>; decided: readonly TaggedDecided[]; filtered: boolean; idle: boolean; clear: () => void }) {
  const [decidedOpen, setDecidedOpen] = useState(false);
  const [shown, setShown] = useState(CLOSED_PAGE);
  const [shut, setShut] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) => setShut((now) => (now.has(key) ? new Set([...now].filter((k) => k !== key)) : new Set([...now, key])));
  // Each question acts in its own project (Merge reads it from the context).
  const item = (q: TaggedQuestion, pinned: boolean) => (
    <ProjectContext key={keyOf(q)} value={q.project}>
      {a.opened === keyOf(q) ? <Opened q={q} onSend={(text) => void a.send(q, text)} onClose={() => a.open(null)} onDone={(how) => void a.close(q, how)} /> : <Line q={q} pinned={pinned} onOpen={() => a.open(keyOf(q))} />}
    </ProjectContext>
  );
  const section = (g: QuestionGroup<TaggedQuestion>, level: 1 | 2) => (
    <div key={g.key} className={level === 2 ? "ml-2.5" : ""}>
      <GroupHeader g={g} level={level} open={!shut.has(g.key)} onToggle={() => toggle(g.key)} />
      {!shut.has(g.key) && (g.children.length > 0 ? g.children.map((c) => section(c, 2)) : <div className={level === 2 ? "ml-2.5" : ""}>{g.items.map((q) => item(q, false))}</div>)}
    </div>
  );
  // A filter naming a braid with no open request already has its own line (Controls): no second "nothing matches".
  const empty = grouped.pinned.length === 0 && grouped.groups.length === 0 && !(filtered && idle);
  return (
    <>
      {empty && (
        <p className="mx-0.5 mt-3 text-xs text-slate-500">
          {filtered ? "No open request matches." : "No open questions."}
          {filtered && <button type="button" onClick={clear} className="ml-2 cursor-pointer border-0 bg-transparent p-0 text-blue-700 hover:underline">Clear all</button>}
        </p>
      )}
      {grouped.pinned.length > 0 && (
        <div className="mb-1 rounded-lg border border-red-200 bg-red-50 px-1.5 pb-0.5 pt-1">
          <div className="flex items-center gap-1.5 px-0.5 pb-1 text-xs font-bold text-red-800">
            <span aria-hidden>📌</span> Pinned: escalated and T3
            <span className="ml-auto text-[11.5px] font-normal text-slate-500"><b className="mr-1 rounded-full bg-white px-1.5 text-slate-800">{grouped.pinned.length}</b></span>
          </div>
          {grouped.pinned.map((q) => item(q, true))}
        </div>
      )}
      {grouped.groups.map((g) => section(g, 1))}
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

/**
 * The panel: open (624 px, scrolling by itself while the lanes scroll) or collapsed to a rail with the open count (FYIs
 * left out) and an escalation mark. On a phone it is the Requests tab (`phone`), with no rail and no collapsing.
 */
export function QuestionsPanel({ questions, decided, open, setOpen, refresh, phone }: { questions: readonly TaggedQuestion[]; decided: readonly TaggedDecided[]; open: boolean; setOpen: (open: boolean) => void; refresh: () => void; phone: boolean }) {
  const control = useQuestionView(questions);
  const shown = filterQuestions(questions, control.view.filter);
  const grouped = groupQuestions(shown, control.by);
  const a = useAnswering(shown, shownOrder(grouped), refresh);
  const open_ = splitQuestions(questions).ranked;
  const count = shownCount(questions, control.view.filter);
  const escalated = open_.filter((q) => q.rank === "escalated").length;
  const tip = `${count} request${count === 1 ? "" : "s"}${escalated > 0 ? ` · ${escalated} escalated to you` : ""}`;
  return (
    <>
      {!open && (
        <aside aria-label="Questions" className="flex w-14 flex-none flex-col items-center gap-1.5 self-stretch border-l border-slate-200 bg-white py-3 max-md:hidden">
          <IconButton tip="Open the Questions panel" onClick={() => setOpen(true)}>«</IconButton>
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <button type="button" aria-label={tip} onClick={() => setOpen(true)} className="relative mt-1.5 flex size-9 cursor-pointer items-center justify-center rounded-lg border border-amber-400 bg-amber-100 hover:border-blue-600">
                <span aria-hidden>❓</span>
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">{count}</span>
              </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content side="left" sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">{tip}</Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
          {escalated > 0 && (
            <button type="button" aria-label={`${escalated} escalated to you`} title={`${escalated} escalated to you`} onClick={() => setOpen(true)} className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-red-600 bg-red-50 font-extrabold text-red-600">!</button>
          )}
        </aside>
      )}
      <div className={`flex-none self-stretch border-l border-slate-200 bg-white max-md:border-l-0 max-md:bg-transparent ${open ? "" : "md:hidden"} ${phone ? "" : "max-md:hidden"}`}>
        <aside aria-label="Questions" className="w-[39rem] p-3 text-[13px] md:sticky md:top-0 md:max-h-screen md:overflow-y-auto max-md:w-full">
          {/* On a phone the Requests tab names it. */}
          <div className="flex items-center gap-2 max-md:hidden">
            <span aria-hidden>❓</span>
            <b className="text-[15px]">Questions</b>
            <span className="text-xs text-slate-500">{count}</span>
            <span className="flex-1" />
            <span className="max-md:hidden"><IconButton tip="Collapse the Questions panel" onClick={() => setOpen(false)}>»</IconButton></span>
          </div>
          <Controls control={control} questions={questions} shown={count} />
          <List a={a} grouped={grouped} decided={decided} filtered={isFiltered(control.view.filter)} idle={idleBraids(questions, control.view.filter).length > 0} clear={control.clear} />
        </aside>
      </div>
    </>
  );
}
