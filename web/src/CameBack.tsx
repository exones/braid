// What came back (docs/board.md, "What comes back"; 0204 mockups, frame 4): the note on a question whose click didn't go out, with the
// answer kept and one button to send it again; and the card of a question somebody else answered first.
import { useState, type ReactNode } from "react";
import { useKept } from "./kept.ts";
import { useGuard } from "./waits.ts";
import type { TaggedDecided, TaggedQuestion } from "../../src/board/combined.ts";
import { span, type CameBack } from "../../src/board/outgoing-view.ts";
import { onceLettered } from "../../src/board/question-list.ts";
import { answerFactsOf, closeOutgoing, reload, retryOutgoing, type Facts } from "./api.ts";
import { dropSend, sendAgain, submit, useSends } from "./sends.ts";
import { CodeChip } from "./App.tsx";
import { KIND_TONE } from "./Questions.tsx";

export const CameMark = ({ already = false }: { already?: boolean }) => <span className={`rounded-full px-1.5 text-[10.5px] font-bold uppercase text-white ${already ? "bg-slate-600" : "bg-red-600"}`}>{already ? "Already answered" : "Came back"}</span>;

const button = "cursor-pointer whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[12.5px] font-semibold disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:px-3.5 max-md:text-sm";
const primary = `${button} border-slate-900 bg-slate-900 text-white`;
const plain = `${button} border-slate-300 bg-white text-slate-800`;

/** An option answer reads `A, keep both`; on a phone its letter alone. */
/** Whether a quoted text ends its own sentence. */
const ends = (text: string): boolean => /[.!?]$/.test(text);

function Words({ words }: { words: string }) {
  const option = /^([A-D])(?:\. | · )(.*)$/s.exec(words);
  if (option === null) {
    return <>“{words}”</>;
  }
  return (
    <>
      “{option[1]}
      <span className="max-md:hidden">, {option[2]}</span>”
    </>
  );
}

/** Removes a click that came back: the board's entry, or the page's own. */
const drop = (came: CameBack): Promise<unknown> => (came.own ? Promise.resolve(dropSend(came.id)) : closeOutgoing(came.project, came.id));

function useRun() {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const run = async (what: () => Promise<unknown>) => {
    setBusy(true);
    setSaid(null);
    try {
      await what();
    } catch (error) {
      setSaid(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
      reload();
    }
  };
  return { busy, said, run };
}

/** The red note on the card. `onElse`: opens the card's own answer field. */
export function BackNote({ came, refresh, onElse }: { came: CameBack; refresh: () => void; onElse?: () => void }) {
  const { busy: running, said, run } = useRun();
  // While a second answer goes, the first can't be sent again.
  const { sends } = useSends();
  const busy = running || sends.some((s) => s.phase === "sending" && s.project === came.project && s.handle === came.handle);
  // On the phone a tap that was on its way when the card appeared must not send (0215).
  const guard = useGuard();
  const what = came.snooze ? "The snooze" : came.close ? `Your ${came.text === "ack" ? "Acknowledge" : "Dismiss"}` : "Your answer";
  // A refusal of the page's own answer is said under the buttons; a snooze has nothing there.
  if (came.kind === "local" && !came.snooze) {
    return null;
  }
  const again = () => (came.own ? Promise.resolve(sendAgain(came.id, refresh)) : retryOutgoing(came.project, came.id));
  return (
    <div data-came-back role="alert" className="my-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-[13px] text-red-900">
      <b>{what} didn't go out.</b> {came.why ?? "It isn't on the record yet."}
      {came.kind === "unrecorded" && " Nothing was sent; the board keeps trying."}
      <div ref={guard.ref} onPointerDown={guard.onPointerDown} className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" disabled={busy} className={primary} onClick={() => void (guard.allows() && run(again))}>
          {came.snooze ? "Try again" : came.close ? (came.text === "ack" ? "Acknowledge again" : "Dismiss again") : <>Send <Words words={came.words} /> again</>}
        </button>
        {!came.snooze && onElse !== undefined && <button type="button" className={`${plain} max-md:hidden`} onClick={onElse}>Answer something else</button>}
        {came.kind !== "unrecorded" && <button type="button" disabled={busy} className={plain} onClick={() => void run(() => drop(came))}>Drop it</button>}
      </div>
      {said !== null && <div className="mt-1 font-semibold">{said}</div>}
    </div>
  );
}

/** "The PM answered 20 s before you: “B, without tax”." with what was yours, or that the user answered twice, and what to do about it. */
function Already({ came, decided, refresh, of }: { came: CameBack; decided: TaggedDecided | undefined; refresh: () => void; of: string | undefined }) {
  const { busy, said, run } = useRun();
  // Kept across a view switch (0218): the facts the user is reading before "Yes, change it".
  const [facts, setFacts] = useKept<Facts | null>(`facts:${came.id}`, null);
  const guard = useGuard();
  const pm = decided?.by === "pm";
  const gap = decided === undefined ? 0 : came.at - Date.parse(decided.at);
  const theirs = decided === undefined ? null : (decided.outcome ?? onceLettered(decided.answer));
  // The first one was the user's too (0222): the same person twice, so no "yours" and "theirs".
  const twice = decided?.by === "user";
  const letter = /^[a-d]$/i.test(came.text) ? came.text.toUpperCase() : null;
  const short = letter ?? (came.text.length > 30 ? `${came.text.slice(0, 30).trimEnd()}…` : came.text);
  const change = async () => setFacts((await answerFactsOf(came.project, came.handle)).facts);
  const confirm = (at: string) => {
    return submit(came.project, came.handle, letter ?? "text", letter === null ? came.text : came.words, refresh, came.text, undefined, { change: at, ...(of === undefined ? {} : { of }) });
  };
  return (
    <div data-came-back role="alert" className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[13px] text-amber-950">
      {theirs === null ? (
        <b>{came.why}</b>
      ) : twice ? (
        <>
          <b>You answered this twice.</b> On the record: “{theirs}”; the agent works with it. Your press here was <Words words={came.words} />.
        </>
      ) : (
        <>
          <b>
            The PM answered {span(Math.abs(gap))} {gap >= 0 ? "before you" : "after you"}: “{theirs}”{ends(theirs) ? "" : "."}
          </b>{" "}
          {!came.close && <>Yours was <Words words={came.words} />{ends(came.words) ? "" : "."} </>}The agent works with the PM's.
        </>
      )}
      {facts !== null && (
        <ul className="mt-1.5 list-disc pl-5 text-[12.5px]">
          {facts.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      <div ref={guard.ref} onPointerDown={guard.onPointerDown} className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" disabled={busy} className={facts === null ? primary : plain} onClick={() => void run(() => drop(came))}>
          {pm ? "Keep the PM's" : twice ? "Keep the recorded one" : came.close ? "OK" : "Keep theirs"}
        </button>
        {!came.close && !came.snooze && (
          <button type="button" disabled={busy} className={facts === null ? plain : primary} onClick={() => void ((facts === null || guard.allows()) && run(() => (facts === null ? change() : confirm(facts.closed.at))))}>
            {facts !== null ? "Yes, change it" : twice ? `Use “${short}” instead` : "Change it to mine"}
          </button>
        )}
      </div>
      {said !== null && <div className="mt-1 font-semibold">{said}</div>}
    </div>
  );
}

/** A click that came back without an open question under it: somebody else was first, or a programme's snooze. */
export function AlreadyCard({ came, question, decided, refresh }: { came: CameBack; question?: TaggedQuestion; decided: readonly TaggedDecided[]; refresh: () => void }): ReactNode {
  const closed = decided.find((d) => d.project === came.project && (d.handle === came.handle || d.code === came.handle));
  const text = question?.text ?? closed?.text;
  const already = came.kind === "already";
  const act = question?.act ?? closed?.act;
  return (
    <div data-question={came.handle} className={`mb-2 rounded-xl border bg-white px-4 py-3.5 shadow-md ${already ? "border-blue-600" : "border-red-600"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <CodeChip code={question?.handle ?? closed?.handle ?? came.handle} />
        {act !== undefined && <span className={`rounded-full px-1.5 text-[10.5px] font-bold uppercase text-white ${KIND_TONE[act] ?? "bg-slate-500"}`}>{act}</span>}
        <CameMark already={already} />
      </div>
      {text !== undefined && <div className="my-2 break-words text-[15.5px] font-semibold leading-snug">{text}</div>}
      {already ? <Already came={came} decided={closed} refresh={refresh} of={question?.id ?? closed?.id} /> : <BackNote came={came.kind === "local" && !came.snooze ? { ...came, kind: "refused" } : came} refresh={refresh} />}
    </div>
  );
}
