// The Questions panel's rows that are no question (0205/C, src/board/rows.ts): a merge with no request for it, a T3 wait, an alarm
// that is the user's, a weekly limit and a silent PM; and the alarms still with an agent.
import { useState, type ReactNode } from "react";
import type { TaggedAgentRow, TaggedRow } from "../../src/board/combined.ts";
import { ownerCode } from "../../src/board/question-list.ts";
import { t3codeUrl } from "../../src/board/marks.ts";
import { postAction } from "./api.ts";
import { ProjectTag } from "./App.tsx";
import { useGuard } from "./waits.ts";

const waitText = (age: string): string => `${age.slice(0, -1)} ${age.endsWith("m") ? "min" : age.slice(-1)}`;

const CHIP_TONE: Readonly<Record<TaggedRow["kind"], string>> = { merge: "bg-green-600", t3: "bg-sky-700", alarm: "bg-red-600", limit: "bg-sky-600", pm: "bg-red-600" };
const EDGE_TONE: Readonly<Record<TaggedRow["kind"], string>> = { merge: "border-l-green-600", t3: "border-l-sky-700", alarm: "border-l-red-600", limit: "border-l-sky-600", pm: "border-l-red-600" };

const BUTTON = "inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-md border bg-white px-2.5 py-0.5 text-xs font-semibold no-underline disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:px-3.5 max-md:text-[13px]";
const BLUE = `${BUTTON} border-blue-600 text-blue-700 hover:bg-blue-50`;
const PLAIN = `${BUTTON} border-slate-300 text-slate-700 hover:border-blue-600`;

/** "Leave it": the row leaves the panel until its fault ends. On the phone a tap on buttons that have just moved is ignored. */
function LeaveButton({ row, refresh }: { row: TaggedRow; refresh: () => void }) {
  const guard = useGuard();
  const [state, setState] = useState<"ready" | "busy" | string>("ready");
  const leave = () => {
    setState("busy");
    postAction("alarm-leave", { project: row.project, name: row.name }).then(
      () => {
        refresh();
        setState("ready");
      },
      (e: unknown) => setState(e instanceof Error ? e.message : "The board couldn't do it"),
    );
  };
  return (
    <span ref={guard.ref} onPointerDown={guard.onPointerDown} className="inline-flex flex-wrap items-center gap-1.5">
      <button type="button" data-leave disabled={state === "busy"} onClick={() => guard.allows() && leave()} className={PLAIN}>
        Leave it
      </button>
      {state !== "ready" && state !== "busy" && <span role="alert" className="text-[11.5px] text-red-700">{state}</span>}
    </span>
  );
}

function Buttons({ row, refresh }: { row: TaggedRow; refresh: () => void }) {
  const app = row.link === null ? null : t3codeUrl(row.link);
  const thread = app === null ? null : <a href={app} className={row.kind === "merge" ? PLAIN : BLUE}>Open thread</a>;
  const pr = row.pr?.url == null ? null : <a href={row.pr.url} target="_blank" rel="noreferrer" className={row.kind === "merge" ? PLAIN : BLUE}>Open PR</a>;
  const list: ReactNode[] = row.kind === "merge" ? [pr, thread] : row.kind === "limit" ? [] : row.kind === "alarm" ? [thread, pr, row.leave.length > 0 ? <LeaveButton row={row} refresh={refresh} /> : null] : [thread];
  return list.every((b) => b === null) ? null : <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{list.map((b, i) => <span key={i} className="empty:hidden">{b}</span>)}</div>;
}

/**
 * One row. An alarm is folded until tapped, like a question; the others show what they say on a wide screen and are folded on a
 * phone. `tagged`: the panel shows several projects.
 */
export function RowCard({ row, open, onToggle, refresh, tagged, stale }: { row: TaggedRow; open: boolean; onToggle: () => void; refresh: () => void; tagged: boolean; stale: string | undefined }) {
  // A limit and a silent PM are about no braid: the chip leads and the provider or the programme follows it.
  const lead = row.kind === "limit" || row.kind === "pm";
  const what = row.kind === "pm" ? (row.owner.programme ?? "") : row.kind === "limit" ? row.id : ownerCode({ id: row.id, programme: row.owner.programme, about: { id: row.id, row: null, title: "" } });
  const chip = <span className={`flex-none rounded-full px-1.5 text-[10.5px] font-bold uppercase text-white ${CHIP_TONE[row.kind]}`}>{row.chip}</span>;
  const folds = row.kind === "alarm";
  return (
    <div data-row={row.name} data-row-project={row.project} data-row-kind={row.kind} className={`mb-1 rounded-md border border-l-[3px] border-slate-200 bg-white px-2 py-1 max-md:px-2.5 max-md:py-2 ${EDGE_TONE[row.kind]} ${stale === undefined ? "" : "border-dashed"}`}>
      <div role="button" tabIndex={0} aria-expanded={open} onClick={onToggle} onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle();
        }
      }} className="cursor-pointer">
        <div className="flex items-center gap-1.5">
          {!lead && <span data-owner-code className="flex-none whitespace-nowrap font-mono text-[11px] font-semibold text-slate-700">{what}</span>}
          {chip}
          {lead && <span className="min-w-0 truncate text-[11.5px] text-slate-500">{what}</span>}
          {tagged && <ProjectTag name={row.project} />}
          <span className="ml-auto flex-none whitespace-nowrap text-[11.5px] text-slate-500">
            {row.kind === "t3" ? "" : waitText(row.age)}
            {folds && <span aria-hidden className="ml-1 text-[10px]">{open ? "▴" : "▾"}</span>}
          </span>
        </div>
        <div className="break-words text-[13px] font-semibold">{row.text}</div>
      </div>
      {(!folds || open) && (
        <div className={folds || open ? "" : "max-md:hidden"}>
          <div className="break-words text-xs text-slate-600">{row.detail}</div>
          <Buttons row={row} refresh={refresh} />
        </div>
      )}
      {stale !== undefined && <div data-stale-read className="text-[11.5px] font-semibold text-red-700">⚠ {stale}</div>}
    </div>
  );
}

/** An alarm an agent still has: who was told and what comes next. In no count. */
export function AgentLine({ row, tagged }: { row: TaggedAgentRow; tagged: boolean }) {
  return (
    <div data-with-agent={row.name} className="mb-1 rounded-md border border-slate-200 bg-white px-2 py-1 max-md:px-2.5 max-md:py-2">
      <div className="flex items-center gap-1.5">
        {tagged && <ProjectTag name={row.project} />}
        <span className="min-w-0 break-words text-[13px] font-semibold">{row.text}</span>
      </div>
      <div className="break-words text-[11.5px] text-slate-500">{row.line}</div>
    </div>
  );
}
