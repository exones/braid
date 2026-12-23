// The lanes grouped by project and programme (0180/B, design point 8; mockups in braids/0180-…/B-…/mockups): Queued, Held and Not
// started have one foldable heading per project and programme, "no programme" included, with the headings the filter leaves (none:
// project and programme; one project: the programme; one programme: none). Needs You and Working stay mixed, most urgent first. The
// page decides nothing about holds: a line's hold is what the board's programmes and Hold all say.
import { createContext, useContext, useState, type ReactNode } from "react";
import type { TaggedCard, TaggedProgramme } from "./api.ts";
import type { HoldAllOn } from "../../src/board/holdall.ts";
import type { ProgrammeHold } from "../../src/board/programme.ts";
import { PauseIcon } from "./Hold.tsx";

/** Which headings the lanes show: project and programme (no filter, several projects), programme only, or none (one programme). */
export type Heads = "project" | "programme" | "none";

export interface GroupScope {
  readonly heads: Heads;
  /** The programmes shown, with their holds. */
  readonly programmes: readonly TaggedProgramme[];
  /** Hold all, by project, where it is on. */
  readonly all: ReadonlyMap<string, HoldAllOn>;
  /** A project's dot and name, as the page colours it. */
  readonly project?: (name: string) => ReactNode;
}
export const GroupContext = createContext<GroupScope>({ heads: "none", programmes: [], all: new Map() });

/** The headings the filter leaves: none for one programme, the programme alone for one project, both otherwise. */
export const headsOf = (projectsShown: number, programme: boolean): Heads => (programme ? "none" : projectsShown > 1 ? "project" : "programme");

/** A group's key: the project and the programme's slug ("" for no programme), so one slug in two projects stays two groups. */
export const groupKey = (project: string, programme: string | null): string => `${project}/${programme ?? ""}`;

export interface Group<T> {
  readonly key: string;
  readonly project: string;
  readonly programme: string | null;
  readonly items: readonly T[];
}

/**
 * The items by project and programme: projects in the order they first come (the page's list order), inside a project its
 * programmes by name and "no programme" last. `programmeOf` says an item's programme (a Queued card: its line's).
 */
export function groupsOf<T extends { readonly project: string }>(items: readonly T[], programmeOf: (item: T) => string | null): Group<T>[] {
  const projects: string[] = [];
  const by = new Map<string, { project: string; programme: string | null; items: T[] }>();
  for (const item of items) {
    const programme = programmeOf(item);
    const key = groupKey(item.project, programme);
    if (!projects.includes(item.project)) {
      projects.push(item.project);
    }
    const g = by.get(key) ?? { project: item.project, programme, items: [] };
    g.items.push(item);
    by.set(key, g);
  }
  return [...by.entries()]
    .map(([key, g]) => ({ key, ...g }))
    .sort((a, b) => projects.indexOf(a.project) - projects.indexOf(b.project) || (a.programme === null ? 1 : 0) - (b.programme === null ? 1 : 0) || (a.programme ?? "").localeCompare(b.programme ?? ""));
}

/** What holds a line: its programme's own hold and Hold all of its project; null when neither does. */
export interface LineHold {
  readonly programme: ProgrammeHold | null;
  readonly all: HoldAllOn | null;
}
export function lineHoldOf(scope: Pick<GroupScope, "programmes" | "all">, project: string, programme: string | null): LineHold | null {
  const own = programme === null ? null : (scope.programmes.find((p) => p.project === project && p.slug === programme)?.held ?? null);
  const all = scope.all.get(project) ?? null;
  return own === null && all === null ? null : { programme: own, all };
}

/** A held line's words: "usage pause", "usage pause, and Hold all", "Hold all". */
export const holdWords = (h: LineHold): string => {
  const own = h.programme === null ? null : (h.programme.words ?? "the plan says held");
  return own === null ? "Hold all" : h.all === null ? own : `${own}, and Hold all`;
};

/** Needs You's order across projects (the user's verdict on the drawing, 2026-12-20): a question that stops a whole braid, then one that blocks a strand, then PRs to merge; oldest first within each. */
export function needsYouOrder<T extends Pick<TaggedCard, "need">>(cards: readonly T[]): T[] {
  const rank = (c: T): number => (c.need === null ? 3 : c.need.act === "merge" || c.need.kind === "review" ? 2 : c.need.who !== null ? 1 : 0);
  const at = (c: T): number => {
    const t = Date.parse(c.need?.since ?? "");
    return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  };
  return cards.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || at(a.c) - at(b.c) || a.i - b.i).map((x) => x.c);
}

/** Working's order across projects (the same verdict): braids stopping for a hold first, then the longest-running step; a step whose start T3 doesn't say last. */
export function workingOrder<T extends Pick<TaggedCard, "heldWith" | "stepSince">>(cards: readonly T[]): T[] {
  const at = (c: T): number => {
    const t = Date.parse(c.stepSince ?? "");
    return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  };
  return cards.map((c, i) => ({ c, i })).sort((a, b) => (a.c.heldWith === undefined ? 1 : 0) - (b.c.heldWith === undefined ? 1 : 0) || at(a.c) - at(b.c) || a.i - b.i).map((x) => x.c);
}

/** Folded headings, per lane and group, remembered in this browser. */
const FOLD_KEY = "braid-folded-groups";
function readFolded(): Set<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(FOLD_KEY) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}
export function useFolded(lane: string): [(key: string) => boolean, (key: string) => void] {
  const [folded, setFolded] = useState(readFolded);
  const id = (key: string) => `${lane}:${key}`;
  return [
    (key) => folded.has(id(key)),
    (key) => {
      const next = new Set(folded);
      if (!next.delete(id(key))) {
        next.add(id(key));
      }
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify([...next]));
      } catch {
        // not remembered: still applied
      }
      setFolded(next);
    },
  ];
}

/**
 * The one heading of Queued, Held and Not started: "<project> · <programme>" (or the programme alone), its count, a fold. A held
 * line's heading says what holds it and who joins it when its step ends. Null when the filter leaves no headings.
 */
export function GroupHeading({ prefix = "", project, programme, count, hold = null, note = null, folded, onToggle, foldedNote = null }: { prefix?: string; project: string; programme: string | null; count: number; hold?: LineHold | null; note?: string | null; folded: boolean; onToggle: () => void; foldedNote?: string | null }) {
  const scope = useContext(GroupContext);
  if (scope.heads === "none") {
    return null;
  }
  const name = programme ?? "no programme";
  const label = scope.heads === "project" ? `${project} · ${name}` : programme === null ? "No programme" : programme;
  return (
    <div data-group={groupKey(project, programme)} className={`mb-2 rounded-lg border px-2 py-1.5 text-[13px] ${hold === null ? "border-slate-200 bg-white" : "border-sky-300 bg-sky-50"}`}>
      {prefix !== "" && <div className="text-xs font-semibold text-slate-700">{prefix.replace(/ · $/, "")}</div>}
      <button type="button" aria-expanded={!folded} aria-label={`${prefix}${label}, ${count} card${count === 1 ? "" : "s"}${hold === null ? "" : `, held: ${holdWords(hold)}`}`} onClick={onToggle} className="flex w-full cursor-pointer items-center gap-1.5 text-left max-md:min-h-11">
        <span aria-hidden className="text-[10px] text-slate-500">{folded ? "▸" : "▾"}</span>
        {scope.heads === "project" && scope.project !== undefined ? (
          <span className="flex min-w-0 flex-wrap items-center gap-x-1">{scope.project(project)}<span className="text-slate-400">·</span><span className={`font-semibold ${hold === null ? "text-slate-800" : "text-sky-900"}`}>{name}</span></span>
        ) : (
          <span className={`min-w-0 truncate font-semibold ${hold === null ? "text-slate-800" : "text-sky-900"}`}>{label}</span>
        )}
        <span className="ml-auto text-xs text-slate-500">{count}</span>
      </button>
      {hold !== null && (
        <div className="mt-0.5 pl-4 text-xs text-sky-900">
          <span className="inline-flex items-center gap-1"><PauseIcon /> held: {holdWords(hold)}</span>
          {note !== null && <div className="text-[11.5px] text-sky-800">{note}</div>}
        </div>
      )}
      {folded && foldedNote !== null && <div className="pl-4 text-[11.5px] text-slate-500">{foldedNote}</div>}
    </div>
  );
}
