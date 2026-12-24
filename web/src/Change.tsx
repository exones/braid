// The change card and the late card (0194/C, frames 2, 5 and 6 of the 0194/A mockups): a closed request takes a new answer.
// What braid knows is read when the card opens, and the options can't be pressed until it is. The same card, red, holds a
// text or an option kept for a question that closed before it arrived: nothing is sent without a tap.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { REOPENS_LINE, UNDO_LINE, arrivedAs, factRows, fieldHint, keptTitle, lateBanner, lateRows, refusedUnsent, thenLine, type FactRow } from "../../src/board/change.ts";
import type { AnswerFacts } from "../../src/board/answerfacts.ts";
import { ANSWER_MAX, factsOfAnswer } from "./api.ts";
import { Sending, useRequestSend } from "./Close.tsx";
import { CodeChip } from "./App.tsx";
import { discardText, dropRecorded, dropSend, keepText, noteOf, refuseText, submit, unsentOf, type Kept } from "./sends.ts";

const LETTERS = ["A", "B", "C", "D"] as const;
const TONE: Readonly<Record<NonNullable<FactRow["tone"]>, string>> = { ok: "text-green-800", warn: "text-amber-800", bad: "font-semibold text-red-800" };

/** The request the card is about, as the panel knows it. */
export interface Subject {
  readonly id: string;
  readonly text: string;
  readonly who: string;
  readonly options: readonly string[];
}

type Read = { readonly state: "loading" } | { readonly state: "ready"; readonly facts: AnswerFacts } | { readonly state: "failed"; readonly message: string };

export function ChangeCard({ project, handle, subject, late, refresh, onClose }: { project: string; handle: string; subject: Subject; late: boolean; refresh: () => void; onClose: () => void }) {
  const kept: Kept | undefined = unsentOf(project, handle);
  const { send: pending, at } = useRequestSend(project, handle);
  const sending = at === "sending" || at === "still";
  const [read, setRead] = useState<Read>({ state: "loading" });
  const [again, setAgain] = useState(0);
  // Why the latest send failed, when more was typed since and the kept text can't carry it.
  const [said, setSaid] = useState<string | null>(null);
  const [typed, setTyped] = useState(kept !== undefined && !kept.option ? kept.send : "");
  // Read when the card opens, not at each refresh of the board; a send of this page under way is waited for first.
  useEffect(() => {
    if (sending) {
      return;
    }
    let live = true;
    factsOfAnswer(project, handle).then(
      (r) => live && setRead({ state: "ready", facts: r.facts }),
      (e: unknown) => live && setRead({ state: "failed", message: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, [project, handle, again, sending]);
  const facts = read.state === "ready" ? read.facts : null;
  // The record shows this very text as the user's answer: it arrived, though no reply did.
  const arrived = !sending && facts !== null && kept !== undefined && (late || kept.refused !== undefined) && arrivedAs(kept, facts);
  useEffect(() => {
    if (arrived) {
      discardText(project, handle);
    }
  }, [arrived, project, handle]);
  // Whether the card is still there when a send comes back.
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  // Not closed after all (it went to the PM, or its project's read failed): no card, and the text stays kept.
  if ((late && arrived) || (late && read.state === "failed" && / is still open\b/.test(read.message))) {
    return null;
  }
  const now = new Date();
  const keep = (value: string, label: string, option: boolean, editing = false) => keepText({ project, handle, send: value, label, option, text: subject.text, options: subject.options, question: kept?.question ?? null, change: kept === undefined ? !late : kept.change === true, ...(editing ? { editing } : {}) });
  const press = async (value: string, label: string, option: boolean) => {
    if (facts === null || sending || value.trim() === "") {
      return;
    }
    setSaid(null);
    keep(value, label, option);
    const going = unsentOf(project, handle);
    const over = facts.closed.at;
    // Closed once recorded, unless more was typed meanwhile; a card closed meanwhile closes no other.
    const done = () => {
      if (shown.current && unsentOf(project, handle) === undefined) {
        onClose();
      }
    };
    if (await submit(project, handle, option ? value : "text", label, refresh, option ? undefined : value, over)) {
      done();
      return;
    }
    const after = await factsOfAnswer(project, handle).catch(() => null);
    const note = noteOf(project, handle);
    const refused = going === undefined ? undefined : refusedUnsent(going, note, after?.facts ?? null, over, new Date());
    // Said in this card, not in the bottom line too; a card closed meanwhile leaves the line there.
    if (shown.current || refused === null) {
      dropSend({ project, handle });
    }
    if (after !== null && shown.current) {
      setRead({ state: "ready", facts: after.facts });
    }
    if (refused === null) {
      dropRecorded(project, handle, going?.send);
      done();
      return;
    }
    if (going !== undefined && refused?.refused !== undefined) {
      refuseText(project, handle, going.send, refused.refused);
      setSaid(unsentOf(project, handle)?.send === going.send ? null : refused.refused);
    }
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void press(typed, typed.trim(), false);
  };
  const pressed = late && kept?.option === true ? kept : null;
  const rows = facts === null ? [] : late ? lateRows(facts, subject.id, now) : factRows(facts, subject.id, now);
  const then = facts === null ? null : thenLine(facts);
  const showThen = facts !== null && facts.had && (!late || rows.length > 0);
  const banner = kept?.refused ?? said;
  const lead = facts !== null && late ? lateBanner(facts, banner !== null || (pending !== null && at !== null), now) : null;
  const after = facts !== null && (facts.outcome !== null || facts.closed.event !== "answered");
  return (
    <div data-change-card={handle} className={`mb-2 rounded-xl border bg-white px-4 py-3.5 shadow-md ${late ? "border-red-600" : "border-blue-600"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <CodeChip code={handle} />
        <span className={`rounded-full px-2 text-[11px] font-semibold ${late ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-600"}`}>{late ? "closed" : after ? "Answer after all" : "Change the answer"}</span>
        <span className="flex-1" />
        {!late && (
          <button type="button" aria-label="Close" title="Close, leaving the answer as it is" onClick={onClose} className="flex size-7 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white hover:border-blue-600 max-md:size-11">
            ▴
          </button>
        )}
      </div>
      <div className="mt-1 text-[11.5px] text-slate-500">{subject.who}</div>
      <div className="my-2 break-words text-[15px] font-semibold leading-snug">{subject.text}</div>
      {lead !== null && (
        <div className="my-2 rounded-md border-l-[3px] border-red-600 bg-red-50 px-2.5 py-1.5 text-[12.5px] text-red-900">
          <b>{lead.lead}</b> {lead.text}
        </div>
      )}
      {banner !== null && (
        <div role="alert" className="my-2 break-words rounded-md border-l-[3px] border-red-600 bg-red-50 px-2.5 py-1.5 text-[12.5px] text-red-900">
          <b>Not {late ? "sent" : "changed"}:</b> {banner}
        </div>
      )}
      {read.state === "loading" && <div role="status" className="my-2 text-xs text-slate-500">{sending ? <Sending /> : "Reading what braid knows…"}</div>}
      {read.state === "failed" && (
        <div role="alert" className="my-2 break-words text-xs text-red-800">
          {read.message}{" "}
          <button type="button" onClick={() => { setRead({ state: "loading" }); setAgain(again + 1); }} className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-0.5 text-slate-700 max-md:min-h-11">
            Try again
          </button>
        </div>
      )}
      {(rows.length > 0 || showThen) && (
        <dl data-facts className="my-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12.5px]">
          {rows.map((r, i) => (
            <div key={i} className="flex gap-2 py-px">
              <dt className="w-16 flex-none font-semibold text-slate-500">{r.label}</dt>
              <dd className={`min-w-0 break-words ${r.tone === null ? "" : TONE[r.tone]}`}>{r.text}</dd>
            </div>
          ))}
          {facts?.reopens === true && <div className="mt-1.5 border-t border-slate-200 pt-1">{REOPENS_LINE}</div>}
          {showThen && then !== null && (
            <div className="mt-1.5 border-t border-slate-200 pt-1 font-semibold">
              {UNDO_LINE}
              <span className="block font-normal">{then}</span>
            </div>
          )}
          {!late && facts !== null && !facts.had && after && facts.outcome !== "acknowledged" && <div className="mt-1.5 border-t border-slate-200 pt-1">It gets this as a normal answer.</div>}
        </dl>
      )}
      {late && <div className="text-xs text-slate-500">{keptTitle(pressed !== null, banner !== null || (pending !== null && at !== null))}</div>}
      {pressed !== null ? (
        <div className="mt-1.5 flex w-full items-baseline gap-2.5 rounded-lg border border-blue-600 px-3 py-2">
          <b className="rounded border border-slate-400 px-1.5 text-xs">{pressed.send}</b>
          <span className="min-w-0 break-words">{subject.options[LETTERS.indexOf(pressed.send as (typeof LETTERS)[number])] ?? pressed.label}</span>
        </div>
      ) : (
        !late && (
          <div className="flex flex-col gap-1.5">
            {subject.options.map((option, i) => {
              const letter = LETTERS[i] ?? "A";
              const current = facts !== null && facts.outcome === null && facts.closed.event === "answered" && facts.closed.text === `${letter}. ${option}`;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={facts === null || sending || current}
                  onClick={() => void press(letter, `${letter} · ${option}`, true)}
                  className={`flex w-full cursor-pointer items-baseline gap-2.5 rounded-lg border px-3 py-2 text-left disabled:cursor-default max-md:min-h-12 ${current ? "border-dashed border-slate-300 bg-slate-100 text-slate-500" : "border-slate-200 bg-white hover:border-blue-600 disabled:opacity-60"}`}
                >
                  <b className="rounded border border-slate-400 px-1.5 text-xs">{letter}</b>
                  <span className="min-w-0 break-words">{option}</span>
                  {current && <span className="ml-auto flex-none text-[11px] font-bold">✓ {facts.closed.by === "pm" ? "the PM's answer" : "your answer now"}</span>}
                </button>
              );
            })}
          </div>
        )
      )}
      <form onSubmit={pressed === null ? onSubmit : (e) => { e.preventDefault(); void press(pressed.send, pressed.label, true); }} className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
        {pressed === null && (
          <input
            aria-label="The new answer"
            value={typed}
            maxLength={ANSWER_MAX}
            placeholder={fieldHint(subject.options.length, late)}
            onChange={(e) => { setTyped(e.target.value); setSaid(null); keep(e.target.value, e.target.value.trim(), false, late); }}
            className="min-w-0 flex-1 rounded-lg border border-blue-600 bg-white px-2.5 py-1.5 max-md:min-h-11 max-md:basis-full"
          />
        )}
        {late && (
          <button type="button" aria-label="Discard" title="Discard" onClick={() => { discardText(project, handle); onClose(); }} className="flex h-7 min-w-7 cursor-pointer items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 text-[13px] font-semibold hover:border-blue-600 max-md:h-11 max-md:px-3">
            <span aria-hidden>✕</span><span className="md:hidden">Discard</span>
          </button>
        )}
        <button
          type="submit"
          aria-label={late ? "Send it anyway" : "Send"}
          title={late ? "Send it anyway" : "Send"}
          disabled={facts === null || sending || (pressed === null && typed.trim() === "")}
          className="flex h-7 min-w-7 cursor-pointer items-center justify-center gap-1 rounded-md border border-blue-600 bg-blue-600 px-1.5 text-[13px] font-semibold text-white disabled:cursor-default disabled:opacity-50 max-md:h-11 max-md:px-3"
        >
          {sending ? <Sending /> : <><span aria-hidden>➤</span><span className="md:hidden">{late ? "Send it anyway" : "Send"}</span></>}
        </button>
      </form>
    </div>
  );
}
