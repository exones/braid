// Acknowledge and Dismiss (docs/board.md, "Acknowledge and Dismiss"; the 0084/C mockups): one click closes a request
// without an answer, with words on the button and no confirmation. The click leaves at once (0204/B); only what was refused
// or can't reach the board says so under the buttons.
import { createContext, useContext, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { mayPress, sendKey, type Send } from "../../src/board/sends.ts";
import { retryWake } from "./api.ts";
import { stageNow, submit, useSends } from "./sends.ts";
import { isPhone, scrollSelf, takeBack, tapOf, useGuard, useSecondsLeft, useWait, waits } from "./waits.ts";
import type { Wait } from "../../src/board/tap.ts";

/** Reads the board again after an action; the app provides it. */
export const RefreshContext = createContext<() => void>(() => {});

/** The request's send, if any, and what its buttons may do. */
export function useRequestSend(project: string, handle: string) {
  const { sends } = useSends();
  const send = sends.findLast((s) => s.press !== "snooze" && sendKey(s.project, s.handle) === sendKey(project, handle)) ?? null;
  const at = send === null ? null : stageNow(send);
  return {
    send,
    at,
    /** Buttons are disabled while it is on its way, and gone once it is saved or the request is closed. */
    disabled: !mayPress(at),
    done: at === "sent" || at === "closed" || at === "kept" || (at === "sending" && send?.again !== true),
  };
}

/** What became of a request's send, in words under its buttons: only what still keeps the card there. */
export function SendLine({ send, at }: { send: Send | null; at: ReturnType<typeof useRequestSend>["at"] }) {
  const line = useRef<HTMLDivElement>(null);
  const before = useRef(at);
  // When a refusal comes, the buttons above change and the line moves: keep it on screen.
  useEffect(() => {
    if (before.current === "sending" && (at === "failed" || at === "closed")) {
      scrollSelf(line.current);
    }
    before.current = at;
  }, [at]);
  if (send === null || at === null || at === "sent" || (at === "sending" && send.again !== true)) {
    return null;
  }
  const tone = at === "failed" || at === "kept" ? "border-red-600 bg-red-50 text-red-900" : at === "closed" ? "border-green-600 bg-green-50 text-slate-900" : "border-blue-600 bg-blue-50 text-slate-900";
  return (
    <div ref={line} role={at === "failed" ? "alert" : "status"} className={`mt-1.5 basis-full break-words rounded-md border-l-[3px] px-2 py-1 text-left text-[12.5px] font-normal ${tone}`}>
      {at === "sending" && <>Being sent: “{send.label}”</>}
      {at === "closed" && <>{send.note}</>}
      {at === "failed" && <>Not sent: {send.note}</>}
      {at === "kept" && <>“{send.label}” isn't saved yet: it is kept here and goes when the board answers.</>}
    </div>
  );
}

/**
 * A phone tap that may still be taken back: what will go out, the time left and Take back. The whole card takes back, well
 * below the visible button, so a tap that lands too low still does.
 */
export function WaitCard({ wait, onTakeBack }: { wait: Wait; onTakeBack?: () => void }) {
  const left = useSecondsLeft(wait.due);
  const card = useRef<HTMLButtonElement>(null);
  useEffect(() => scrollSelf(card.current), []);
  return (
    <button
      ref={card}
      type="button"
      data-waiting={wait.handle}
      onClick={(e) => {
        e.stopPropagation();
        takeBack(wait, e);
        onTakeBack?.();
      }}
      className="mb-2 flex w-full cursor-pointer flex-col items-center rounded-xl border-2 border-blue-600 bg-blue-50 px-4 pt-3 pb-[88px] text-center text-slate-900 shadow-md"
    >
      <span className="font-mono text-[11.5px] text-slate-500">{wait.handle}</span>
      <span role="status" className="my-1.5 line-clamp-4 break-words text-[22px] font-bold leading-snug">{wait.label}</span>
      <span className="text-[15px] text-slate-600">sends in {left} s</span>
      <span className="mt-3 flex min-h-14 w-full items-center justify-center rounded-lg border-2 border-slate-800 bg-white text-[19px] font-bold">Take back</span>
    </button>
  );
}

/** After a Take back, on the card that shows its answers again. */
export const TakenBack = () => <div role="status" data-taken-back className="my-1.5 rounded-md border-l-[3px] border-slate-500 bg-slate-100 px-2 py-1 text-[13px] font-semibold text-slate-800">Taken back: nothing was sent.</div>;

export function CloseButton({ close, disabled, onClose, handle }: { close: "ack" | "dismiss"; disabled: boolean; onClose: (event: MouseEvent<HTMLElement>) => void; handle: string }) {
  const ack = close === "ack";
  return (
    <button
      type="button"
      disabled={disabled}
      title={ack ? "Close as seen; nobody is woken" : "Close without an answer; the asking thread is told"}
      aria-label={`${ack ? "Acknowledge" : "Dismiss"} ${handle}`}
      onClick={(e) => {
        e.stopPropagation();
        onClose(e);
      }}
      className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold hover:border-blue-600 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] ${ack ? "border-green-600 bg-green-50 text-slate-900" : "border-slate-200 bg-white text-slate-700"}`}
    >
      <span aria-hidden>{ack ? "✓" : "⊘"}</span> {ack ? "Acknowledge" : "Dismiss"}
    </button>
  );
}

/** The buttons of a request in a card's need box: Acknowledge on a look, Dismiss on any; what a send does shows under them. */
export function CardActions({ project, handle, look, children }: { project: string; handle: string; look: boolean; children?: ReactNode }) {
  const refresh = useContext(RefreshContext);
  const { send, at, disabled, done } = useRequestSend(project, handle);
  const wait = useWait(project, handle);
  const guard = useGuard();
  const press = (close: "ack" | "dismiss", event: MouseEvent<HTMLElement>) => {
    if (!guard.allows()) {
      return;
    }
    const label = close === "ack" ? "Acknowledge" : "Dismiss";
    const tap = tapOf(event, close);
    waits.start({ project, handle, press: close, label, send: (closing) => void submit(project, handle, close, label, refresh, undefined, { tap, closing }) }, isPhone());
  };
  if (wait?.state === "waiting") {
    return (
      <div className="mt-1.5" onClick={(e) => e.stopPropagation()}>
        <WaitCard wait={wait} />
        {children}
      </div>
    );
  }
  return (
    // A click here must not open the card.
    <div ref={guard.ref} onPointerDown={guard.onPointerDown} className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
      {wait?.state === "back" && <div className="basis-full"><TakenBack /></div>}
      {children}
      {!done && look && <CloseButton close="ack" handle={handle} disabled={disabled} onClose={(e) => press("ack", e)} />}
      {!done && <CloseButton close="dismiss" handle={handle} disabled={disabled} onClose={(e) => press("dismiss", e)} />}
      <SendLine send={send} at={at} />
    </div>
  );
}

/** "answer not delivered" on a decided request, with Retry when its wake can be sent again; what Retry did shows beside it. */
export function Undelivered({ project, handle, why, retry }: { project: string; handle: string; why: string | null; retry: boolean }) {
  const refresh = useContext(RefreshContext);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  if (why === null) {
    return null;
  }
  const press = async () => {
    setBusy(true);
    setSaid(null);
    try {
      const reply = await retryWake(project, handle);
      setSaid(reply.woken === false ? `Not sent: ${reply.wake ?? "unknown"}` : "Sent");
    } catch (e) {
      setSaid(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      refresh();
    }
  };
  return (
    <div className="mt-1 break-words text-xs font-semibold text-red-800" onClick={(e) => e.stopPropagation()}>
      ⚠ answer not delivered: {why}
      {retry && (
        <button type="button" disabled={busy} aria-label={`Retry the wake of ${handle}`} onClick={() => void press()} className="ml-1.5 cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-0.5 text-slate-700 hover:border-blue-600 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:px-3.5">
          {busy ? "Retrying…" : "↻ Retry"}
        </button>
      )}
      {said !== null && <span role="status" className="ml-1.5 font-normal text-slate-700">{said}</span>}
    </div>
  );
}