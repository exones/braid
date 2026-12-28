// The phone's scroll place (0217). Below `md` the document never scrolls and `.board-page` does (index.css), so the
// address bar stays where it is; from `md` up the area isn't a scroller and its place is always 0.
import { useLayoutEffect } from "react";
import { metricsRoute, parseHash } from "../../src/board/route.ts";

const area = (): Element | null => globalThis.document?.querySelector?.(".board-page") ?? null;

/** How far the area is scrolled. The window's own `scrollY` is added by whoever asks for the page's place. */
export const areaTop = (): number => area()?.scrollTop ?? 0;

/** Whether the address shows another page in place of the board. */
const away = (url: string): boolean => {
  const hash = new URL(url).hash;
  return parseHash(hash).inbox || metricsRoute(hash) !== null;
};

// The browser gives a document its place back on Back, but not an inner area: the board's is kept while the inbox or
// the metrics stand in its place, read before the page is drawn anew.
let boardAt = 0;
globalThis.addEventListener?.("hashchange", (event) => {
  const { oldURL, newURL } = event as HashChangeEvent;
  if (!away(oldURL) && away(newURL)) {
    boardAt = areaTop();
  }
});

/** For `App`: puts the board's place back once it is shown again. */
export function useBoardPlace(elsewhere: boolean): void {
  useLayoutEffect(() => {
    const element = area();
    if (!elsewhere && element !== null) {
      element.scrollTop = boardAt;
    }
  }, [elsewhere]);
}
