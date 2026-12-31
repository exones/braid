// The count chip a programme card (0166/B) and a braid card (0166/C) show in place of their requests: "❓ 3 · 2 decide · 1 do".
// It counts from the board's open requests, picked as the panel's filter picks them, so it always agrees with the panel it opens.
// A click opens the Questions panel filtered to the card's programme or braid (on the phone, the Requests tab); the chip stays
// highlighted while the panel is filtered to it.
import { createContext, useContext, useEffect, useState } from "react";
import type { TaggedQuestion, TaggedRow } from "../../src/board/combined.ts";
import { ownerChipSearch, viewHasOwner } from "../../src/board/filter.ts";
import { chipText, isActive, ownerQuestions } from "../../src/board/question-list.ts";
import { SEARCH_EVENT } from "./QuestionControls.tsx";

/** Fired when a chip is clicked, so the phone shows its Requests tab. */
export const SHOW_REQUESTS_EVENT = "braid-show-requests";
/** A click on a card opened `<project>/<code>` in the panel: the panel unfolds its groups and scrolls to it. */
export const SHOW_CARD_EVENT = "braid-show-card";

/** The open requests the page shows (the same list the Questions panel gets); provided once above the cards. */
export const QuestionsContext = createContext<readonly TaggedQuestion[]>([]);

/** The panel's rows that are no question (0205/C), every project's; provided once above the cards, beside the questions. */
export const RowsContext = createContext<readonly TaggedRow[]>([]);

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

/** `owner`: `{ programme: "<project>/<slug>" }` or `{ braid: "<project>/<number>" }`. Nothing renders when the owner has no open request, or `emptyText` when given. */
export function RequestChip({ owner, emptyText }: { owner: ChipOwner; emptyText?: string }) {
  const search = useSearch();
  const questions = useContext(QuestionsContext);
  const rows = useContext(RowsContext);
  // A programme's chip is its part of the panel's count (0205/D), so its rows count too; a braid's card shows its rows as marks.
  const mine = ownerQuestions<TaggedQuestion | TaggedRow>("programme" in owner ? [...questions, ...rows] : questions, owner);
  // A braid card's chip still counts its Not active questions (0183/B, decision 9), and says so when all of them are.
  const counted = chipText(mine.map((q) => q.act));
  const text = mine.length > 0 && !(mine as Parameters<typeof isActive>[0][]).some(isActive) ? `❓ ${mine.length} · not active` : "programme" in owner ? counted.replace(/^❓ (\d+)/, "❓ $1 for you") : counted;
  if (text === "") {
    return emptyText === undefined ? null : <div className="mt-1.5 text-xs text-slate-500">{emptyText}</div>;
  }
  const target = ownerChipSearch(search, owner);
  const on = viewHasOwner(search, owner);
  const open = (e: { stopPropagation(): void }) => {
    // The chip sits on a braid card, which opens its details on a click.
    e.stopPropagation();
    history.replaceState(null, "", `${location.pathname}${target}${location.hash}`);
    dispatchEvent(new Event(SEARCH_EVENT));
    dispatchEvent(new Event(SHOW_REQUESTS_EVENT));
  };
  return (
    <button
      type="button"
      data-request-chip
      data-target={target}
      aria-pressed={on}
      title="Open these requests in the Questions panel"
      onClick={open}
      className={`mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-px max-w-full text-left text-xs font-semibold max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] ${on ? "border-blue-300 bg-blue-50 text-blue-800" : "border-amber-300 bg-amber-50 text-amber-900"}`}
    >
      {text}
    </button>
  );
}
