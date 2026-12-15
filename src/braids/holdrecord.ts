// Hold records (0162/C): a deliberate hold lives on the record branch `braid-requests`, beside the requests and the lifecycle, so
// every checkout and machine of the repository reads the same holds after a fetch, and a braid with no programme can be held too.
// One JSON file per braid, `holds/<braid>.json`, whose `events` list only grows: each event is the braid's hold from then on
// (`hold`, its public part), or its release (`hold: null`). The last event is the hold now. Written through the record's one writer,
// lock and fetch (src/braids/gitbranch.ts). Only what may be public goes here: the words, who held it, what it waits for, since
// when, the thread that recorded it, the programme it holds for and Hold all's mark. A limit pause under a hold and what the board
// did for it (whom it told, who answered, what it stopped) stay on the machine, in `.braid/` (src/braids/pauses.ts).
import { catBatch } from "./gitio.js";
import { currentFiles, currentFilesAsync, readBlobs, tips, tipsAsync, type BranchView } from "./gitbranch.js";
import { HOLDS_FOLDER, REQUESTS } from "./requests.js";
import type { Pause } from "./pauses.js";

export { HOLDS_FOLDER };

/** The public part of a hold, as `holds/<braid>.json` stores it. */
export interface PublicHold {
  readonly words: string;
  readonly by: Pause["by"];
  readonly who?: NonNullable<Pause["who"]>;
  readonly waitsFor?: string | null;
  readonly thread: string;
  readonly programme?: string;
  readonly all?: string;
  /** When it was held (ISO). */
  readonly at: string;
  /** The second holder when Hold all holds the braid too: who and why only. */
  readonly heldAll?: PublicHold;
}

export interface HoldEvent {
  /** When the event was written (ISO). */
  readonly at: string;
  readonly hold: PublicHold | null;
}

export interface HoldFile {
  readonly braid: string;
  readonly events: readonly HoldEvent[];
}

/** `holds/0162.json`. */
export const holdPath = (braid: string): string => `${HOLDS_FOLDER}/${braid}.json`;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isIso = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const BYS: readonly string[] = ["coordinator", "pm", "board"];
const WHOS: readonly string[] = ["user", "pm", "coordinator"];

function holdOf(v: unknown): PublicHold | null {
  if (!isObj(v) || typeof v["words"] !== "string" || v["words"] === "" || !BYS.includes(v["by"] as string) || typeof v["thread"] !== "string" || !isIso(v["at"])) {
    return null;
  }
  const heldAll = v["heldAll"] === undefined ? null : holdOf(v["heldAll"]);
  return {
    words: v["words"],
    by: v["by"] as Pause["by"],
    ...(WHOS.includes(v["who"] as string) ? { who: v["who"] as NonNullable<Pause["who"]> } : {}),
    ...(typeof v["waitsFor"] === "string" ? { waitsFor: v["waitsFor"] } : {}),
    thread: v["thread"],
    ...(typeof v["programme"] === "string" && v["programme"] !== "" ? { programme: v["programme"] } : {}),
    ...(isIso(v["all"]) ? { all: v["all"] } : {}),
    at: v["at"],
    ...(heldAll === null ? {} : { heldAll }),
  };
}

/** The file a path holds; null when it doesn't parse or its braid doesn't match its name. An event this version can't read is skipped. */
export function parseHoldFile(path: string, text: string): HoldFile | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(v) || typeof v["braid"] !== "string" || holdPath(v["braid"]) !== path) {
    return null;
  }
  const events = (Array.isArray(v["events"]) ? v["events"] : []).flatMap((e): HoldEvent[] => {
    if (!isObj(e) || !isIso(e["at"])) {
      return [];
    }
    if (e["hold"] === null) {
      return [{ at: e["at"], hold: null }];
    }
    const hold = holdOf(e["hold"]);
    return hold === null ? [] : [{ at: e["at"], hold }];
  });
  return { braid: v["braid"], events };
}

export const serialiseHoldFile = (f: HoldFile): string => `${JSON.stringify({ braid: f.braid, events: f.events }, null, 2)}\n`;

/** Two versions of one file (an offline write replayed over a remote one): both event lists, each event once, in time order. */
export function mergeHoldFile(path: string, ours: string, theirs: string): string {
  const a = parseHoldFile(path, ours);
  const b = parseHoldFile(path, theirs);
  if (b === null) {
    return ours;
  }
  if (a === null) {
    return theirs;
  }
  const seen = new Set<string>();
  const events = [...b.events, ...a.events].filter((e) => {
    const k = JSON.stringify(e);
    return seen.has(k) ? false : (seen.add(k), true);
  });
  events.sort((x, y) => x.at.localeCompare(y.at));
  return serialiseHoldFile({ braid: b.braid, events });
}

/** The hold a file says the braid has now: its last event's, or none. */
export const holdNow = (f: HoldFile | null): PublicHold | null => f?.events.at(-1)?.hold ?? null;

/** A hold's public part as a pause record (what the hold algorithms work on). */
export function pauseOfPublic(braid: string, h: PublicHold): Pause {
  return {
    braid,
    reason: "hold",
    words: h.words,
    provider: null,
    window: null,
    label: null,
    usedPercent: null,
    resetsAt: null,
    resumeAt: null,
    task: null,
    thread: h.thread,
    by: h.by,
    ...(h.who === undefined ? {} : { who: h.who }),
    ...(h.waitsFor === undefined ? {} : { waitsFor: h.waitsFor }),
    ...(h.programme === undefined ? {} : { programme: h.programme }),
    ...(h.all === undefined ? {} : { all: h.all }),
    at: h.at,
    ...(h.heldAll === undefined ? {} : { heldAll: pauseOfPublic(braid, h.heldAll) }),
  };
}

/** A record's public part: null for a limit record, and for a hold still kept on the machine from before the upgrade. */
export function publicOf(p: Pause | undefined): PublicHold | null {
  if (p === undefined || p.local === true) {
    return null;
  }
  return holderOf(p);
}

/** A holder's public part, wherever it was kept (a second holder of an older hold goes public with the new hold it joins). */
function holderOf(p: Pause): PublicHold | null {
  if ((p.reason ?? "limit") !== "hold" || typeof p.words !== "string" || p.words === "") {
    return null;
  }
  const heldAll = p.heldAll === undefined ? null : holderOf(p.heldAll);
  return {
    words: p.words,
    by: p.by,
    ...(p.who === undefined ? {} : { who: p.who }),
    ...(p.waitsFor === undefined ? {} : { waitsFor: p.waitsFor }),
    thread: p.thread,
    ...(p.programme === undefined ? {} : { programme: p.programme }),
    ...(p.all === undefined ? {} : { all: p.all }),
    at: p.at,
    ...(heldAll === null ? {} : { heldAll }),
  };
}

/** Whether two public holds are the same. */
export const samePublic = (a: PublicHold | null, b: PublicHold | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The holds a set of branch files say there are now, by braid. */
function holdsIn(paths: readonly string[], texts: readonly (string | null | undefined)[]): Map<string, PublicHold> {
  const out = new Map<string, PublicHold>();
  paths.forEach((path, i) => {
    const text = texts[i];
    const f = text == null ? null : parseHoldFile(path, text);
    const h = holdNow(f);
    if (f !== null && h !== null) {
      out.set(f.braid, h);
    }
  });
  return out;
}

const isHoldPath = (path: string): boolean => path.startsWith(`${HOLDS_FOLDER}/`);

/** The last holds read per root, with the tips they were read at; `primed`: read by the running board, trusted without asking Git again. */
const cache = new Map<string, { key: string; map: ReadonlyMap<string, PublicHold>; primed: boolean }>();

/**
 * Every braid's hold now, from the local refs of `braid-requests` (no fetch: `braid` commands and the board fetch the record as
 * they do for requests). Not a repository, or no record branch: none. In the running board, the holds its refresh read
 * (`primeHolds`), so a tick's many reads start no process.
 */
export function loadPublicHolds(root: string): ReadonlyMap<string, PublicHold> {
  const cached = cache.get(root);
  if (cached?.primed === true) {
    return cached.map;
  }
  let at: ReturnType<typeof tips>;
  try {
    at = tips(root, REQUESTS);
  } catch {
    return new Map();
  }
  const key = `${at.local ?? "-"} ${at.remote ?? "-"}`;
  if (cached !== undefined && cached.key === key) {
    return cached.map;
  }
  const files = [...currentFiles(root, REQUESTS, at)].filter(([path]) => isHoldPath(path));
  const map = holdsIn(
    files.map(([path]) => path),
    readBlobs(root, files.map(([, blob]) => blob)),
  );
  cache.set(root, { key, map, primed: false });
  return map;
}

/**
 * The running board's read of the holds (each refresh and action, without blocking the process): `loadPublicHolds` answers from it
 * until the next one. A root that is no repository is left unprimed.
 */
export async function primeHolds(root: string): Promise<void> {
  let at: Awaited<ReturnType<typeof tipsAsync>>;
  try {
    at = await tipsAsync(root, REQUESTS);
  } catch {
    return;
  }
  const key = `${at.local ?? "-"} ${at.remote ?? "-"}`;
  const cached = cache.get(root);
  if (cached !== undefined && cached.key === key) {
    cache.set(root, { ...cached, primed: true });
    return;
  }
  const files = [...(await currentFilesAsync(root, REQUESTS, at))].filter(([path]) => isHoldPath(path));
  const texts = await catBatch(root, files.map(([, blob]) => blob));
  cache.set(root, { key, map: holdsIn(files.map(([path]) => path), texts), primed: true });
}

/** After this process wrote the holds: what it now knows they are (a primed board reads them at once; others read Git again). */
export function noteHolds(root: string, map: ReadonlyMap<string, PublicHold>): void {
  const cached = cache.get(root);
  cache.set(root, { key: "", map, primed: cached?.primed === true });
}

/** The holds a write's view of the branch says there are now (the branch as fetched). */
export function viewHolds(view: BranchView): Map<string, PublicHold> {
  const paths = view.paths().filter(isHoldPath);
  return holdsIn(paths, view.readMany(paths));
}

/** The files a write changes: one event per braid whose hold changed, appended to its file in the view. */
export function holdChanges(view: BranchView, changes: ReadonlyMap<string, PublicHold | null>, at: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const [braid, hold] of changes) {
    const path = holdPath(braid);
    const text = view.read(path);
    const old = text === null ? null : parseHoldFile(path, text);
    if (samePublic(holdNow(old), hold)) {
      continue;
    }
    files.set(path, serialiseHoldFile({ braid, events: [...(old?.events ?? []), { at, hold }] }));
  }
  return files;
}
