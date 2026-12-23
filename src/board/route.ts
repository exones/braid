/**
 * The board's hash route. `#/` is the board alone, `#/0003` and `#/0003/A` the board with that
 * item's details open over it (`?tab=report` picks a tab), and `#/inbox` the Inbox page. The
 * board is always the base view, so an item id never replaces it. With several projects the
 * item's project is in the path: `#/p/<project>/0003`; without it the item is in the first
 * project shown. Which projects the board shows is not in the hash but in the address's
 * `?projects=` (`filter.ts`).
 */
export interface Route {
  /** The item whose details are open, or null; `inbox` is not an item. */
  readonly id: string | null;
  readonly inbox: boolean;
  readonly tab: string;
  /** The project named in `#/p/<project>/...`, or null (the first one shown). */
  readonly project: string | null;
  /** The programme whose details are open (`#/programme/<project>/<slug>`): its key `<project>/<slug>`, or null. */
  readonly programme: string | null;
}

function decodeProject(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** 48 hex digits in a row: what `braid board` makes a token of. */
const RUN = /(?<![0-9a-f])[0-9a-f]{48}(?![0-9a-f])/;
/**
 * A thread id T3 launched is `mcp:launch:` and 64 hex digits, and the Metrics page links to threads: the one id a route
 * carries that holds such a run. The `:` may be percent-encoded, up to three times.
 */
const LAUNCH_ID = /launch(?::|%(?:25){0,2}3a)[0-9a-f]{64}(?![0-9a-f])/g;

/**
 * Whether the fragment is a token address, however damaged: `token=` where the route begins (no item id starts with it), or
 * 48 hex digits in a row anywhere outside a launched thread's id (`LAUNCH_ID`), in any case. Both are looked for in the
 * fragment as it is and after each percent-decoding, since a stray `%` eats the digits behind it. `token` is the clean
 * token in it (exactly 48 hex digits), or null when it is cut, missing or run into more hex digits. Null for every other
 * address.
 */
export function tokenOfHash(hash: string): { readonly token: string | null } | null {
  const stages = [hash];
  for (let pass = 0; pass < 3; pass++) {
    stages.push((stages[pass] ?? "").replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
  }
  const read = stages.map((stage) => stage.toLowerCase().replace(LAUNCH_ID, "launch"));
  if (!read.some((text) => /^[^a-z0-9]*token\s*=/.test(text) || /[0-9a-f]{48}/.test(text))) {
    return null;
  }
  return { token: read.map((text) => RUN.exec(text)?.[0]).find((run) => run !== undefined) ?? null };
}

export function parseHash(hash: string): Route {
  // The URL's token is no item: the page takes it (web/src/api.ts) and shows the board.
  const [full = "", query = ""] = tokenOfHash(hash) === null ? hash.replace(/^#\/?/, "").split("?") : [];
  const programme = /^programme\/([^/]+)\/([^/]+)$/.exec(full);
  if (programme !== null) {
    return { id: null, inbox: false, tab: "brief", project: null, programme: `${decodeProject(programme[1] ?? "")}/${decodeProject(programme[2] ?? "")}` };
  }
  const scoped = /^p\/([^/]+)\/(.*)$/.exec(full);
  const path = scoped === null ? full : (scoped[2] ?? "");
  return {
    id: path === "" || path === "inbox" || path === "metrics" ? null : path,
    inbox: path === "inbox",
    tab: new URLSearchParams(query).get("tab") ?? "brief",
    project: scoped === null ? null : decodeProject(scoped[1] ?? ""),
    programme: null,
  };
}

/** The hash that opens a programme's details: `#/programme/<project>/<slug>`. */
export function programmeHash(key: string): string {
  const at = key.indexOf("/");
  return `#/programme/${encodeURIComponent(key.slice(0, at))}/${encodeURIComponent(key.slice(at + 1))}`;
}

/** The hash that opens an item's details (or the bare board for null); `project` puts the item's project in the path. */
export function hashFor(id: string | null, tab = "brief", project: string | null = null): string {
  if (id === null) {
    return "#/";
  }
  const base = project === null ? "#/" : `#/p/${encodeURIComponent(project)}/`;
  return `${base}${id}${tab === "brief" ? "" : `?tab=${tab}`}`;
}

/** Opening details from the bare board adds a history entry (one Back closes them); inside open details it replaces, so moving between items and tabs adds none. */
export function openMode(currentHash: string): "push" | "replace" {
  const now = parseHash(currentHash);
  return now.id === null && now.programme === null ? "push" : "replace";
}

/** Closing goes Back when this page pushed the entry; for details that arrived with the page (a shared link) Back would leave the site, so it replaces with the board. */
export function closeMode(pushedOpen: boolean): "back" | "replace" {
  return pushedOpen ? "back" : "replace";
}

/** Whether the open details count as pushed after the route changed: reaching the bare board forgets it, so a later link opened on the board starts fresh. */
export function pushedAfter(pushedOpen: boolean, next: Route): boolean {
  return next.id === null && next.programme === null ? false : pushedOpen;
}

export const METRICS_TABS = ["overview", "braids", "trace", "control"] as const;
export interface MetricsRoute {
  readonly programme: string | null;
  readonly days: number;
  readonly tab: (typeof METRICS_TABS)[number];
  readonly compare: boolean;
  readonly provider: string | null;
  /** The opened By braid row. */
  readonly group: string | null;
  readonly thread: string | null;
  readonly day: string | null;
  /** The saved baseline the Control view compares with. */
  readonly baseline: string | null;
}

/** The Metrics page (`#/metrics?programme=<slug|all>&days=<n>&tab=<overview|braids|trace|control>&compare=1&provider=<p>&group=<braid>&thread=<id>&day=<date>&baseline=<name>`): its filters, or null for any other hash. A programme left out is the most recently active one. */
export function metricsRoute(hash: string): MetricsRoute | null {
  const [full = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  if (full !== "metrics") {
    return null;
  }
  const params = new URLSearchParams(query);
  const days = Number(params.get("days") ?? "7");
  const tab = params.get("tab");
  return {
    programme: params.get("programme"),
    days: Number.isInteger(days) && days > 0 ? days : 7,
    tab: METRICS_TABS.find((t) => t === tab) ?? "overview",
    compare: params.get("compare") === "1",
    provider: params.get("provider"),
    group: params.get("group"),
    thread: params.get("thread"),
    day: params.get("day"),
    baseline: params.get("baseline"),
  };
}

/** The hash of the Metrics page with its filters; what is the default is left out. */
export function metricsHash(programme: string | null, days: number, more: Partial<Omit<MetricsRoute, "programme" | "days">> = {}): string {
  const q = new URLSearchParams();
  if (programme !== null) {
    q.set("programme", programme);
  }
  if (days !== 7) {
    q.set("days", String(days));
  }
  if (more.tab !== undefined && more.tab !== "overview") {
    q.set("tab", more.tab);
  }
  if (more.compare === true) {
    q.set("compare", "1");
  }
  for (const key of ["provider", "group", "thread", "day", "baseline"] as const) {
    const v = more[key];
    if (v !== undefined && v !== null) {
      q.set(key, v);
    }
  }
  const text = q.toString();
  return text === "" ? "#/metrics" : `#/metrics?${text}`;
}
