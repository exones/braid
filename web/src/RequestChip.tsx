// The count chip a programme card (0166/B) and a braid card (0166/C) show in place of their requests: "❓ 3 · 2 decide · 1 do".
// A click opens the Questions panel filtered to the card's programme or braid (on the phone, the Requests tab); the chip stays
// highlighted while that filter is on.
import { useEffect, useState } from "react";
import { ownerChipSearch } from "../../src/board/filter.ts";
import { chipText } from "../../src/board/question-list.ts";
import { SEARCH_EVENT } from "./QuestionControls.tsx";

/** Fired when a chip is clicked, so the phone shows its Requests tab. */
export const SHOW_REQUESTS_EVENT = "braid-show-requests";

export type ChipOwner = { readonly programme: string } | { readonly braid: string };

const useSearch = (): string => {
  const [search, setSearch] = useState(location.search);
  useEffect(() => {
    const onChange = () => setSearch(location.search);
    addEventListener("popstate", onChange);
    addEventListener(SEARCH_EVENT, onChange);
    return () => {
      removeEventListener("popstate", onChange);
      removeEventListener(SEARCH_EVENT, onChange);
    };
  }, []);
  return search;
};

/** `acts`: the `act` of each open request of the card; nothing renders without one. `owner`: `<project>/<slug>` or `<project>/<number>`. */
export function RequestChip({ acts, owner }: { acts: readonly (string | undefined)[]; owner: ChipOwner }) {
  const search = useSearch();
  const text = chipText(acts);
  if (text === "") {
    return null;
  }
  const target = ownerChipSearch(search, owner);
  const on = target === search;
  const open = () => {
    history.replaceState(null, "", `${location.pathname}${target}${location.hash}`);
    dispatchEvent(new Event(SEARCH_EVENT));
    dispatchEvent(new Event(SHOW_REQUESTS_EVENT));
  };
  return (
    <button
      type="button"
      data-request-chip
      aria-pressed={on}
      title="Open these requests in the Questions panel"
      onClick={open}
      className={`mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-px text-xs font-semibold whitespace-nowrap max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] ${on ? "border-blue-300 bg-blue-50 text-blue-800" : "border-amber-300 bg-amber-50 text-amber-900"}`}
    >
      {text}
    </button>
  );
}
