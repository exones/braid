// The two marks of a card (0205/D): "Waits for you", which opens the panel at what waits, and "Something broke", the quiet way (a red
// bar and red words; grey once the user left it). What they say comes from src/board/signs.ts; this only draws it.
import { useContext } from "react";
import { ownerChipSearch, unhideRowSearch } from "../../src/board/filter.ts";
import { cardSigns, type BrokeSign, type Signs, type WaitsSign } from "../../src/board/signs.ts";
import type { TaggedCard } from "./api.ts";
import { usePhone } from "./Autonomy.tsx";
import { SEARCH_EVENT } from "./QuestionControls.tsx";
import { QuestionsContext, RowsContext, SHOW_REQUESTS_EVENT } from "./RequestChip.tsx";
import { openCard } from "./sends.ts";
import { scrollSelf } from "./waits.ts";

export function useSigns(braid: TaggedCard): Signs {
  const questions = useContext(QuestionsContext);
  const rows = useContext(RowsContext);
  return cardSigns(braid, questions.filter((q) => q.project === braid.project), rows.filter((r) => r.project === braid.project));
}

/** Shows the panel (the phone's Requests tab) with the question or row `code` of `project` open, and the panel's filters in `search`. */
function openInPanel(project: string, code: string, search: string): void {
  if (search !== location.search) {
    history.replaceState(null, "", `${location.pathname}${search}${location.hash}`);
    dispatchEvent(new Event(SEARCH_EVENT));
  }
  dispatchEvent(new Event(SHOW_REQUESTS_EVENT));
  openCard(`${project}/${code}`);
  // A row that is no question doesn't scroll itself as a question's card does: each click brings it into view (0220). In a task
  // of its own, so the panel is drawn, and on the phone after the Requests tab has its old scroll place back.
  setTimeout(() => scrollSelf([...document.querySelectorAll<HTMLElement>("[data-row]")].find((r) => r.dataset["row"] === code && r.dataset["rowProject"] === project) ?? null), 0);
}

export function WaitsMark({ braid, sign }: { braid: TaggedCard; sign: WaitsSign }) {
  return (
    <button
      type="button"
      data-sign="waits"
      title="Open in the Questions panel"
      onClick={(e) => {
        // The mark sits on a card, which opens its details on a click.
        e.stopPropagation();
        openInPanel(braid.project, sign.codes[0] as string, ownerChipSearch(location.search, { braid: `${braid.project}/${braid.id}` }));
      }}
      className="@container mt-1.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-left text-[12.5px] font-semibold text-amber-950 hover:border-amber-500 max-md:min-h-11 max-md:text-[13px]"
    >
      <span><span aria-hidden>❓</span> {sign.text}</span>
      <span aria-hidden className="whitespace-nowrap"><span className="hidden @[15rem]:inline">Open </span>›</span>
    </button>
  );
}

/** The link of an alarm that is the user's: its row in the panel. */
function InPanel({ project, row }: { project: string; row: string }) {
  const phone = usePhone();
  const shown = useContext(RowsContext).find((r) => r.project === project && r.name === row);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openInPanel(project, row, shown === undefined ? location.search : unhideRowSearch(location.search, shown));
      }}
      className="block cursor-pointer text-left text-[11px] text-slate-500 underline decoration-slate-300 hover:text-blue-700 max-md:min-h-11"
    >
      nobody acted · it's in your {phone ? "Requests" : "Questions"} ›
    </button>
  );
}

export function BrokeMarks({ project, signs }: { project: string; signs: readonly BrokeSign[] }) {
  return signs.map((s) => (
    <div key={s.key} data-sign="broke" title={s.detail} className={`mt-1.5 border-l-[3px] py-0.5 pl-2 text-[12.5px] leading-snug ${s.red ? "border-red-600" : "border-slate-400"}`}>
      <b className={s.red ? "text-red-700" : "text-slate-600"}><span aria-hidden>⚠</span> {s.title}</b>
      {s.who !== null && <span className="text-[11px] text-slate-500"> · {s.who}</span>}
      {s.text !== undefined && <span className="block break-words text-[11.5px] text-slate-700">{s.text}</span>}
      {s.line !== null && <small className="block text-[11px] text-slate-500">{s.line}</small>}
      {s.row !== null && <InPanel project={project} row={s.row} />}
    </div>
  ));
}
