// The phone's picked answers that wait for Send (src/board/tap.ts): one list, kept outside the cards, so a refresh or
// another card doesn't end a wait; it is only in memory, so a page that is closed or reloaded loses it and sends nothing.
// Also what a tap records, and whether a tap counts (the buttons must not have just moved).
import { useCallback, useEffect, useRef, useSyncExternalStore, type MouseEvent } from "react";
import { closedWords, createGuard, createWaits, sendKey, type Tap, type Wait } from "../../src/board/tap.ts";
import type { AllBoard } from "../../src/board/combined.ts";
import { tapBack } from "./api.ts";
import { areaTop } from "./pageScroll.ts";

/** Below `md`: the phone layout. */
export const isPhone = (): boolean => globalThis.matchMedia?.("(max-width: 767px)").matches === true;

export const waits = createWaits({
  later: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});

export const useWaits = (): readonly Wait[] => useSyncExternalStore(waits.subscribe, waits.list, waits.list);

export function useWait(project: string, handle: string): Wait | null {
  const key = sendKey(project, handle);
  return useWaits().find((w) => w.key === key) ?? null;
}

/** Stops the waits whose request a good read no longer has as open. A project that couldn't be read says nothing. */
export function useSettleWaits(data: AllBoard | null): void {
  const taps = useWaits();
  useEffect(() => {
    if (data === null) {
      return;
    }
    const read = new Set(data.projects.flatMap((p) => (p.failure === null && p.readAt !== null ? [p.name] : [])));
    const open = new Set(data.questions.map((q) => sendKey(q.project, q.handle)));
    const decided = new Map(data.decided.map((d) => [sendKey(d.project, d.handle), d]));
    waits.settle((w) => (!read.has(w.project) || open.has(w.key) ? null : closedWords(decided.get(w.key))));
  }, [data, taps]);
}

let shownAt: number | null = null;
globalThis.document?.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden") {
    shownAt = performance.now();
  }
});
globalThis.addEventListener?.("pageshow", (event) => {
  if ((event as PageTransitionEvent).persisted) {
    shownAt = performance.now();
  }
});

/** The page's scroll place: the window's, plus on the phone the inner area's (0217). */
const scrolled = (): number => window.scrollY + areaTop();

/** The numbers of a phone tap, all from the click itself; undefined off the phone, and never in the way of the answer. */
export function tapOf(event: MouseEvent<HTMLElement>, button: string, of?: string): Tap | undefined {
  try {
    // `detail` 0: Enter or the keyboard's "Go" made this click, so there is no tap whose place could be recorded.
    if (!isPhone() || event.detail === 0) {
      return undefined;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const view = window.visualViewport;
    const open = performance.now();
    return {
      button,
      ...(of === undefined ? {} : { of }),
      pageX: event.pageX,
      pageY: event.pageY + areaTop(),
      screenX: event.screenX,
      screenY: event.screenY,
      top: box.top,
      height: box.height,
      inner: window.innerHeight,
      ...(view ? { vv: view.height, vvTop: view.offsetTop } : {}),
      scrollY: scrolled(),
      openMs: open,
      ...(shownAt === null ? {} : { shownMs: open - shownAt }),
    };
  } catch {
    return undefined;
  }
}

/** Change: the wait ends with nothing sent, and the board's log gets the tap's numbers. */
export function takeBack(wait: Wait, event: MouseEvent<HTMLElement>): void {
  waits.takeBack(wait.key);
  const tap = tapOf(event, "take-back", wait.press);
  if (tap !== undefined) {
    void tapBack(wait.project, wait.handle, tap).catch(() => undefined);
  }
}

/** When the page last scrolled by itself: the buttons then moved on the screen without the user. */
let scrolledItself = -Infinity;

/** `scrollIntoView({ block: "nearest" })`, noted when it moved the page. */
export function scrollSelf(element: Element | null): void {
  const before = scrolled();
  void element?.scrollIntoView({ block: "nearest" });
  if (scrolled() !== before) {
    scrolledItself = Date.now();
  }
}

/** The groups of buttons on the page, each looked at ten times a second while there is one. */
const watched = new Set<() => void>();
let looking: ReturnType<typeof setInterval> | undefined;
function watch(look: () => void): () => void {
  watched.add(look);
  looking ??= setInterval(() => watched.forEach((each) => each()), 100);
  return () => {
    watched.delete(look);
    if (watched.size === 0) {
      clearInterval(looking);
      looking = undefined;
    }
  };
}

/**
 * For a group of buttons that send: put `ref` and `onPointerDown` on it, and ask `allows()` in a click. On the phone a
 * tap is ignored when the finger went down within 400 ms of the buttons moving without the user scrolling, or before a move.
 */
export function useGuard(): { ref: (element: HTMLElement | null) => (() => void) | undefined; onPointerDown: (event?: { readonly timeStamp: number }) => void; allows: () => boolean } {
  const held = useRef<{ guard: ReturnType<typeof createGuard>; place: () => number } | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    if (element === null || !isPhone()) {
      return undefined;
    }
    const guard = createGuard(() => Date.now());
    // The place in the page, which the user's own scroll leaves as it is.
    const place = () => element.getBoundingClientRect().top + scrolled();
    held.current = { guard, place };
    guard.see(place());
    const stop = watch(() => guard.see(place()));
    // The element is in the page before it is on the screen, by much when a whole view is drawn anew: after the next frame.
    let painted: ReturnType<typeof setTimeout> | undefined;
    const frame = globalThis.requestAnimationFrame?.(() => (painted = setTimeout(() => guard.shown(), 0)));
    return () => {
      if (frame !== undefined) {
        globalThis.cancelAnimationFrame?.(frame);
      }
      clearTimeout(painted);
      stop();
      held.current = null;
    };
  }, []);
  return {
    ref,
    // The event's own time: on a busy page this runs long after the finger went down.
    onPointerDown: (event) => held.current?.guard.down(held.current.place(), Date.now() - (event === undefined ? 0 : Math.max(0, performance.now() - event.timeStamp))),
    allows: () => held.current === null || held.current.guard.allows(held.current.place(), scrolledItself),
  };
}
