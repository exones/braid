// Hold records (0162/C): a deliberate hold lives on the record branch `braid-records`, beside the requests and the lifecycle, so
// every checkout and machine of the repository reads the same holds after a fetch, and a braid with no programme can be held too.
// One JSON file per braid, `holds/<braid>.json`, whose `events` list only grows: each event is the braid's hold from then on
// (`hold`, its public part), or its release (`hold: null`). The last event is the hold now. Written through the record's one writer,
// lock and fetch (src/braids/gitbranch.ts). Only what may be public goes here: the words, who held it, what it waits for, since
// when, the thread that recorded it, the programme it holds for and Hold all's mark. A limit pause under a hold and what the board
// did for it (whom it told, who answered, what it stopped) stay on the machine, in `.braid/` (src/braids/pauses.ts).
// Hold all (0180) is one more file of the same shape, `holds/all.json`: its last event says whether every open braid is held. An older
// braid skips it, so the write that turns it on also marks the braids it knows (`all` in their own files). A release may carry
// `despite: <slug>` (the programme stays held, this braid runs) or `despiteAll`; an older braid reads a plain release.
import { catBatch } from "./gitio.js";
import { currentFiles, currentFilesAsync, readBlobs, tips, tipsAsync, tipsKey, type BranchView } from "./gitbranch.js";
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
  /** A release that lets the braid run while this programme stays held (0180); it counts only while later than the programme's hold. */
  readonly despite?: string;
  /** The same for Hold all. */
  readonly despiteAll?: true;
  /**
   * A release written since 0182: it leaves every switch on. A release without it, older than 0180, also lets the braid run despite a
   * programme's hold that is older too; older readers ignore the mark.
   */
  readonly leaves?: true;
}

export interface HoldFile {
  readonly braid: string;
  readonly events: readonly HoldEvent[];
}

/** `holds/0162.json`. */
export const holdPath = (braid: string): string => `${HOLDS_FOLDER}/${braid}.json`;

/** Hold all's own file, `holds/all.json` (0180): the same shape as a braid's. An older braid reads only files named by a braid number, so the write also marks the braids it knows. */
const ALL = "all";
/** What a braid runs despite when it runs despite Hold all; never a programme's slug. */
export const HOLD_ALL = "holds/all";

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
      return [{ at: e["at"], hold: null, ...(typeof e["despite"] === "string" && e["despite"] !== "" ? { despite: e["despite"] } : {}), ...(e["despiteAll"] === true ? { despiteAll: true as const } : {}), ...(e["leaves"] === true ? { leaves: true as const } : {}) }];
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

/**
 * What the record says of the holds now: each braid's hold, the run each belongs to (the time of the first event after the braid's
 * last release: a release and a new hold start a new run, a change of holder doesn't), and a note when the record could not be read
 * at all (who is held is then unknown, as for an unreadable `.braid/pauses.json`).
 */
export interface HoldsRead {
  readonly holds: ReadonlyMap<string, PublicHold>;
  readonly runs: ReadonlyMap<string, string>;
  readonly note: string | null;
  /** When each braid was last let run despite a held programme (by slug) or Hold all (`HOLD_ALL`), in ms (0180). */
  readonly despite: ReadonlyMap<string, ReadonlyMap<string, number>>;
  /** When each braid's hold was last released by a release without the `leaves` mark (from before 0182), in ms. */
  readonly freed: ReadonlyMap<string, number>;
  /** Hold all as its own file says it now, with the run it belongs to; null when it is off (0180). */
  readonly all: { readonly hold: PublicHold; readonly run: string } | null;
}

const NONE: HoldsRead = { holds: new Map(), runs: new Map(), note: null, despite: new Map(), freed: new Map(), all: null };

/** The run a damaged file's stand-in hold belongs to. */
export const UNREADABLE_RUN = "unreadable";

/**
 * The stand-in for a hold file that can't be read or parsed (0162/C): the braid reads held, never free to run, with the reason.
 * `braid release` (or a new hold) writes the file again, which clears it; the damaged text stays in the branch's history.
 */
export function unreadableHold(braid: string, why: string): PublicHold {
  return { words: `the hold record ${holdPath(braid)} on ${REQUESTS.branch} can't be read (${why}); braid release ${braid === ALL ? "--all" : braid} clears it`, by: "coordinator", thread: "", at: "1970-01-01T00:00:00.000Z" };
}

/** The run of a hold file: the time of the first event after its last release; null when it holds nothing now. */
function runOf(f: HoldFile): string | null {
  const last = f.events.findLastIndex((e) => e.hold === null);
  return f.events[last + 1]?.at ?? null;
}

/**
 * What a braid was let run despite, and when: its `despite` releases, and (before 0180) the release of a hold tagged with a programme,
 * or made by Hold all, that went on its own: the others of that programme stayed held, and this braid ran.
 */
function despiteOf(f: HoldFile): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  f.events.forEach((e, i) => {
    if (e.hold !== null) {
      return;
    }
    // One that says itself what it is despite leaves the rest on.
    const before = e.despite !== undefined || e.despiteAll === true ? null : (f.events[i - 1]?.hold ?? null);
    const at = Date.parse(e.at);
    for (const by of [e.despite, before?.programme, e.despiteAll === true || before?.all !== undefined || before?.heldAll !== undefined ? HOLD_ALL : undefined]) {
      if (by !== undefined) {
        out.set(by, Math.max(at, out.get(by) ?? 0));
      }
    }
  });
  return out;
}

/** The last release of a hold written without the `leaves` mark, in ms; 0 when there is none. */
const freedOf = (f: HoldFile): number => Math.max(0, ...f.events.flatMap((e, i) => (e.hold === null && e.leaves !== true && (f.events[i - 1]?.hold ?? null) !== null ? [Date.parse(e.at)] : [])));

/** The holds a set of branch files say there are now, by braid; a file that can't be read or parsed holds its braid (`holds/all.json`: every braid). */
function holdsIn(paths: readonly string[], texts: readonly (string | null | undefined)[]): HoldsRead {
  const holds = new Map<string, PublicHold>();
  const runs = new Map<string, string>();
  const despite = new Map<string, ReadonlyMap<string, number>>();
  const freed = new Map<string, number>();
  let all: HoldsRead["all"] = null;
  paths.forEach((path, i) => {
    const braid = /^holds\/(\d{4}|all)\.json$/.exec(path)?.[1];
    if (braid === undefined) {
      return;
    }
    const text = texts[i];
    const f = text == null ? null : parseHoldFile(path, text);
    const stand = unreadableHold(braid, text == null ? "Git could not give it" : "not a hold file");
    if (braid === ALL) {
      const hold = f === null ? stand : holdNow(f);
      all = hold === null ? null : { hold, run: f === null ? UNREADABLE_RUN : (runOf(f) ?? hold.at) };
      return;
    }
    if (f === null) {
      holds.set(braid, stand);
      runs.set(braid, UNREADABLE_RUN);
      return;
    }
    const free = despiteOf(f);
    if (free.size > 0) {
      despite.set(braid, free);
    }
    if (freedOf(f) > 0) {
      freed.set(braid, freedOf(f));
    }
    const h = holdNow(f);
    const run = runOf(f);
    if (h !== null && run !== null) {
      holds.set(braid, h);
      runs.set(braid, run);
    }
  });
  return { holds, runs, note: null, despite, freed, all };
}

const isHoldPath = (path: string): boolean => path.startsWith(`${HOLDS_FOLDER}/`);

/** A Git failure reading the record: none when this is no repository (no record), else unknown with why. */
function failed(error: unknown): HoldsRead {
  const message = error instanceof Error ? error.message : String(error);
  return /not a git repository/i.test(message) ? NONE : { ...NONE, note: `the holds on ${REQUESTS.branch} could not be read: ${message.split(/\r?\n/)[0] ?? ""}` };
}

/** The last holds read per root, with the tips they were read at; `primed`: read by the running board, trusted without asking Git again. */
const cache = new Map<string, { key: string; read: HoldsRead; primed: boolean }>();

/**
 * Every braid's hold now, from the local refs of `braid-records` (no fetch: `braid` commands and the board fetch the record as
 * they do for requests). Not a repository, or no record branch: none; a Git failure: a note (unknown, never "no hold"). In the
 * running board, the holds its refresh read (`primeHolds`), so a tick's many reads start no process.
 */
export function loadPublicHolds(root: string): HoldsRead {
  const cached = cache.get(root);
  if (cached?.primed === true) {
    return cached.read;
  }
  try {
    const at = tips(root, REQUESTS);
    const key = tipsKey(at);
    if (cached !== undefined && cached.key === key) {
      return cached.read;
    }
    const files = [...currentFiles(root, REQUESTS, at)].filter(([path]) => isHoldPath(path));
    const read = holdsIn(
      files.map(([path]) => path),
      readBlobs(root, files.map(([, blob]) => blob)),
    );
    cache.set(root, { key, read, primed: false });
    return read;
  } catch (error) {
    return failed(error);
  }
}

/**
 * The running board's read of the holds (each refresh and action, without blocking the process): `loadPublicHolds` answers from it
 * until the next one. A root that is no repository is left unprimed; a Git failure is kept as the note.
 */
export async function primeHolds(root: string): Promise<void> {
  try {
    const at = await tipsAsync(root, REQUESTS);
    const key = tipsKey(at);
    const cached = cache.get(root);
    if (cached !== undefined && cached.key === key && cached.read.note === null) {
      cache.set(root, { ...cached, primed: true });
      return;
    }
    const files = [...(await currentFilesAsync(root, REQUESTS, at))].filter(([path]) => isHoldPath(path));
    const texts = await catBatch(root, files.map(([, blob]) => blob));
    cache.set(root, { key, read: holdsIn(files.map(([path]) => path), texts), primed: true });
  } catch (error) {
    const read = failed(error);
    if (read.note !== null) {
      cache.set(root, { key: "", read, primed: true });
    }
  }
}

/** After a thread of this process wrote the record (src/board/action-thread.ts): a board's kept holds are read again. Unprimed, every read asks Git already. */
export async function refreshHolds(root: string): Promise<void> {
  if (cache.get(root)?.primed === true) {
    await primeHolds(root);
  }
}

/** After this process wrote the holds: what it now knows they are (a primed board reads them at once; others read Git again). */
export function noteHolds(root: string, read: HoldsRead): void {
  const cached = cache.get(root);
  cache.set(root, { key: "", read, primed: cached?.primed === true });
}

/** The holds a write's view of the branch says there are now (the branch as fetched). */
export function viewHolds(view: BranchView): HoldsRead {
  const paths = view.paths().filter(isHoldPath);
  return holdsIn(paths, view.readMany(paths));
}

/** The holds as they are once `files` is written over the view. */
export function writtenHolds(view: BranchView, files: ReadonlyMap<string, string>): HoldsRead {
  const paths = [...new Set([...view.paths().filter(isHoldPath), ...files.keys()])];
  const kept = paths.filter((p) => !files.has(p));
  const texts = new Map(view.readMany(kept).map((t, i) => [kept[i] ?? "", t] as const));
  return holdsIn(paths, paths.map((p) => files.get(p) ?? texts.get(p)));
}

/** What a write says besides the braids' own holds (0180): Hold all on or off, and the braids let run despite a hold that stays. */
export interface SwitchChange {
  readonly all?: PublicHold | null;
  /** Hold all, on already, is turned off before that. */
  readonly anew?: true;
  readonly despite?: { readonly braid: string; readonly programme: string | null; readonly all: boolean; /** Later than the hold it goes against (ms), whatever this machine's clock says. */ readonly after: number };
}

/** The files a write changes: one event per braid whose hold changed, appended to its file in the view. */
export function holdChanges(view: BranchView, changes: ReadonlyMap<string, PublicHold | null>, at: string, more: SwitchChange = {}): Map<string, string> {
  const files = new Map<string, string>();
  const read = (path: string): string | null => files.get(path) ?? view.read(path);
  const append = (name: string, event: HoldEvent): void => {
    const path = holdPath(name);
    const text = read(path);
    files.set(path, serialiseHoldFile({ braid: name, events: [...((text === null ? null : parseHoldFile(path, text))?.events ?? []), event] }));
  };
  if (more.anew === true) {
    append(ALL, { at, hold: null });
  }
  if (more.all !== undefined) {
    append(ALL, { at, hold: more.all });
  }
  const free = more.despite;
  if (free !== undefined) {
    const when = new Date(Math.max(Date.parse(at), free.after + 1)).toISOString();
    append(free.braid, { at: when, hold: null, leaves: true, ...(free.programme === null ? {} : { despite: free.programme }), ...(free.all ? { despiteAll: true as const } : {}) });
  }
  for (const [braid, hold] of changes) {
    if (free?.braid === braid && hold === null) {
      continue; // its release is the event above
    }
    const path = holdPath(braid);
    const text = read(path);
    const old = text === null ? null : parseHoldFile(path, text);
    // A file that can't be parsed is written again whatever the change (its stand-in hold is no hold of the file's).
    if ((text === null || old !== null) && samePublic(holdNow(old), hold)) {
      continue;
    }
    files.set(path, serialiseHoldFile({ braid, events: [...(old?.events ?? []), { at, hold, ...(hold === null ? { leaves: true as const } : {}) }] }));
  }
  return files;
}
