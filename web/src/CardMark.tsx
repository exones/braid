// How a card says that a click on it is going out, holds its agents, came back or left a note (0204/C; 0204 mockups, frame 5). What it says is worked
// out in src/board/move-words.ts.
import { createContext, useContext, useState, type ReactNode } from "react";
import type { CardMark } from "../../src/board/move-words.ts";
import { t3codeUrl } from "../../src/board/marks.ts";
import { closeOutgoing, reload, retryOutgoing, takeBackOutgoing } from "./api.ts";
import { dropSend } from "./sends.ts";
import { useGuard } from "./waits.ts";

/** The marks by `<project>/<card>`. */
export const MarksContext = createContext<ReadonlyMap<string, CardMark>>(new Map());
export const useMark = (project: string, card: string): CardMark | undefined => useContext(MarksContext).get(`${project}/${card}`);

/** T3's thread link as the app's address; `t3code://` alone opens the app. */
const openUrl = (link: string): string | null => (link === "t3code://" ? link : t3codeUrl(link));

/** The card's edge: dashed blue while its click is on its way, red when it came back; null: as it is. */
export const markEdge = (mark: CardMark | undefined): string | null => (mark?.kind === "going" && mark.out !== true ? "border-dashed border-blue-600" : mark?.kind === "back" ? "border-red-300" : null);

const TONE: Readonly<Record<CardMark["kind"], string>> = {
  going: "text-blue-700",
  holding: "border-l-[3px] border-sky-600 bg-sky-50 px-1.5 py-1 text-sky-900",
  back: "border border-red-200 bg-red-50 px-1.5 py-1 text-red-900",
  note: "border border-slate-200 bg-slate-50 px-1.5 py-1 text-slate-800",
};

export function MarkLine({ mark, children }: { mark: CardMark | undefined; children?: ReactNode }) {
  // Retry now sends, and comes onto a card under the finger: the phone's guard (0215).
  const guard = useGuard();
  // What the board refused of the last press, said where it was pressed. `live`: the click hadn't ended when it was pressed.
  const [said, setSaid] = useState<{ readonly id: string; readonly live: boolean; readonly words: string } | null>(null);
  if (mark === undefined) {
    return null;
  }
  const over = mark.kind === "note" || (mark.kind === "back" && mark.act === "ok");
  const refusal = said !== null && said.id === mark.id && !(said.live && over) ? said.words : null;
  const run = (what: Promise<unknown>) => {
    setSaid(null);
    void what
      // A TypeError: no reply came.
      .catch((error: unknown) => setSaid({ id: mark.id, live: !over, words: error instanceof TypeError ? "The board can't be reached; press again when it answers." : error instanceof Error ? error.message : String(error) }))
      .finally(reload);
  };
  const press = () => {
    if (mark.act === "retry" && !guard.allows()) {
      return;
    }
    if (mark.own) {
      dropSend(mark.id);
      return;
    }
    run((mark.act === "retry" ? retryOutgoing : closeOutgoing)(mark.project, mark.id));
  };
  const takeBack = () => run(takeBackOutgoing(mark.project, mark.id));
  return (
    <div data-card-mark={mark.kind} role={mark.kind === "back" ? "alert" : "status"} className={`mt-1.5 break-words rounded-md text-[12.5px] leading-snug ${TONE[mark.kind]}`}>
      {mark.kind === "going" && <span aria-hidden className="mr-1.5 inline-block size-2.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent align-[-1px]" />}
      {mark.kind === "holding" && <b>Holding: </b>}
      {mark.text}
      {mark.warning !== undefined && mark.kind !== "note" && <div className="mt-1 border-l-[3px] border-amber-500 bg-amber-50 px-1.5 py-0.5 text-amber-900">{mark.warning}</div>}
      {mark.open !== undefined && openUrl(mark.open) !== null && (
        <div className="mt-1.5">
          <a href={openUrl(mark.open) ?? undefined} onClick={(e) => e.stopPropagation()} className="inline-block rounded-md border border-blue-600 bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-700 no-underline max-md:min-h-11 max-md:px-4 max-md:py-2.5 max-md:text-sm">{mark.open === "t3code://" ? "Open T3" : "Open thread"}</a>
        </div>
      )}
      {children}
      {refusal !== null && <div role="alert" data-card-refusal className="mt-1 font-semibold text-red-800">{refusal}</div>}
      {(mark.act !== null || mark.takeBack === true) && (
        <div ref={guard.ref} onPointerDown={guard.onPointerDown} className="mt-1.5 flex flex-wrap gap-1.5">
          {mark.act !== null && <button type="button" onClick={(e) => { e.stopPropagation(); press(); }} className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-xs text-slate-800 hover:border-blue-600 max-md:min-h-11 max-md:px-4 max-md:text-sm">{mark.act === "ok" ? "OK" : "Retry now"}</button>}
          {mark.takeBack === true && <button type="button" onClick={(e) => { e.stopPropagation(); takeBack(); }} className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-xs text-slate-800 hover:border-blue-600 max-md:min-h-11 max-md:px-4 max-md:text-sm">Take back</button>}
        </div>
      )}
    </div>
  );
}
