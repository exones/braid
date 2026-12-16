// Hold and Go on a braid's card and a programme's card (0086/E, frames 4 and 5 of 0086/A's mockups): an icon-only Hold (⏸) with a
// small form (a reason is required, what it waits for is optional), the Holding box while the threads answer, and Go (▶) with one
// confirmation. The server records and sends (src/board/holding.ts); the page reads the board again after each.
import { toast } from "./Lanes.tsx";
import { useContext, useState, type ReactNode } from "react";
import { Dialog, Tooltip } from "radix-ui";
import type { Holding, HoldingThread } from "../../src/board/pause.ts";
import { postAction } from "./api.ts";
import { RefreshContext } from "./Close.tsx";

const BUTTON = "flex size-6 items-center justify-center gap-1.5 rounded-md border max-md:size-auto max-md:min-h-11 max-md:min-w-11 max-md:px-4 max-md:text-sm max-md:font-semibold";
const SKY = "cursor-pointer border-sky-600 bg-sky-600 text-white hover:bg-sky-700";
const PLAIN = "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-600";

export const PauseIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6" y="4.5" width="4" height="15" rx="1" />
    <rect x="14" y="4.5" width="4" height="15" rx="1" />
  </svg>
);
export const PlayIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 4.5v15l13-7.5z" />
  </svg>
);

/** The small 24 px icon button with its words in the tooltip (and its label on a phone). */
export function IconButton({ tip, tone, children, label }: { tip: string; tone: string; children: ReactNode; label: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <Dialog.Trigger asChild>
          <button type="button" aria-label={tip} onClick={(e) => e.stopPropagation()} className={`${BUTTON} ${tone}`}>
            {children}
            <span className="md:hidden">{label}</span>
          </button>
        </Dialog.Trigger>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={4} className="z-[60] rounded bg-slate-800 px-2 py-1 text-xs text-white">{tip}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function Shell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
      <Dialog.Content onClick={(e) => e.stopPropagation()} className="fixed left-1/2 top-1/2 z-50 w-[460px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xl">
        <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
        <Dialog.Description className="mb-3 text-slate-500">{sub}</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export const Alert = ({ children }: { children: ReactNode }) => <p role="alert" className="mt-3 rounded-md border-l-[3px] border-red-600 bg-red-50 px-2.5 py-1.5 text-[13px] text-red-900">{children}</p>;

/**
 * Hold (⏸): the form, then `hold` with `{ project, ...body, words, waitsFor }`. `tip` is the tooltip ("Hold: stop this braid's
 * threads"), `title` and `sub` the form's head.
 */
export function HoldButton({ project, tip, title, sub, body }: { project: string; tip: string; title: string; sub: string; body: object }) {
  const refresh = useContext(RefreshContext);
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [waits, setWaits] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hold = async () => {
    if (busy) {
      return;
    }
    if (words.trim() === "") {
      setError("Give a reason: the threads are told it.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await postAction("hold", { project, ...body, words, ...(waits.trim() === "" ? {} : { waitsFor: waits }) });
      setOpen(false);
      setWords("");
      setWaits("");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <IconButton tip={tip} tone={PLAIN} label="Hold"><PauseIcon /></IconButton>
      <Shell title={title} sub={sub}>
        <label className="mt-1 block text-xs font-semibold" htmlFor="hold-words">Reason (required)</label>
        <input id="hold-words" autoFocus value={words} maxLength={500} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void hold(); }} className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-blue-600 focus:outline-none max-md:min-h-11" placeholder="e.g. Freeze for the T3 restart: nothing may write" />
        <label className="mt-2.5 block text-xs font-semibold" htmlFor="hold-waits">Waits for (optional)</label>
        <input id="hold-waits" value={waits} maxLength={500} onChange={(e) => setWaits(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void hold(); }} className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-blue-600 focus:outline-none max-md:min-h-11" placeholder="e.g. the T3 restart, the pricing call" />
        {error !== null && <Alert>{error}</Alert>}
        <div className="mt-4 flex justify-end gap-2">
          <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11">Cancel</Dialog.Close>
          <button type="button" disabled={busy} onClick={() => void hold()} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
            <PauseIcon /> {busy ? "Holding…" : "Hold"}
          </button>
        </div>
      </Shell>
    </Dialog.Root>
  );
}

/** What the server's Go answered: who was told and whose send failed. */
interface GoReply {
  readonly text?: string;
  readonly told?: readonly { item: string; kind: string }[];
  readonly failed?: readonly { item: string; kind: string; reason: string }[];
  readonly limits?: readonly string[];
  readonly stillHeld?: readonly string[];
}

/** A Go just sent, per card (`project/id` or `project/programme`): kept in the page until a thread of it works again (frame 4f). */
export interface GoSent {
  readonly at: number;
  readonly told: number;
  readonly failed: readonly string[];
  readonly limits: readonly string[];
  /** Braids another hold keeps held. */
  readonly stillHeld: readonly string[];
}
const goSent = new Map<string, GoSent>();
/** How long "Go sent" stays at most when no thread starts working. */
const GO_SENT_MS = 15 * 60_000;
/** How long a Go with failed sends stays on the card. */
const GO_FAILED_MS = 60 * 60_000;

export function goSentOf(key: string, working: boolean): GoSent | null {
  const g = goSent.get(key);
  if (g === undefined) {
    return null;
  }
  // A Go whose sends failed stays until it is old: a failed send is never hidden by a thread that works again.
  if ((working && g.failed.length === 0) || Date.now() - g.at > (g.failed.length === 0 ? GO_SENT_MS : GO_FAILED_MS)) {
    goSent.delete(key);
    return null;
  }
  return g;
}

const who = (t: { item: string; kind: string }): string => (t.kind === "pm" ? "the PM" : `${t.item} ${t.kind}`);

/**
 * Go (▶): one confirmation, then `go` with `{ project, ...body }`. `alt`: a second Go the dialog offers (a braid held with its
 * programme: the programme's Go). A send that failed keeps the dialog open and names who wasn't told.
 */
export function GoButton({ project, sentKey, tip, title, sub, rows, body, alt }: { project: string; sentKey: string; tip: string; title: string; sub: string; rows: readonly (readonly [string, ReactNode])[]; body: object; alt?: { readonly label: string; readonly body: object; readonly key: string } }) {
  const refresh = useContext(RefreshContext);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<GoReply["failed"] | null>(null);
  const go = async (b: object, key: string) => {
    setBusy(true);
    setError(null);
    try {
      const out = await postAction<GoReply>("go", { project, ...b });
      if (out.text !== undefined && out.text !== "") {
        toast(out.text);
      }
      goSent.set(key, { at: Date.now(), told: out.told?.length ?? 0, failed: (out.failed ?? []).map(who), limits: out.limits ?? [], stillHeld: out.stillHeld ?? [] });
      refresh();
      if ((out.failed ?? []).length > 0) {
        setFailed(out.failed ?? []);
      } else {
        setOpen(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); setFailed(null); }}>
      <IconButton tip={tip} tone={SKY} label="Go"><PlayIcon /></IconButton>
      <Shell title={title} sub={sub}>
        <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate-500">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {error !== null && <Alert>{error}</Alert>}
        {failed != null && (
          <Alert>
            Released, but not told: {failed.map((f) => `${who(f)} (${f.reason})`).join(", ")}. Tell them by hand from their threads.
          </Alert>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Dialog.Close className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11">{failed != null ? "Close" : "Cancel"}</Dialog.Close>
          {failed == null && alt !== undefined && (
            <button type="button" disabled={busy} onClick={() => void go(alt.body, alt.key)} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-white px-3 py-1 font-semibold text-sky-800 hover:bg-sky-50 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
              <PlayIcon /> {alt.label}
            </button>
          )}
          {failed == null && (
            <button type="button" disabled={busy} onClick={() => void go(body, sentKey)} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60 max-md:min-h-11">
              <PlayIcon /> {busy ? "Sending…" : "Go"}
            </button>
          )}
        </div>
      </Shell>
    </Dialog.Root>
  );
}

export function ThreadLink({ t }: { t: HoldingThread }) {
  const name = t.kind === "pm" ? "PM" : `${t.item} ${t.kind}`;
  return t.link === null ? (
    <span className="mr-1 inline-block rounded border border-slate-200 bg-white px-1.5 text-[11.5px] text-slate-700">{name}</span>
  ) : (
    <a href={t.link} onClick={(e) => e.stopPropagation()} className="mr-1 inline-block rounded border border-slate-200 bg-white px-1.5 text-[11.5px] whitespace-nowrap text-blue-700 no-underline hover:underline max-md:min-h-11 max-md:pt-3">↗ {name}</a>
  );
}

/** Minutes since `iso`, as the card's small line says it. */
const ago = (iso: string): string => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return min < 1 ? "just now" : `${min} min ago`;
};

/**
 * The Holding box (frame 4c): how many of the told threads answered `Held:`, the ones still working with their links, and the ones
 * the board couldn't tell. Nothing once every thread answered and every send went (the held box says "3 of 3 answered").
 */
export function HoldingBox({ holding }: { holding: Holding }) {
  if (holding.fromPlan) {
    return null;
  }
  if (holding.sent === null) {
    return (
      <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-1.5 py-1 text-[12.5px] leading-snug text-amber-900">
        <b>Holding:</b> not sent yet
        <small className="mt-px block text-[11px] text-slate-500">no thread told yet: the acting board tells them at a refresh that reads T3</small>
      </div>
    );
  }
  const open = holding.still.length > 0 || holding.untold.length > 0;
  if (!open) {
    return null;
  }
  return (
    <div className="mt-1.5 rounded-md border-l-[3px] border-amber-500 bg-amber-50 px-1.5 py-1 text-[12.5px] leading-snug text-amber-900">
      <b>Holding:</b> {holding.answered} of {holding.total} thread{holding.total === 1 ? "" : "s"} answered Held
      {holding.still.length > 0 && (
        <div className="mt-0.5">
          Still working: {holding.still.map((t) => <ThreadLink key={t.thread} t={t} />)}
        </div>
      )}
      {holding.untold.length > 0 && (
        <div className="mt-0.5">
          Not told (send failed, tried again at each refresh): {holding.untold.map((t) => <ThreadLink key={t.thread} t={t} />)}
        </div>
      )}
      <small className="mt-px block text-[11px] text-slate-500">
        sent {ago(holding.sent)}{holding.counting ? " · a busy thread answers at its next turn" : ""}
      </small>
    </div>
  );
}

/** "Go sent" (frame 4f): on the card until a thread of it works again. */
export function GoSentLine({ sent }: { sent: GoSent }) {
  const at = new Date(sent.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={`mt-1.5 rounded-md border-l-[3px] px-1.5 py-1 text-[12.5px] leading-snug ${sent.failed.length > 0 ? "border-amber-500 bg-amber-50 text-amber-900" : "border-sky-600 bg-sky-50 text-sky-900"}`}>
      <b>Go sent</b> at {at} to {sent.told} thread{sent.told === 1 ? "" : "s"}
      {sent.failed.length > 0 && <div>Not told: {sent.failed.join(", ")}: tell them from their threads</div>}
      {sent.stillHeld.length > 0 && <div>Still held by another hold: {sent.stillHeld.join(", ")}</div>}
      {sent.limits.length > 0 && <div>Still paused for {sent.limits.join(", ")} until its resume</div>}
      <small className="mt-px block text-[11px] text-slate-500">{sent.failed.length > 0 ? "the line stays an hour" : "the line goes when a thread starts working"}</small>
    </div>
  );
}
