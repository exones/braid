import { ASKERS, DEFAULT_GROUP, filterQuestions, GROUP_BYS, KIND_ORDER, NO_FILTER, type Asker, type Groupable, type GroupBy, type QuestionFilter } from "./question-list.js";

/**
 * Which projects the board shows: `?projects=a,b` in the page's address (`?project=a` is the older form and works
 * the same). No parameter, or none of its names served, means every project. Kept in the address so a bookmark or a
 * phone link opens the same view.
 */

/** The names the address asks for, in the order the projects are served (not the order of the address), unserved names dropped. */
export function parseFilter(search: string, served: readonly string[]): string[] {
  const params = new URLSearchParams(search);
  const raw = params.get("projects") ?? params.get("project");
  if (raw === null) {
    return [...served];
  }
  const asked = new Set(raw.split(",").map((n) => n.trim()).filter((n) => n !== ""));
  const chosen = served.filter((n) => asked.has(n));
  return chosen.length === 0 ? [...served] : chosen;
}

/** The query for `selected`: empty when every served project is selected, so the plain address stays plain. */
export function filterSearch(selected: readonly string[], served: readonly string[]): string {
  const chosen = served.filter((n) => selected.includes(n));
  return chosen.length === 0 || chosen.length === served.length ? "" : `?projects=${chosen.map(encodeURIComponent).join(",")}`;
}

/** `selected` with `name` ticked or unticked; the last shown project can't be unticked (the board never shows nothing). */
export function toggleProject(selected: readonly string[], name: string, served: readonly string[]): string[] {
  const next = selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name];
  return next.length === 0 ? [...selected] : served.filter((n) => next.includes(n));
}

/**
 * The project an item's address is in: the name in `#/p/<name>/...` when it is served, else the first project shown.
 * A name that isn't served is `unknown` (a project removed from the list, a mistyped link): the page says so and asks
 * the server nothing. `null` when no project is served yet.
 */
export function resolveProject(asked: string | null, selected: readonly string[], served: readonly string[]): { readonly name: string } | { readonly unknown: string } | null {
  if (asked !== null) {
    return served.includes(asked) ? { name: asked } : { unknown: asked };
  }
  const first = selected[0] ?? served[0];
  return first === undefined ? null : { name: first };
}

/**
 * The programme the lanes are narrowed to: `?programme=<project>/<slug>` (on a one-project board `?programme=<slug>`
 * works too), when that programme is known and its project is shown; else null (the page then drops it from the address).
 */
export function parseProgramme(search: string, keys: readonly string[], shown: readonly string[]): string | null {
  const raw = new URLSearchParams(search).get("programme")?.trim() ?? "";
  if (raw === "") {
    return null;
  }
  const key = raw.includes("/") ? raw : shown.length === 1 ? `${shown[0] ?? ""}/${raw}` : raw;
  const project = key.slice(0, key.indexOf("/"));
  return keys.includes(key) && shown.includes(project) ? key : null;
}

/** `search` with `?programme=` set to `key` (null removes it), the other parameters kept in their order. */
export function programmeSearch(search: string, key: string | null): string {
  const params = new URLSearchParams(search);
  if (key === null) {
    params.delete("programme");
  } else {
    params.set("programme", key);
  }
  // Keep `/` and `,` readable in the address, as `?projects=` writes them.
  const text = params.toString().replaceAll("%2F", "/").replaceAll("%2C", ",");
  return text === "" ? "" : `?${text}`;
}

/** The Questions panel's view in the address (0166/A): how it groups and which requests it shows. */
export interface QuestionView {
  /** The grouping the address names; null when it names none (the browser's remembered choice, then the default, apply). */
  readonly by: GroupBy | null;
  readonly filter: QuestionFilter;
}

/** What the panel's filters can name now: values not in these are dropped from the address. */
export interface QuestionChoices {
  readonly projects: readonly string[];
  readonly programmes: readonly string[];
  readonly braids: readonly string[];
  /** The projects the board shows (its `?projects=`); when given, a `?qbraid=` of another project is dropped too (0183/B, leftover zlyc). */
  readonly shown?: readonly string[];
}

const PARAMS = { by: "qgroup", projects: "qproject", programmes: "qprogramme", braids: "qbraid", kinds: "qkind", askers: "qwho", search: "qsearch" } as const;

/** Every value a parameter names: commas and a repeated parameter both count. */
const asked = (params: URLSearchParams, name: string): string[] => params.getAll(name).flatMap((raw) => raw.split(",")).map((v) => v.trim()).filter((v) => v !== "");

const list = (params: URLSearchParams, name: string, known: readonly string[], loose = false): string[] => {
  const want = new Set(asked(params, name).map((v) => (loose ? v.toLowerCase() : v)));
  return known.filter((v) => want.has(loose ? v.toLowerCase() : v));
};

/** A braid the address names stays when it has no open request (0166/E): the panel then says so. Only a `<project>/<number>` is kept, of a project the board shows. */
const braids = (params: URLSearchParams, known: readonly string[], shown: readonly string[] | undefined): string[] => {
  const keep = asked(params, PARAMS.braids).filter((v) => known.includes(v) || (/^[^/]+\/[^/]+$/.test(v) && (shown === undefined || shown.includes(v.split("/")[0] ?? ""))));
  return [...new Set(keep)];
};

/** The panel's view the address asks for, unknown values dropped. `?qgroup=`, `?qproject=`, `?qprogramme=<project>/<slug>`, `?qbraid=<project>/<number>`, `?qkind=`, `?qwho=pm,coordinator`, `?qsearch=`. */
export function parseQuestionView(search: string, choices: QuestionChoices): QuestionView {
  const params = new URLSearchParams(search);
  const by = GROUP_BYS.find((g) => g === params.get(PARAMS.by)) ?? null;
  return {
    by,
    filter: {
      projects: list(params, PARAMS.projects, choices.projects),
      programmes: list(params, PARAMS.programmes, choices.programmes),
      braids: braids(params, choices.braids, choices.shown),
      kinds: list(params, PARAMS.kinds, KIND_ORDER, true),
      askers: list(params, PARAMS.askers, ASKERS, true) as Asker[],
      search: (params.get(PARAMS.search) ?? "").slice(0, 200),
    },
  };
}

/**
 * `search` with the panel's view written in; the other parameters stay in their order. The default grouping and an empty
 * filter write nothing, so a plain address stays plain.
 */
export function questionViewSearch(search: string, view: QuestionView): string {
  const params = new URLSearchParams(search);
  const set = (name: string, values: readonly string[]) => (values.length === 0 ? params.delete(name) : params.set(name, values.join(",")));
  if (view.by === null || view.by === DEFAULT_GROUP) {
    params.delete(PARAMS.by);
  } else {
    params.set(PARAMS.by, view.by);
  }
  const f = view.filter ?? NO_FILTER;
  set(PARAMS.projects, f.projects);
  set(PARAMS.programmes, f.programmes);
  set(PARAMS.braids, f.braids);
  set(PARAMS.kinds, f.kinds);
  set(PARAMS.askers, f.askers);
  set(PARAMS.search, f.search.trim() === "" ? [] : [f.search]);
  const text = params.toString().replaceAll("%2F", "/").replaceAll("%2C", ",");
  return text === "" ? "" : `?${text}`;
}

/**
 * The address a count chip opens (0166/B, 0166/C): the Questions panel filtered to one programme (`<project>/<slug>`) or one
 * braid (`<project>/<number>`). Any other filter is dropped, the chosen grouping and the other parameters stay.
 */
export function ownerChipSearch(search: string, owner: { readonly programme: string } | { readonly braid: string }): string {
  const by = parseQuestionView(search, { projects: [], programmes: [], braids: [] }).by;
  const filter = "programme" in owner ? { ...NO_FILTER, programmes: [owner.programme] } : { ...NO_FILTER, braids: [owner.braid] };
  return questionViewSearch(search, { by, filter });
}

/**
 * `search` without the filters and the search text that would hide `row`: a link to a row shows it (0205/D). Those that accept it stay.
 */
export function unhideRowSearch(search: string, row: Groupable): string {
  const params = new URLSearchParams(search);
  const known = (name: string, values: readonly string[]): string[] => asked(params, name).map((v) => v.toLowerCase()).filter((v) => values.includes(v));
  const parts: Readonly<Record<string, Partial<QuestionFilter>>> = {
    [PARAMS.projects]: { projects: asked(params, PARAMS.projects) },
    [PARAMS.programmes]: { programmes: asked(params, PARAMS.programmes) },
    [PARAMS.braids]: { braids: asked(params, PARAMS.braids) },
    [PARAMS.kinds]: { kinds: known(PARAMS.kinds, KIND_ORDER) },
    [PARAMS.askers]: { askers: known(PARAMS.askers, ASKERS) as Asker[] },
    [PARAMS.search]: { search: params.get(PARAMS.search) ?? "" },
  };
  const hiding = Object.entries(parts).filter(([name, part]) => params.has(name) && filterQuestions([row], { ...NO_FILTER, ...part }).length === 0);
  if (hiding.length === 0) {
    return search;
  }
  for (const [name] of hiding) {
    params.delete(name);
  }
  const text = params.toString().replaceAll("%2F", "/").replaceAll("%2C", ",");
  return text === "" ? "" : `?${text}`;
}

/** Whether the address's view is filtered to this programme or braid: the chip's on state, whatever else is filtered. */
export function viewHasOwner(search: string, owner: { readonly programme: string } | { readonly braid: string }): boolean {
  const key = "programme" in owner ? owner.programme : owner.braid;
  const f = parseQuestionView(search, { projects: [], programmes: [key], braids: [key] }).filter;
  return ("programme" in owner ? f.programmes : f.braids).includes(key);
}
