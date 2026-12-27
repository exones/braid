// Acknowledge and Dismiss (docs/board.md, "Acknowledge and Dismiss"; the 0084/C mockups): one click closes a request
// without an answer, with words on the button and no confirmation. Acknowledge is for an FYI only. Also what
// every send shows while it goes (docs/board.md, "While it sends"): the pressed button, then the line under it.
import { createContext, useContext, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { goneLine, mayPress, sendKey, sentWord, type Closed, type Send } from "../../src/board/sends.ts";
import type { TaggedOutgoing } from "../../src/board/combined.ts";
import { closeOutgoing, retryWake } from "./api.ts";
import { backWords, dropSend, submit, useSends } from "./sends.ts";
import { isPhone, scrollSelf, takeBack, tapOf, useGuard, useSecondsLeft, useWait, useWaits, waits } from "./waits.ts";
import type { Wait } from "../../src/board/tap.ts";

/** Reads the board again after an action; the app provides it. */
export const RefreshContext = createContext<() => void>(() => {});

/** The request's send, if any, and what its buttons may do. */
export function useRequestSend(project: string, handle: string) {
  const { sends, stage } = useSends();
  const send = sends.find((s) => sendKey(s.project, s.handle) === sendKey(project, handle)) ?? null;
  const at = send === null ? null : stage(send);
  return {
    send,
    at,
    /** Buttons are disabled while it sends, and gone once it is recorded or the request is closed. */
    disabled: !mayPress(at),
    done: at === "sent" || at === "closed",
    /** Whether this button is the one under way. */
    sending: (press: string): boolean => (at === "sending" || at === "still") && send?.press === press,
  };
}

/** A pressed button's words while its send goes. */
export function Sending() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="size-3 flex-none animate-spin rounded-full border-2 border-current border-t-transparent" />
      Sending…
    </span>
  );
}

/** What became of a request's send, in words under its buttons; nothing without one. */
export function SendLine({ send, at }: { send: Send | null; at: ReturnType<typeof useRequestSend>["at"] }) {
  const line = useRef<HTMLDivElement>(null);
  const before = useRef(at);
  // When the reply comes, the buttons above go and the line moves: keep it on screen.
  useEffect(() => {
    if ((before.current === "sending" || before.current === "still") && (at === "sent" || at === "failed" || at === "closed")) {
      scrollSelf(line.current);
    }
    before.current = at;
  }, [at]);
  if (send === null || at === null) {
    return null;
  }
  const tone = at === "failed" || at === "unconfirmed" ? "border-red-600 bg-red-50 text-red-900" : at === "sent" || at === "closed" ? "border-green-600 bg-green-50 text-slate-900" : "border-blue-600 bg-blue-50 text-slate-900";
  return (
    <div ref={line} role={at === "failed" ? "alert" : "status"} className={`mt-1.5 basis-full break-words rounded-md border-l-[3px] px-2 py-1 text-left text-[12.5px] font-normal ${tone}`}>
      {at === "sending" && <>Sending “{send.label}”…</>}
      {at === "still" && <>Sending “{send.label}”… still sending (the record is being written)</>}
      {at === "sent" && <>✓ {send.label} — {sentWord(send)}{send.note !== null && <span className="block">{send.note}</span>}</>}
      {at === "closed" && <>{send.note}</>}
      {at === "failed" && <>Not sent: {send.note}</>}
      {at === "unconfirmed" && <>“{send.label}” isn't confirmed: the record doesn't show it. Press again if it is still wanted.</>}
    </div>
  );
}

/**
 * The lines of sends whose request left the open list: who closed it and with what, as the record has it (`closed`, by
 * `project/handle`). Pinned to the bottom of the window, so they show wherever the page is scrolled and in either phone
 * view; they go by themselves after a while, or with ✕.
 */
export function SendNotices({ closed, back = [] }: { closed: ReadonlyMap<string, Closed>; back?: readonly TaggedOutgoing[] }) {
  const { sends } = useSends();
  const taps = useWaits();
  const stopped = taps.filter((w) => w.state === "closed");
  const gone = sends.filter((s) => s.gone !== null);
  // A line at the bottom must not cover a Take back.
  if ((gone.length === 0 && stopped.length === 0 && back.length === 0) || taps.some((w) => w.state === "waiting")) {
    return null;
  }
  return (
    <div className="fixed inset-x-3 bottom-3 z-40 max-h-[40vh] overflow-y-auto md:left-auto md:w-96">
      {stopped.map((w) => (
        <div key={w.key} role="status" className="mt-2 flex items-start gap-2 break-words rounded-lg border border-amber-600 bg-amber-50 px-2.5 py-1.5 text-[12.5px] text-slate-900 shadow-lg">
          <span className="min-w-0 flex-1">
            <b className="font-mono text-[11.5px]">{w.handle}</b> Nothing was sent: {w.why}
          </span>
          <button type="button" aria-label={`Hide the line of ${w.handle}`} onClick={() => waits.dismiss(w.key)} className="cursor-pointer text-slate-500 max-md:min-h-11 max-md:px-2">✕</button>
        </div>
      ))}
      {back.map((o) => (
        <div key={`${o.project} ${o.id}`} role="status" data-back-click className="mt-2 flex items-start gap-2 break-words rounded-lg border border-red-600 bg-red-50 px-2.5 py-1.5 text-[12.5px] text-slate-900 shadow-lg">
          <span className="min-w-0 flex-1">
            <b>{o.label}</b>: {o.unread === true ? o.error : backWords(o)}
          </span>
          {o.state === "refused" && <button type="button" aria-label={`Close the line of ${o.label}`} onClick={() => void closeOutgoing(o.project, o.id).catch(() => undefined)} className="cursor-pointer text-slate-500 max-md:min-h-11 max-md:px-2">✕</button>}
        </div>
      ))}
      {gone.map((s) => (
        <div key={sendKey(s.project, s.handle)} role="status" className="mt-2 flex items-start gap-2 break-words rounded-lg border border-green-600 bg-green-50 px-2.5 py-1.5 text-[12.5px] text-slate-900 shadow-lg">
          <span className="min-w-0 flex-1">
            <b className="font-mono text-[11.5px]">{s.handle}</b> {goneLine(s, closed.get(sendKey(s.project, s.handle)))}
            {s.phase === "sent" && s.note !== null && <span className="block text-slate-500">{s.note}</span>}
          </span>
          <button type="button" aria-label={`Hide the line of ${s.handle}`} onClick={() => dropSend(s)} className="cursor-pointer text-slate-500 max-md:min-h-11 max-md:px-2">✕</button>
        </div>
      ))}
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

export function CloseButton({ close, disabled, sending = false, onClose, handle }: { close: "ack" | "dismiss"; disabled: boolean; sending?: boolean; onClose: (event: MouseEvent<HTMLElement>) => void; handle: string }) {
  const ack = close === "ack";
  return (
    <button
      type="button"
      disabled={disabled}
      title={ack ? "Close as seen; nobody is woken" : "Close without an answer; the asking thread is told"}
      aria-label={sending ? `Sending ${handle}` : `${ack ? "Acknowledge" : "Dismiss"} ${handle}`}
      onClick={(e) => {
        e.stopPropagation();
        onClose(e);
      }}
      className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold hover:border-blue-600 disabled:cursor-wait max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] ${sending ? "" : "disabled:opacity-60"} ${ack ? "border-green-600 bg-green-50 text-slate-900" : "border-slate-200 bg-white text-slate-700"}`}
    >
      {sending ? <Sending /> : <><span aria-hidden>{ack ? "✓" : "⊘"}</span> {ack ? "Acknowledge" : "Dismiss"}</>}
    </button>
  );
}

/** The buttons of a request in a card's need box: Acknowledge on a look, Dismiss on any; what a send does shows under them. */
export function CardActions({ project, handle, look, children }: { project: string; handle: string; look: boolean; children?: ReactNode }) {
  const refresh = useContext(RefreshContext);
  const { send, at, disabled, done, sending } = useRequestSend(project, handle);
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
      {!done && look && <CloseButton close="ack" handle={handle} disabled={disabled} sending={sending("ack")} onClose={(e) => press("ack", e)} />}
      {!done && <CloseButton close="dismiss" handle={handle} disabled={disabled} sending={sending("dismiss")} onClose={(e) => press("dismiss", e)} />}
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
          {busy ? <Sending /> : "↻ Retry"}
        </button>
      )}
      {said !== null && <span role="status" className="ml-1.5 font-normal text-slate-700">{said}</span>}
    </div>
  );
}