// The phone's scroll place (0217). Below `md` the document never scrolls and `.board-page` does (index.css), so the
// address bar stays where it is; from `md` up the area isn't a scroller and its place is always 0.
import { useLayoutEffect } from "react";

const area = (): Element | null => globalThis.document?.querySelector?.(".board-page") ?? null;

/** How far the area is scrolled. The window's own `scrollY` is added by whoever asks for the page's place. */
export const areaTop = (): number => area()?.scrollTop ?? 0;

/** Puts the area at a place kept before; from `md` up there is nothing to move. */
export function setAreaTop(top: number): void {
  const element = area();
  if (element !== null) {
    element.scrollTop = top;
  }
}

/** The Navigation API, as far as it is used; absent in an older browser, where no place is put back. */
interface Navigation {
  readonly currentEntry: { readonly key: string } | null;
  addEventListener(type: "currententrychange", listener: (event: { readonly from: { readonly key: string }; readonly navigationType: string | null }) => void): void;
}

// The browser gives a document its place back on Back and Forward, but not an inner area: the place each history entry
// was left at is kept here, read as the entry changes, before the page is drawn anew.
const places = new Map<string, number>();
let back: number | undefined;
const navigation = (globalThis as { navigation?: Navigation }).navigation;
navigation?.addEventListener("currententrychange", ({ from, navigationType }) => {
  places.set(from.key, areaTop());
  if (navigationType === "traverse") {
    back = places.get(navigation.currentEntry?.key ?? "");
  } else if (navigationType === "push") {
    back = undefined;
  }
});

/** For `App`, with the address's hash: puts the area back where its entry was left, once that page is drawn. */
export function useKeptPlace(hash: string): void {
  useLayoutEffect(() => {
    const element = area();
    if (back !== undefined && element !== null) {
      element.scrollTop = back;
    }
    back = undefined;
  }, [hash]);
}
