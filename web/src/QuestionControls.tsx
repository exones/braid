// The Questions panel's controls (0166/A): the Group by switch, the filter chips and the search box. The view is kept in the
// address (`?qgroup=`, `?qprogramme=` …, src/board/filter.ts); the grouping is also remembered in this browser, the address winning.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { TaggedQuestion } from "../../src/board/combined.ts";
import { parseQuestionView, questionViewSearch, type QuestionView } from "../../src/board/filter.ts";
import { ASKERS, DEFAULT_GROUP, GROUP_BYS, KIND_ORDER, NO_FILTER, braidKey, isFiltered, programmeKey, askerOf, idleBraids, type GroupBy, type QuestionFilter } from "../../src/board/question-list.ts";
import { useRemembered } from "./App.tsx";

/** Fired after the panel writes the address, so the page's other readers of `location.search` read it again. */
export const SEARCH_EVENT = "braid-search";

const GROUP_KEY = "braid-questions-group";

export interface QuestionControl {
  readonly view: QuestionView & { readonly filter: QuestionFilter };
  /** The grouping in effect: the address's, else the remembered one, else owner. */
  readonly by: GroupBy;
  readonly setBy: (by: GroupBy) => void;
  readonly setFilter: (filter: QuestionFilter) => void;
  readonly clear: () => void;
}

/** The panel's view: read from the address (values the board doesn't know are dropped, a braid of a project the board doesn't show too), written back without a history entry. */
export function useQuestionView(questions: readonly TaggedQuestion[], shown: readonly string[]): QuestionControl {
  const [search, setSearch] = useState(location.search);
  const [remembered, remember] = useRemembered(GROUP_KEY, DEFAULT_GROUP);
  useEffect(() => {
    const onChange = () => setSearch(location.search);
    addEventListener("popstate", onChange);
    addEventListener(SEARCH_EVENT, onChange);
    return () => {
      removeEventListener("popstate", onChange);
      removeEventListener(SEARCH_EVENT, onChange);
    };
  }, []);
  const choices = useMemo(
    () => ({
      projects: [...new Set(questions.map((q) => q.project))],
      programmes: [...new Set(questions.flatMap((q) => programmeKey(q) ?? []))],
      braids: [...new Set(questions.flatMap((q) => braidKey(q) ?? []))],
      shown,
    }),
    [questions, shown],
  );
  const view = parseQuestionView(search, choices);
  const by = view.by ?? GROUP_BYS.find((g) => g === remembered) ?? DEFAULT_GROUP;
  const write = (next: QuestionView) => {
    const query = questionViewSearch(location.search, next);
    history.replaceState(null, "", `${location.pathname}${query}${location.hash}`);
    setSearch(query);
    dispatchEvent(new Event(SEARCH_EVENT));
  };
  return {
    view,
    by,
    setBy: (next) => {
      remember(next);
      write({ by: next, filter: view.filter });
    },
    setFilter: (filter) => write({ by: view.by, filter }),
    clear: () => write({ by: view.by, filter: NO_FILTER }),
  };
}

/** A chip that opens a menu of checkboxes; with values chosen it reads `Label: first (+n)` and has its ✕. */
function Chip({ label, options, chosen, onChange }: { label: string; options: readonly { readonly value: string; readonly text: string; readonly count: number }[]; chosen: readonly string[]; onChange: (next: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    const away = (e: MouseEvent) => {
      if (box.current !== null && !box.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    addEventListener("mousedown", away);
    return () => removeEventListener("mousedown", away);
  }, [open]);
  const first = options.find((o) => o.value === chosen[0])?.text ?? chosen[0] ?? "";
  const on = chosen.length > 0;
  return (
    <div ref={box} className="relative">
      <span className={`inline-flex items-center rounded-full border text-xs max-md:text-[12.5px] ${on ? "border-blue-300 bg-blue-50 font-semibold text-blue-800" : "border-slate-200 bg-white text-slate-700"}`}>
        <button type="button" aria-expanded={open} data-chip={label} onClick={() => setOpen(!open)} className="cursor-pointer whitespace-nowrap border-0 bg-transparent px-2.5 py-0.5 max-md:min-h-9 max-md:px-3">
          {on ? `${label}: ${first}${chosen.length > 1 ? ` +${chosen.length - 1}` : ""}` : `${label} ▾`}
        </button>
        {on && (
          <button type="button" aria-label={`Remove the ${label} filter`} onClick={() => onChange([])} className="cursor-pointer border-0 bg-transparent py-0.5 pl-0 pr-2 max-md:min-h-9 max-md:pr-3">
            ✕
          </button>
        )}
      </span>
      {open && (
        <div role="menu" className="absolute left-0 top-full z-30 mt-1 max-h-72 min-w-44 overflow-y-auto rounded-lg border border-slate-300 bg-white p-1 shadow-lg max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:mt-0 max-md:max-h-[60vh] max-md:rounded-b-none max-md:p-3">
          {options.length === 0 && <div className="px-2 py-1 text-xs text-slate-500">Nothing to choose</div>}
          {options.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50 max-md:min-h-11 max-md:text-[13.5px]">
              <input type="checkbox" checked={chosen.includes(o.value)} onChange={() => onChange(chosen.includes(o.value) ? chosen.filter((v) => v !== o.value) : [...chosen, o.value])} />
              <span className="min-w-0 flex-1 truncate">{o.text}</span>
              <span className="text-[11px] text-slate-500">{o.count}</span>
            </label>
          ))}
          <button type="button" onClick={() => setOpen(false)} className="mt-1 hidden w-full cursor-pointer rounded-md border border-blue-600 bg-blue-600 py-2 text-[13px] font-semibold text-white max-md:block">
            Done
          </button>
        </div>
      )}
    </div>
  );
}

const count = (values: readonly (string | null)[]): Map<string, number> => {
  const out = new Map<string, number>();
  for (const v of values) {
    if (v !== null) {
      out.set(v, (out.get(v) ?? 0) + 1);
    }
  }
  return out;
};

/**
 * The Group by switch, the five filter chips, the search box, and a line saying how many of the requests show. `questions` are the
 * counted ones (Not active left out, 0183/B); `all` has Not active too, so a braid with only those isn't "without open requests".
 */
export function Controls({ control, questions, all, shown }: { control: QuestionControl; questions: readonly TaggedQuestion[]; all: readonly TaggedQuestion[]; shown: number }): ReactNode {
  const f = control.view.filter;
  const several = new Set(all.map((q) => q.project)).size > 1;
  const options = (counts: Map<string, number>, text: (v: string) => string) => [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([value, n]) => ({ value, text: text(value), count: n }));
  const idle = idleBraids(all, f);
  const titles = new Map(all.flatMap((q) => (braidKey(q) === null ? [] : [[braidKey(q) ?? "", `${q.owner.braid ?? ""} ${q.owner.title}`] as const])));
  const slugOf = (key: string) => (several ? key : key.slice(key.indexOf("/") + 1));
  return (
    <div className="mt-2">
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <span>Group by</span>
        <span role="radiogroup" aria-label="Group by" className="inline-flex overflow-hidden rounded-md border border-slate-200 bg-white">
          {GROUP_BYS.map((g) => (
            <button key={g} type="button" role="radio" aria-checked={control.by === g} onClick={() => control.setBy(g)} className={`cursor-pointer border-0 border-r border-slate-200 px-2.5 py-0.5 text-xs last:border-r-0 max-md:min-h-9 max-md:px-3 max-md:text-[12.5px] ${control.by === g ? "bg-blue-600 font-semibold text-white" : "bg-white text-slate-700"}`}>
              {g}
            </button>
          ))}
        </span>
      </div>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        {several && <Chip label="Project" chosen={f.projects} onChange={(projects) => control.setFilter({ ...f, projects })} options={options(count(questions.map((q) => q.project)), (v) => v)} />}
        <Chip label="Programme" chosen={f.programmes} onChange={(programmes) => control.setFilter({ ...f, programmes })} options={options(count(questions.map(programmeKey)), slugOf)} />
        <Chip label="Braid" chosen={f.braids} onChange={(braids) => control.setFilter({ ...f, braids })} options={options(count(questions.map(braidKey)), (v) => titles.get(v) ?? v)} />
        <Chip label="Kind" chosen={f.kinds} onChange={(kinds) => control.setFilter({ ...f, kinds })} options={KIND_ORDER.map((k) => ({ value: k, text: k, count: questions.filter((q) => q.act === k).length }))} />
        <Chip label="Asked by" chosen={f.askers} onChange={(askers) => control.setFilter({ ...f, askers: askers as (typeof ASKERS)[number][] })} options={ASKERS.map((a) => ({ value: a, text: a === "pm" ? "the PM" : "a coordinator", count: questions.filter((q) => askerOf(q) === a).length }))} />
      </div>
      <input
        type="search"
        aria-label="Search requests"
        placeholder="🔍 Search requests"
        value={f.search}
        onChange={(e) => control.setFilter({ ...f, search: e.target.value })}
        className="mb-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[13px] max-md:min-h-11"
      />
      {isFiltered(f) && (
        <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
          {shown} of {questions.length} requests
          <button type="button" onClick={control.clear} className="cursor-pointer border-0 bg-transparent p-0 text-blue-700 hover:underline">Clear all</button>
        </div>
      )}
      {idle.length > 0 && (
        <div data-no-open className="mb-1 text-xs text-slate-500">
          {idle.length === 1 ? `Braid ${idle[0] ?? ""} has no open requests.` : `Braids ${idle.join(", ")} have no open requests.`}
        </div>
      )}
    </div>
  );
}
