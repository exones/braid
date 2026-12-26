// Snooze on the page (0183/C, frames 4, 5, 7 and 8 of 0183/A's mockups): the ⏰ menu of a question or a programme, its phone
// sheet, the Snoozed group with "Bring back", and the lines a snoozed or returned question shows. The times are computed here, in
// the user's local time, and sent as ISO times; the server refuses a past one or one over a year away.
import { useRef, useState, type ReactNode } from "react";
import { Dialog, Popover } from "radix-ui";
import { CHOICE_LABEL, SNOOZE_CHOICES, choiceUntil, untilProblem, untilWords, type SnoozeChoice } from "../../src/braids/snooze.ts";
import { snoozedGroups } from "../../src/board/question-list.ts";
import type { TaggedQuestion } from "../../src/board/combined.ts";
import { clickId, reload, snoozeAction } from "./api.ts";

/** What a snooze is of: a question by its handle, or a programme by its slug. */
export type SnoozeTarget = { readonly handle: string } | { readonly programme: string };

/** What the menu says under its choices, by what is snoozed (frame 5). */
export type SnoozeKind = "question" | "programme" | "t3" | "merge";

const NOTE: Readonly<Record<SnoozeKind, string>> = {
  question: "The asker is told it is snoozed until then: no reminders, nudges or escalations; work that needs the answer waits. It comes back by itself, at the top, marked “back from snooze”.",
  programme: "Covers its questions in the list now and any opened later, until then. “Bring back” lifts one question alone. If a question is snoozed too, the later date counts. braid ask and braid forward tell the agent so.",
  t3: "The thread's long-turn mark and its push stop until then.",
  merge: "Its asker is told, like any other. It closes as today when the PR is merged, closed or gets a new head.",
};

const WARN: Readonly<Partial<Record<SnoozeKind, string>>> = {
  t3: "The agent keeps waiting in T3 and gets no message (it can't read one). Snoozing hides the question here; it does not answer it.",
  merge: "The PR stays open; nothing is merged.",
};

/** The kind of menu a question gets. */
export const kindOf = (q: Pick<TaggedQuestion, "t3" | "act">): SnoozeKind => (q.t3 ? "t3" : q.act === "merge" ? "merge" : "question");

/** `2026-12-28` of a local date, for the date field. */
const dayValue = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A quoted label cut to about 30 characters, as the menu's heading has it. */
const cut = (text: string): string => (text.length > 30 ? `${text.slice(0, 28).trimEnd()}…` : text);

/** Sends a snooze or a bring-back; the error shown under it when refused. */
function useSnooze(project: string, target: SnoozeTarget, refresh: () => void, done: () => void) {
  // The choice being saved, shown at once.
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The click whose reply never came: the same choice again is the same click (0204/A). */
  const lost = useRef<{ readonly what: string; readonly id: string } | null>(null);
  const send = async (until: string | null, what = "bring-back") => {
    setSending(what);
    setError(null);
    const id = lost.current?.what === `${what} ${until ?? ""}` ? lost.current.id : clickId();
    lost.current = null;
    try {
      await snoozeAction(project, target, until, id);
      done();
      reload();
    } catch (e) {
      if (e instanceof TypeError) {
        lost.current = { what: `${what} ${until ?? ""}`, id };
      }
      setError(e instanceof Error ? e.message : String(e));
      refresh();
    } finally {
      setSending(null);
    }
  };
  return { sending, error, send };
}

function Menu({ project, target, label, kind, refresh, close, phone }: { project: string; target: SnoozeTarget; label: string; kind: SnoozeKind; refresh: () => void; close: () => void; phone: boolean }) {
  return <MenuBody {...useSnooze(project, target, refresh, close)} label={label} kind={kind} close={close} phone={phone} />;
}

/** The menu's body: the three choices with their days, Pick a date, and what the asker is told (frame 5). `sending`: the choice being saved (`date` for a picked one). */
export function MenuBody({ sending, error, send, label, kind, close, phone }: ReturnType<typeof useSnooze> & { label: string; kind: SnoozeKind; close: () => void; phone: boolean }) {
  const now = new Date();
  const busy = sending !== null;
  const [picking, setPicking] = useState(false);
  const [day, setDay] = useState(dayValue(choiceUntil("next-week", now)));
  const [time, setTime] = useState("09:00");
  const picked = new Date(`${day}T${time}`);
  const problem = untilProblem(picked, now);
  const row = `flex w-full cursor-pointer justify-between gap-3 rounded-md border-0 bg-transparent px-2 text-left hover:bg-blue-50 active:bg-blue-100 disabled:cursor-wait ${phone ? "min-h-[52px] items-center border-b border-slate-200 text-[15px]" : "items-baseline py-1.5 text-[13px]"}`;
  return (
    <div data-snooze-menu className="text-slate-800">
      <div className="mb-1.5 px-2 text-xs text-slate-500">Snooze “{cut(label)}” until…</div>
      {SNOOZE_CHOICES.map((c: SnoozeChoice) => (
        <button key={c} type="button" disabled={busy} className={`${row} ${sending === c ? "bg-blue-100 font-semibold" : "disabled:opacity-50"}`} onClick={() => void send(choiceUntil(c, now).toISOString(), c)}>
          <span>{CHOICE_LABEL[c]}</span>
          <span className="text-xs text-slate-500">{sending === c ? "Snoozing…" : untilWords(choiceUntil(c, now).toISOString())}</span>
        </button>
      ))}
      <button type="button" disabled={busy} aria-expanded={picking} className={`${row} disabled:opacity-50`} onClick={() => setPicking(!picking)}>
        <span>Pick a date…</span>
        <span className="text-xs text-slate-500">date and time</span>
      </button>
      {picking && (
        <form
          className="mt-1 flex flex-wrap items-center gap-1.5 px-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (problem === null) {
              void send(picked.toISOString(), "date");
            }
          }}
        >
          <input aria-label="Day" type="date" value={day} min={dayValue(now)} onChange={(e) => setDay(e.target.value)} className="rounded border border-slate-300 px-1.5 py-0.5 text-xs max-md:min-h-11" />
          <input aria-label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded border border-slate-300 px-1.5 py-0.5 text-xs max-md:min-h-11" />
          <button type="submit" disabled={busy || problem !== null} className="cursor-pointer rounded border border-blue-600 bg-white px-2 py-0.5 text-xs font-semibold text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 max-md:min-h-11 active:bg-blue-100">{sending === "date" ? "Snoozing…" : "Snooze"}</button>
          {problem !== null && <span className="text-[11.5px] text-red-700">Not a snooze's end: {problem}</span>}
        </form>
      )}
      <p className="mt-2 rounded bg-slate-100 px-2 py-1 text-[11.5px] text-slate-600">{NOTE[kind]}</p>
      {WARN[kind] !== undefined && <p className="mt-1 rounded bg-amber-50 px-2 py-1 text-[11.5px] font-semibold text-amber-900">{WARN[kind]}</p>}
      {error !== null && <p role="alert" className="mt-1 text-[11.5px] text-red-700">{error}</p>}
      {phone && (
        <button type="button" onClick={close} className="mt-3 min-h-11 w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-[15px]">Cancel</button>
      )}
    </div>
  );
}

/**
 * The ⏰ button and its menu (frame 5). On the desktop a popover beside the button; on a phone (`phone`) a full-width "Snooze…"
 * button that opens a bottom sheet with the same choices (frame 8).
 */
export function SnoozeButton({ project, target, label, kind, refresh, phone = false }: { project: string; target: SnoozeTarget; label: string; kind: SnoozeKind; refresh: () => void; phone?: boolean }) {
  const [open, setOpen] = useState(false);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  if (phone) {
    return (
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <button type="button" onClick={stop} className="mt-2 flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-violet-600 bg-white text-[14px] font-semibold text-violet-700">
            <span aria-hidden>⏰</span> Snooze…
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
          <Dialog.Content aria-describedby={undefined} onClick={stop} className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-white p-4 shadow-xl">
            <Dialog.Title className="sr-only">Snooze</Dialog.Title>
            <Menu project={project} target={target} label={label} kind={kind} refresh={refresh} close={() => setOpen(false)} phone />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" aria-label="Snooze" title="Snooze" data-snooze onClick={stop} className="flex size-6 flex-none cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-[12px] hover:border-violet-600">
          <span aria-hidden>⏰</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="end" sideOffset={4} collisionPadding={8} onClick={stop} className="z-50 w-[300px] rounded-lg border border-slate-300 bg-white p-2 shadow-xl">
          <Menu project={project} target={target} label={label} kind={kind} refresh={refresh} close={() => setOpen(false)} phone={false} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** "Bring back": lifts a question's snooze, or a programme's (decision 13: on a question covered by its programme's, that question alone). */
export function BringBack({ project, target, refresh }: { project: string; target: SnoozeTarget; refresh: () => void }) {
  return <BringBackButton {...useSnooze(project, target, refresh, () => undefined)} />;
}

export function BringBackButton({ sending, error, send }: ReturnType<typeof useSnooze>) {
  return (
    <span className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <button type="button" data-bring-back disabled={sending !== null} onClick={() => void send(null)} className="cursor-pointer rounded border border-violet-600 bg-white px-2 py-0.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 active:bg-violet-100 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
        {sending === null ? "Bring back" : "Bringing back…"}
      </button>
      {error !== null && <span role="alert" className="text-[11.5px] text-red-700">{error}</span>}
    </span>
  );
}

/** The day a snooze was set, short: `Mon 21 Dec`. */
const dayOf = (iso: string): string => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");

/** A snoozed question's line (frame 4): until when, and whose snooze; with "Bring back". */
export function SnoozedLine({ q, refresh }: { q: TaggedQuestion; refresh: () => void }) {
  const s = q.snoozed;
  if (s == null) {
    return null;
  }
  return (
    <div data-snoozed className="ml-4 mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-violet-800">
      <span>{s.by === "programme" ? <><b>Covered by the programme's snooze</b> · until {untilWords(s.until)}</> : <><b>Until {untilWords(s.until)}</b> · you snoozed it {dayOf(s.at)}</>}</span>
      <BringBack project={q.project} target={{ handle: q.handle }} refresh={refresh} />
    </div>
  );
}

/** The "back from snooze" mark of a question whose snooze ended by its time (decision 12). */
export const BackMark = () => <span data-back className="flex-none whitespace-nowrap rounded bg-blue-600 px-1.5 text-[11px] font-semibold text-white">↺ back from snooze</span>;

/**
 * The folded Snoozed group (frame 4): out of the count; the questions snoozed by themselves, then each snoozed programme as one line
 * with its own "Bring back" and the questions it covers under it. Each row is drawn by `item`.
 */
export function SnoozedGroup({ list, open, onToggle, item, refresh, fold }: { list: readonly TaggedQuestion[]; open: boolean; onToggle: () => void; item: (q: TaggedQuestion) => ReactNode; refresh: () => void; fold: (open: boolean, onClick: () => void, children: ReactNode) => ReactNode }) {
  if (list.length === 0) {
    return null;
  }
  const { own, programmes } = snoozedGroups(list);
  return (
    <div data-snoozed-group>
      {fold(open, onToggle, <>Snoozed <span className="font-normal normal-case tracking-normal">until a day you chose</span><span className="ml-auto rounded-full bg-white px-1.5 text-slate-800">{list.length}</span></>)}
      {open && (
        <>
          <p className="mx-0.5 mb-1.5 text-[11.5px] text-slate-500">Out of the count, the cards and the phone pushes until the day shown; the asker is told.</p>
          {own.map(item)}
          {programmes.map((p) => (
            <div key={p.key} data-snoozed-programme={p.programme} className="mt-2">
              <div className="flex flex-wrap items-center gap-1.5 px-0.5 text-[12.5px]">
                <span aria-hidden>🧭</span>
                <span>programme <b>{p.programme}</b> snoozed until <b>{untilWords(p.until)}</b></span>
                <span className="flex-1" />
                <BringBack project={p.project} target={{ programme: p.programme }} refresh={refresh} />
              </div>
              <p className="mx-0.5 mb-1 text-[11.5px] text-slate-500">Covers its {p.items.length} question{p.items.length === 1 ? "" : "s"} now and any opened later. “Bring back” on a question below lifts that one only.</p>
              {p.items.map(item)}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
