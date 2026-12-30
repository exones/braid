// The Outgoing line and its list (docs/board.md, "The Outgoing line"; 0204 mockups, frames 1 to 3): at the bottom left, a bar on a
// phone, only while something is going out. It replaces the lines that stood at the bottom of the window.
import { useEffect, useState } from "react";
import type { TaggedOutgoing } from "../../src/board/combined.ts";
import { entries, lineOf, type Act, type Entry, type Step } from "../../src/board/outgoing-view.ts";
import { closeOutgoing, reload, retryOutgoing, takeBackOutgoing } from "./api.ts";
import { dropSend, isAlive, sendAgain, useSends } from "./sends.ts";
import { isPhone, useGuard, useWaits, waits } from "./waits.ts";

const STEP_TONE: Readonly<Record<Step["state"], string>> = { done: "text-green-700", now: "font-semibold text-blue-700", later: "text-slate-400", failed: "font-semibold text-red-700" };
const ACT_WORDS: Readonly<Record<Act, string>> = { retry: "Retry now", "take-back": "Take back", close: "OK", send: "Send now", drop: "Don't send", ok: "OK" };

export function Row({ e, refresh }: { e: Entry; refresh: () => void }) {
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Send now sends, and comes into the list under the finger: the phone's guard (0215).
  const guard = useGuard();
  const run = async (act: Act) => {
    if (act === "send") {
      if (!guard.allows()) {
        return;
      }
      sendAgain(e.id, refresh);
      return;
    }
    if (act === "drop" || act === "ok") {
      dropSend(e.id);
      return;
    }
    setBusy(true);
    setSaid(null);
    try {
      await (act === "retry" ? retryOutgoing(e.project, e.id) : act === "close" ? closeOutgoing(e.project, e.id) : takeBackOutgoing(e.project, e.id));
    } catch (error) {
      setSaid(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
      reload();
    }
  };
  return (
    <div data-outgoing-entry className="border-t border-slate-200 py-2">
      <div className="flex items-start gap-2">
        <b className="min-w-0 break-words">{e.label}</b>
        <span className="ml-auto flex-none whitespace-nowrap text-xs text-slate-500">{e.age}</span>
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs">
        {e.steps.map((s) => (
          <span key={s.text} className={STEP_TONE[s.state]}>{s.text}</span>
        ))}
      </div>
      {e.error !== null && <div className={`my-1 break-words text-[12.5px] ${e.noted === true ? "text-slate-700" : "text-red-800"}`}>{e.error}</div>}
      {said !== null && <div role="alert" className="my-1 break-words text-[12.5px] font-semibold text-red-800">{said}</div>}
      {e.acts.length > 0 && (
        <div ref={guard.ref} onPointerDown={guard.onPointerDown} className="mt-1.5 flex flex-wrap gap-1.5">
          {e.acts.map((a) => (
            <button key={a} type="button" disabled={busy} onClick={() => void run(a)} className={`cursor-pointer whitespace-nowrap rounded-md border bg-white px-2.5 py-0.5 text-[12.5px] font-semibold disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:px-3.5 max-md:text-sm ${a === "retry" ? "border-red-600 text-red-700" : "border-slate-300 text-slate-800"}`}>
              {ACT_WORDS[a]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function List({ list, title, refresh, close }: { list: readonly Entry[]; title: string; refresh: () => void; close: () => void }) {
  return (
    <div role="dialog" aria-label="Outgoing" className="fixed bottom-14 left-3.5 z-40 max-h-[70vh] w-[500px] max-w-[calc(100vw-28px)] overflow-y-auto rounded-xl border border-slate-400 bg-white p-3.5 text-sm text-slate-900 shadow-2xl max-md:inset-x-0 max-md:bottom-0 max-md:left-0 max-md:w-full max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0">
      <div className="mb-2 flex items-center">
        <b>{title}</b>
        <button type="button" aria-label="Close the list" onClick={close} className="ml-auto cursor-pointer text-slate-500 max-md:min-h-11 max-md:min-w-11">✕</button>
      </div>
      {list.map((e) => (
        <Row key={e.key} e={e} refresh={refresh} />
      ))}
      <div className="border-t border-slate-200 pt-2 text-xs text-slate-500">
        <span className="max-md:hidden">They go out in the order you clicked. </span>You can close this page: the board goes on.
      </div>
    </div>
  );
}

/** A kept click the note asks about. */
export function Asked({ e, refresh }: { e: Entry; refresh: () => void }) {
  // The note comes up by itself, maybe under a finger: the phone's guard (0215).
  const guard = useGuard();
  return (
    <div data-asks className="mt-1">
      <b>{e.label}</b>: {e.error}
      <div ref={guard.ref} onPointerDown={guard.onPointerDown} className="mt-1 flex gap-1.5">
        <button type="button" className="cursor-pointer rounded-md border border-slate-900 bg-slate-900 px-2.5 py-0.5 text-[12.5px] font-semibold text-white max-md:min-h-11 max-md:px-3.5" onClick={() => void (guard.allows() && sendAgain(e.id, refresh))}>{ACT_WORDS.send}</button>
        <button type="button" className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-[12.5px] font-semibold max-md:min-h-11 max-md:px-3.5" onClick={() => dropSend(e.id)}>{ACT_WORDS.drop}</button>
      </div>
    </div>
  );
}

/** The mockup's note while the board doesn't answer: what is kept here; after ten minutes it asks whether to send it. */
function Unsaved({ list, refresh }: { list: readonly Entry[]; refresh: () => void }) {
  const kept = list.filter((e) => e.unsaved && e.asks !== true);
  const asked = list.filter((e) => e.asks === true);
  const first = kept[0];
  return first === undefined && asked.length === 0 ? null : (
    <div role="status" className="fixed inset-x-3 bottom-16 z-30 max-h-[40vh] overflow-y-auto rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[13px] text-amber-950 shadow-lg md:left-3.5 md:right-auto md:w-96">
      {first !== undefined && (
        <div>
          <b>The board doesn't answer.</b> {kept.length === 1 ? `Your click (${first.label}) is` : `Your ${kept.length} clicks are`} kept on this <span className="md:hidden">phone</span>
          <span className="max-md:hidden">computer</span> and {kept.length === 1 ? "goes" : "go"} as soon as the board is back.
        </div>
      )}
      {asked.map((e) => (
        <Asked key={e.key} e={e} refresh={refresh} />
      ))}
    </div>
  );
}

/** A tap that waited and was not sent, because its request was closed elsewhere meanwhile. */
function Stopped() {
  const stopped = useWaits().filter((w) => w.state === "closed");
  return stopped.length === 0 ? null : (
    <div className="fixed inset-x-3 bottom-16 z-40 max-h-[40vh] overflow-y-auto md:left-3.5 md:right-auto md:w-96">
      {stopped.map((w) => (
        <div key={w.key} role="status" className="mt-2 flex items-start gap-2 break-words rounded-lg border border-amber-600 bg-amber-50 px-2.5 py-1.5 text-[12.5px] text-slate-900 shadow-lg">
          <span className="min-w-0 flex-1">
            <b className="font-mono text-[11.5px]">{w.handle}</b> Nothing was sent: {w.why}
          </span>
          <button type="button" aria-label={`Hide the line of ${w.handle}`} onClick={() => waits.dismiss(w.key)} className="cursor-pointer text-slate-500 max-md:min-h-11 max-md:px-2">✕</button>
        </div>
      ))}
    </div>
  );
}

export function Outgoing({ rows, refresh }: { rows: readonly TaggedOutgoing[]; refresh: () => void }) {
  const { sends } = useSends();
  const waiting = useWaits().some((w) => w.state === "waiting");
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const list = entries(rows, sends, isAlive, now, isPhone());
  const line = lineOf(list);
  useEffect(() => {
    if (line === null) {
      setOpen(false);
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [line === null]);
  // While a pick waits, nothing may stand over Send or Change.
  if (waiting) {
    // The bar's room stays, so the card of a waiting pick doesn't move.
    return line === null ? null : <div aria-hidden className="h-14 md:hidden" />;
  }
  return (
    <>
      <Stopped />
      {line !== null && (
        <>
          <div aria-hidden className="h-14 md:hidden" />
          {!open && <Unsaved list={list} refresh={refresh} />}
          {open && <List list={list} title={line.text} refresh={refresh} close={() => setOpen(false)} />}
          <button
            type="button"
            data-outgoing-line
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={`fixed bottom-3.5 left-3.5 z-30 flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1 text-[13px] font-semibold shadow-lg max-md:inset-x-0 max-md:bottom-0 max-md:min-h-13 max-md:rounded-none max-md:border-x-0 max-md:border-b-0 max-md:px-4 max-md:text-sm ${line.red ? "border-red-600 bg-red-600 text-white" : "border-slate-400 bg-white text-slate-900"}`}
          >
            {line.red ? <span aria-hidden>⚠</span> : line.notes === true ? <span aria-hidden>ℹ</span> : <span aria-hidden className="size-3 flex-none animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />}
            {line.text}
            <span className="ml-auto font-normal md:hidden">Show ▴</span>
          </button>
        </>
      )}
    </>
  );
}
