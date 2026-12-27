// Requests: what a coordinator or the PM needs from someone, on the record. Each request is one JSON file,
// `requests/<code>.json`, on the branch `braid-records`, written by braid commands and the running board (its wake,
// reminders and `answer` action) through the shared data branch code (src/braids/gitbranch.ts). Its fields are fixed when it opens; every later change is an
// event appended to `events`, and its state is read from them. Nothing is ever deleted.
import { finished, statusWord } from "./brief.js";
import { randomBytes } from "node:crypto";
import { FYI, kindWord, withoutOwnLetter } from "../board/question-list.js";
import { catBatch } from "./gitio.js";
import { compareIds } from "./letters.js";
import { currentFiles, currentFilesAsync, readBlobs, lockedBranch, lockedBranchAsync, tips, tipsAsync, tipsKey, writeBranchUnlocked, writeBranchUnlockedAsync, type BranchSpec, type BranchView, type WriteResult } from "./gitbranch.js";
import { gitAsync } from "./gitio.js";
import { mergeHoldFile } from "./holdrecord.js";
import { mergeLifecycle } from "./lifecycle.js";
import { mergeSnoozeFile, SNOOZES_FOLDER } from "./snooze.js";
import { handleOf, pickWords, WORDS } from "./words.js";

export { ensureStateDir, LockError, locked, mainCheckout, takeOverStale } from "./state.js";
export { handleOf, resolveName } from "./words.js";

/** `action` is something only the user can do outside braid (an install, a login); the PM or a coordinator opens one. `look`: a look request or an FYI, which blocks nothing (an older braid skips a record of this kind). */
export const KINDS = ["review", "question", "decision", "plan", "action", "look"] as const;

/** The most likely answers a request may carry, lettered A to D in order. */
export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;
/** The longest context a request may carry (Markdown). */
export const CONTEXT_MAX = 4000;
export type Kind = (typeof KINDS)[number];

/** Who opened a request: the braid's coordinator, or the programme manager asking the user itself. */
export type Asker = "coordinator" | "pm";

/** Whom a request is for: the user, the PM, another braid's coordinator by its four-digit number, or `self` (a timed wait: the asker waits until a time, 0075/G). */
export type To = "user" | "pm" | "self" | (string & {});

/** A braid number as an addressee. */
export const BRAID_TO = /^\d{4}$/;

/** The addressee of a timed wait: no one is asked; the asker waits on purpose until its `time:` "done when", and the board's time wake ends it. */
export const SELF = "self";

/** Who did something to a request. */
export type Who = "user" | "pm" | "coordinator" | "board";

export const STATES = ["open", "answered", "withdrawn", "met"] as const;
/** `answered`, `withdrawn` (with a reason) and `met` (its "done when" held) are final. */
export type State = (typeof STATES)[number];

/** `eta`: the addressee's estimate (its time in `text`, its why in `reason`); `reminded`: the board sent a reminder (`text`: to whom), or, with a `reason`, escalated a missed estimate. */
export const EVENTS = ["opened", "forwarded", "answered", "withdrawn", "met", "eta", "reminded"] as const;
export type EventKind = (typeof EVENTS)[number];

export interface RequestEvent {
  readonly event: EventKind;
  /** ISO time. */
  readonly at: string;
  readonly by: Who;
  /** The answer, the forward's note, the reason it was withdrawn or met, the estimate (ISO), to whom a reminder went. */
  readonly text?: string;
  /** The PM's reason, when the PM answered for the user (filled by 0070/B); an estimate's why; an escalation's cause. */
  readonly reason?: string;
  /** On the `opened` event only (0183/B): what a programme's request is about and whether the braid can't start without it. They ride on the event because an older braid keeps every event whole when it rewrites the file, while it drops top-level fields it doesn't know. */
  readonly about?: string;
  readonly beforeStart?: true;
}

/** The record's branch. */
export const REQUESTS_BRANCH = "braid-records";
/** Its name before 0191/B. A braid from before still writes it; this one only reads it and takes in what it finds (src/braids/gitbranch.ts). */
export const OLD_REQUESTS_BRANCH = "braid-requests";
const FOLDER = "requests";
/** The items' lifecycle files on the same branch (src/braids/lifecycle.ts). */
export const LIFECYCLE_FOLDER = "lifecycle";
/** The folder of the hold records beside the requests (0162/C, src/braids/holdrecord.ts). */
export const HOLDS_FOLDER = "holds";
/** The folder of the hand-offs beside the requests (0193/A, src/braids/handoffs.ts). */
export const HANDOFFS_FOLDER = "handoffs";
/** `q-` and four lowercase letters or digits; a new one has a letter (`newCode`), an older one may not. */
export const CODE = /^q-[a-z0-9]{4,}$/;

export interface Request {
  /** `q-7f3k`: the file name without `.json`. */
  readonly code: string;
  /** The item: `0015` or `0015/C`; for a programme request `pm/<slug>`. */
  readonly id: string;
  /** Its two spoken words (`yellow bear`), unique among the project's open requests when it opened (src/braids/words.ts); absent on a record written before. */
  readonly words?: string;
  /** Who asks: a record without it is the coordinator's. */
  readonly by?: Asker;
  readonly kind: Kind;
  /** One line: what is needed. */
  readonly text: string;
  /** What the question is about (Markdown, at most `CONTEXT_MAX` characters), when given (`ask --context`). */
  readonly context?: string;
  /** One to four likely answers, lettered A to D in order (`ask --option`), when given. */
  readonly options?: readonly string[];
  /** The stop case the request comes from (`ask --key`), when given. */
  readonly key?: string;
  /** When it was opened, ISO (the `opened` event's time). */
  readonly at: string;
  /** The asking thread (its id), when given. */
  readonly thread: string | null;
  /** A review request: the PR and the head commit handed over. */
  readonly pr?: number;
  readonly head?: string;
  /** Whom it is for: `pm` (the programme manager answers first), `user`, or another braid's coordinator by its number (`0042`); `user` once forwarded. Without it, the user's. */
  readonly to?: To;
  /** The PM's thread (id) of a request to the PM, from the brief's `PM-run (thread <id>)` line. */
  readonly pm?: string;
  /** When the PM forwarded it to the user (`braid forward`), ISO: the `forwarded` event. */
  readonly forwarded?: string;
  /** The PM's note with the forward. */
  readonly note?: string;
  /** When it is done: `answered` (the default), `pr:<n>` merged, `braid:<number>` merged into main, `time:<iso>`, or `t3:<thread>[/<request>]` (T3 no longer shows the approval or question; the board closes it, 0086/K). */
  readonly doneWhen: string;
  /** The estimate (ISO): the newest `eta` event's, else the field; null until set. */
  readonly eta: string | null;
  readonly state: State;
  readonly events: readonly RequestEvent[];
  /** A queued record (`braid queue`, 0145): the braid waits on purpose for `for` (the PM's go), until `until` (ISO) or open-ended. Stored with `to: self`, so an older braid reads it as a timed wait: no user need, no reminder. */
  readonly queue?: Queue;
  /** What a programme's request is about (`ask pm/<slug> --about`, 0183/B): a braid (`0004`), a strand (`0004/B`) or a plan row (`P82`); absent: the programme's own. Read from the `opened` event, which an older braid's rewrite keeps whole. */
  readonly about?: string;
  /** The braid can't start without the answer (`ask --before-start`, 0183/B): it stays in the panel while the braid is queued, held or not started. */
  readonly beforeStart?: true;
}

/** What `about` may name: a braid number, a strand of one, or a plan row (`P` and digits). */
export const ABOUT = /^(?:\d{4}(?:\/[A-Z]{1,2})?|P\d+)$/;

/** What a queued braid waits for: the PM's go (0135 adds more), and until when. */
export interface Queue {
  readonly for: "pm";
  /** ISO; null: no until time. */
  readonly until: string | null;
}

/** The "done when" of a queued record without an until time: no condition an older reader knows, so it stays open until lifted. */
export const QUEUE_OPEN = "queued";

/** What a caller gives to open a request; the rest comes from the record. */
export type NewRequest = Omit<Request, "code" | "words" | "forwarded" | "note" | "doneWhen" | "eta" | "state" | "events"> & { readonly doneWhen?: string };

/** A request file that can't be read: reported and skipped. */
export interface RecordProblem {
  readonly file: string;
  readonly message: string;
}

/** What `gh pr view --json state,headRefOid` says of a PR; `headRefOid` is the full commit sha, as stored in a review request's `head`. null: GitHub couldn't be read. */
export type PrNow = { readonly state: string; readonly headRefOid: string } | null;

/** The JSON on the branch: the fields fixed at opening, then the events. */
interface RecordFile {
  readonly code: string;
  readonly item: string;
  readonly kind: Kind;
  readonly text: string;
  readonly context?: string;
  readonly options?: readonly string[];
  readonly words?: string;
  readonly key?: string;
  readonly by: Asker;
  readonly thread: string | null;
  readonly to: string;
  readonly pm?: string;
  readonly doneWhen: string;
  readonly pr?: number;
  readonly head?: string;
  readonly eta: string | null;
  readonly events: readonly RequestEvent[];
  readonly queue?: Queue;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const FINAL: Readonly<Partial<Record<EventKind, State>>> = { answered: "answered", withdrawn: "withdrawn", met: "met" };

function toFile(r: Request): RecordFile {
  return {
    code: r.code,
    item: r.id,
    kind: r.kind,
    text: r.text,
    ...(r.context === undefined ? {} : { context: r.context }),
    ...(r.options === undefined ? {} : { options: r.options }),
    ...(r.words === undefined ? {} : { words: r.words }),
    ...(r.key === undefined ? {} : { key: r.key }),
    by: askerOf(r),
    thread: r.thread,
    to: r.events.some((e) => e.event === "forwarded") ? "pm" : (r.to ?? "user"),
    ...(r.pm === undefined ? {} : { pm: r.pm }),
    doneWhen: r.doneWhen,
    ...(r.pr === undefined ? {} : { pr: r.pr }),
    ...(r.head === undefined ? {} : { head: r.head }),
    eta: r.eta,
    events: r.events,
    ...(r.queue === undefined ? {} : { queue: r.queue }),
  };
}

const serialise = (r: Request): string => `${JSON.stringify(toFile(r), null, 2)}\n`;

/** The request a file holds, its state and the fields its events set; a problem when it doesn't parse. */
export function parseRecord(file: string, text: string): Request | RecordProblem {
  const bad = (message: string): RecordProblem => ({ file, message });
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (error) {
    return bad(`not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isObj(v)) {
    return bad("not a JSON object");
  }
  const code = v["code"];
  if (typeof code !== "string" || !CODE.test(code) || file !== `${FOLDER}/${code}.json`) {
    return bad(`code ${JSON.stringify(code)} doesn't match the file name`);
  }
  if (typeof v["item"] !== "string" || typeof v["text"] !== "string" || !KINDS.includes(v["kind"] as Kind)) {
    return bad("needs item, kind and text");
  }
  const events = Array.isArray(v["events"]) ? v["events"] : [];
  if (!events.every((e) => isObj(e) && EVENTS.includes(e["event"] as EventKind) && typeof e["at"] === "string" && typeof e["by"] === "string")) {
    return bad("an event needs event, at and by");
  }
  const list = events as RequestEvent[];
  const opened = list.find((e) => e.event === "opened");
  if (opened === undefined) {
    return bad("no opened event");
  }
  const forward = list.findLast((e) => e.event === "forwarded");
  const final = list.findLast((e) => FINAL[e.event] !== undefined);
  const by = v["by"] === "pm" ? "pm" : "coordinator";
  // Without `to`, the request is the user's, as before the record.
  const options = v["options"];
  const to = forward !== undefined ? "user" : v["to"] === "pm" || v["to"] === SELF || (typeof v["to"] === "string" && BRAID_TO.test(v["to"])) ? (v["to"] as string) : undefined;
  return {
    code,
    id: v["item"],
    ...(typeof v["words"] === "string" && WORDS.test(v["words"]) ? { words: v["words"] } : {}),
    ...(by === "pm" ? { by } : {}),
    kind: v["kind"] as Kind,
    text: v["text"],
    // Both are optional and read leniently: a malformed one is left out, the request still reads.
    ...(typeof v["context"] === "string" ? { context: v["context"] } : {}),
    ...(Array.isArray(options) && options.length > 0 && options.length <= OPTION_LETTERS.length && options.every((o) => typeof o === "string") ? { options: options as string[] } : {}),
    ...(typeof v["key"] === "string" ? { key: v["key"] } : {}),
    at: opened.at,
    thread: typeof v["thread"] === "string" ? v["thread"] : null,
    ...(typeof v["pr"] === "number" ? { pr: v["pr"] } : {}),
    ...(typeof v["head"] === "string" ? { head: v["head"] } : {}),
    ...(to === undefined ? {} : { to }),
    ...(typeof v["pm"] === "string" ? { pm: v["pm"] } : {}),
    ...(forward === undefined ? {} : { forwarded: forward.at, ...(forward.text === undefined ? {} : { note: forward.text }) }),
    doneWhen: typeof v["doneWhen"] === "string" ? v["doneWhen"] : "answered",
    eta: list.findLast((e) => e.event === "eta")?.text ?? (typeof v["eta"] === "string" ? v["eta"] : null),
    state: final === undefined ? "open" : (FINAL[final.event] ?? "open"),
    events: list,
    ...queueOf(v["queue"], to),
    // From the opened event, read leniently (0183/B): a malformed `about` is left out and the request reads as the programme's own.
    ...(typeof opened.about === "string" && ABOUT.test(opened.about) ? { about: opened.about } : {}),
    ...(opened.beforeStart === true ? { beforeStart: true as const } : {}),
  };
}

/** A record's queue, read leniently: only on a record to `self`, for the PM, with an until time or none. */
function queueOf(v: unknown, to: string | undefined): { readonly queue?: Queue } {
  if (to !== SELF || !isObj(v) || v["for"] !== "pm") {
    return {};
  }
  const until = typeof v["until"] === "string" && !Number.isNaN(Date.parse(v["until"])) ? v["until"] : null;
  return { queue: { for: "pm", until } };
}

export const isRecordProblem = (r: Request | RecordProblem): r is RecordProblem => "message" in r;

/**
 * Two versions of one request file, when an offline commit is replayed over a remote change: the remote's
 * fields with both event lists, each event once, in time order. No event is lost.
 */
export function mergeRecord(path: string, ours: string, theirs: string): string {
  const a = parseRecord(path, ours);
  const b = parseRecord(path, theirs);
  if (isRecordProblem(b)) {
    return ours;
  }
  if (isRecordProblem(a)) {
    return theirs;
  }
  const seen = new Set<string>();
  const keyOf = (e: RequestEvent): string => JSON.stringify([e.event, e.at, e.by, e.text ?? "", e.reason ?? ""]);
  const events = [...b.events, ...a.events].filter((e) => {
    const k = keyOf(e);
    return seen.has(k) ? false : (seen.add(k), true);
  });
  events.sort((x, y) => x.at.localeCompare(y.at));
  // A delivery mark stays behind the closing event it was written for: by time alone, the mark of one answer could land behind the
  // other side's newer answer and hide that one's wake (0194/B).
  const about = new Map([...endings(a), ...endings(b)].flatMap((g) => g.marks.map((m) => [keyOf(m), keyOf(g.event)] as const)));
  const rest = events.filter((e) => !about.has(keyOf(e)));
  return serialise({ ...b, events: events.filter((e) => about.has(keyOf(e))).reduce((all, m) => place(all, m, all.find((e) => keyOf(e) === about.get(keyOf(m)))), rest) });
}

/** A closing event of a request and the delivery marks written for it. */
export interface Closed {
  readonly event: RequestEvent;
  readonly marks: readonly RequestEvent[];
}

const isFinal = (e: RequestEvent): boolean => FINAL[e.event] !== undefined;

/** Every closing event of a request, oldest first: more than one once an answer was changed, or a withdrawn or met request answered late (0194/B). */
export function endings(r: Pick<Request, "events">): Closed[] {
  const out: { event: RequestEvent; marks: RequestEvent[] }[] = [];
  for (const e of r.events) {
    if (isFinal(e)) {
      out.push({ event: e, marks: [] });
    } else if (e.event === "reminded" && DELIVERY.has(e.text ?? "")) {
      out.at(-1)?.marks.push(e);
    }
  }
  return out;
}

/** The events with `mark` put behind the closing event `of`, in time order, and before the next closing event. */
function place(events: readonly RequestEvent[], mark: RequestEvent, of: RequestEvent | undefined): RequestEvent[] {
  let i = of === undefined ? events.length : events.indexOf(of) + 1;
  for (let e = events[i]; e !== undefined && !isFinal(e) && e.at <= mark.at; e = events[i]) {
    i++;
  }
  return [...events.slice(0, i), mark, ...events.slice(i)];
}

/** The record branch: requests and, beside them, the items' lifecycle (src/braids/lifecycle.ts), the holds (src/braids/holdrecord.ts), the snoozes (src/braids/snooze.ts) and the hand-offs (src/braids/handoffs.ts), with one lock, fetch and replay. */
export const REQUESTS: BranchSpec = {
  branch: REQUESTS_BRANCH,
  old: OLD_REQUESTS_BRANCH,
  folders: [FOLDER, LIFECYCLE_FOLDER, HOLDS_FOLDER, SNOOZES_FOLDER, HANDOFFS_FOLDER],
  lock: "requests",
  what: "the requests record",
  noun: "request",
  merge: (path, ours, theirs) => (path.startsWith(`${LIFECYCLE_FOLDER}/`) ? mergeLifecycle(path, ours, theirs) : path.startsWith(`${HOLDS_FOLDER}/`) ? mergeHoldFile(path, ours, theirs) : path.startsWith(`${SNOOZES_FOLDER}/`) ? mergeSnoozeFile(path, ours, theirs) : isHandoffPath(path) ? mergeHandoff(ours, theirs) : mergeRecord(path, ours, theirs)),
  onDemand: (path) => isHandoffPath(path),
};

/** A hand-off's file on the record branch. */
export const isHandoffPath = (path: string): boolean => path.startsWith(`${HANDOFFS_FOLDER}/`);

/** Two hand-offs written under one name on two machines, one of them offline: both texts, in one file. */
const mergeHandoff = (ours: string, theirs: string): string => (theirs.includes(ours) ? theirs : ours.includes(theirs) ? ours : `${theirs.trimEnd()}\n\n${ours.trimEnd()}\n`);

/** A request's file on the record branch (the branch also holds `lifecycle/`). */
const isRequestPath = (path: string): boolean => path.startsWith(`${FOLDER}/`);

/** Who asked; an old record without `by` is the coordinator's. */
export const askerOf = (r: Pick<Request, "by">): Asker => r.by ?? "coordinator";

/** `pm/<slug>`: the id of a programme request; the slug, or null for any other id. */
export const programmeOf = (id: string): string | null => /^pm\/(.+)$/.exec(id)?.[1] ?? null;

const same = (r: Request, id: string, by: Asker | undefined): boolean => r.id === id && (by === undefined || askerOf(r) === by);

/** A wait: a request to another braid's coordinator (`to` a braid number), or a timed wait (`to: self`). Neither asks the user. */
export const isWait = (r: Pick<Request, "to">): boolean => r.to !== undefined && (BRAID_TO.test(r.to) || r.to === SELF);

/** A timed wait (`braid ask <id> "<why>" --to self --done-when time:<iso>`): the asker waits on purpose until a time. */
export const isTimedWait = (r: Pick<Request, "to">): boolean => r.to === SELF;

/** A queued record (`braid queue`, 0145): the braid waits on purpose for its PM's go. An older braid reads it as a timed wait. */
export const isQueued = (r: Pick<Request, "to"> & { readonly queue?: Queue | undefined }): r is Pick<Request, "to"> & { readonly queue: Queue } => r.to === SELF && r.queue !== undefined;

/** Whether a new request replaces an open one of its asker on its item: a wait a wait to the same braid, a timed wait a timed wait of the same thread (another thread's stays; a queued record replaces any), a review a review. A question replaces nothing. */
const replaces = (r: Request, next: Pick<Request, "to" | "kind" | "thread">): boolean => (isWait(next) && r.to === next.to && (!isTimedWait(r) || r.thread === next.thread)) || (next.kind === "review" && r.kind === "review");

/** A queued record replaces its asker's open queued records and timed waits on any item of the braid (0145). */
const queueReplaces = (r: Request, next: NewRequest): boolean => isQueued(next) && isTimedWait(r) && askerOf(r) === askerOf(next) && r.id.slice(0, 4) === next.id.slice(0, 4);

/** Every request and the files that can't be read, from texts by path. */
function parseAll(texts: ReadonlyMap<string, string>): { requests: Request[]; problems: RecordProblem[] } {
  const requests: Request[] = [];
  const problems: RecordProblem[] = [];
  for (const [path, text] of texts) {
    const r = parseRecord(path, text);
    if (isRecordProblem(r)) {
      problems.push(r);
    } else {
      requests.push(r);
    }
  }
  requests.sort((a, b) => a.at.localeCompare(b.at) || a.code.localeCompare(b.code));
  return { requests, problems };
}

/** Every file in a write's view of the branch, read with one `git cat-file --batch`. */
export function viewAll(view: BranchView): { requests: Request[]; problems: RecordProblem[] } {
  const paths = view.paths().filter(isRequestPath);
  const texts = view.readMany(paths);
  return parseAll(new Map(paths.flatMap((p, i) => (texts[i] === null || texts[i] === undefined ? [] : [[p, texts[i]] as const]))));
}

/**
 * A new code, unused on the branch, with at least one letter: four digits would read as a braid number.
 * `random` is replaced in tests.
 */
export function newCode(taken: (code: string) => boolean, random: (size: number) => Uint8Array = randomBytes): string {
  for (let size = 4; ; size++) {
    for (let tries = 0; tries < 20; tries++) {
      const code = `q-${[...random(size)].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("")}`;
      if (/[a-z]/.test(code.slice(2)) && !taken(code)) {
        return code;
      }
    }
  }
}

const pathOf = (code: string): string => `${FOLDER}/${code}.json`;

/** The whole record from the local refs (no fetch): every request, open or closed, and the files that can't be read. */
export function loadRecord(root: string): { requests: Request[]; problems: RecordProblem[] } {
  // The refs are one process; the files are read again only when a tip moved.
  const at = tips(root, REQUESTS);
  const key = tipsKey(at);
  const cached = records.get(root);
  if (cached !== undefined && cached.key === key) {
    return cached.record;
  }
  const all = [...currentFiles(root, REQUESTS, at)];
  const files = all.filter(([path]) => isRequestPath(path));
  // The lifecycle files of the same branch are read next by `loadLifecycle` in most commands: one process for both. The hand-offs, long texts, are left out.
  const texts = readBlobs(root, files.map(([, blob]) => blob), all.filter(([path]) => !isRequestPath(path) && !isHandoffPath(path)).map(([, blob]) => blob));
  const record = parseAll(new Map(files.flatMap(([path], i) => (texts[i] === null || texts[i] === undefined ? [] : [[path, texts[i]] as const]))));
  records.set(root, { key, record });
  return record;
}

/** `loadRecord` for the board: the same record, read without blocking the process. */
export async function loadRecordAsync(root: string): Promise<{ requests: Request[]; problems: RecordProblem[] }> {
  const at = await tipsAsync(root, REQUESTS);
  const key = tipsKey(at);
  const cached = records.get(root);
  if (cached !== undefined && cached.key === key) {
    return cached.record;
  }
  const files = [...(await currentFilesAsync(root, REQUESTS, at))].filter(([path]) => isRequestPath(path));
  const texts = await catBatch(root, files.map(([, blob]) => blob));
  const record = parseAll(new Map(files.flatMap(([path], i) => (texts[i] === null || texts[i] === undefined ? [] : [[path, texts[i]] as const]))));
  records.set(root, { key, record });
  return record;
}

/** The last record read per root, with the tips it was read at. */
const records = new Map<string, { key: string; record: { requests: Request[]; problems: RecordProblem[] } }>();

/** The open requests, from the local refs. */
export function loadRequests(root: string): Request[] {
  return loadRecord(root).requests.filter((r) => r.state === "open");
}

/** One write to the record, holding its lock. */
function writeRecord(root: string, change: (view: BranchView) => { files: Map<string, string>; message: string }): WriteResult {
  return lockedBranch(root, REQUESTS, () => writeBranchUnlocked(root, REQUESTS, change));
}

/** `writeRecord` for the board: waits for the lock and runs every `git` call without blocking the process. */
async function writeRecordAsync(root: string, change: (view: BranchView) => { files: Map<string, string>; message: string; click?: string | undefined }): Promise<WriteResult> {
  return lockedBranchAsync(root, REQUESTS, () => writeBranchUnlockedAsync(root, REQUESTS, change));
}

/** An open request with its `opened` event, as `openRequest` writes it; `code` given or empty, `words` when given. Also for demos and tests. */
export function newRecord(request: NewRequest & { readonly code?: string; readonly words?: string }): Request {
  const { doneWhen, code, words, ...fields } = request;
  return { ...fields, code: code ?? "", ...(words === undefined ? {} : { words }), doneWhen: doneWhen ?? (request.pr === undefined ? "answered" : `pr:${request.pr}`), eta: null, state: "open", events: [{ event: "opened", at: request.at, by: askerOf(request), ...(request.about === undefined ? {} : { about: request.about }), ...(request.beforeStart === true ? { beforeStart: true as const } : {}) }] };
}

const withEvent = (r: Request, e: RequestEvent): Request => ({ ...r, events: [...r.events, e] });

/** The words the open requests hold: a new request may not take them; a closed request's words are free again. */
export const takenWords = (requests: readonly Pick<Request, "words" | "state">[]): Set<string> => new Set(requests.flatMap((r) => (r.state === "open" && r.words !== undefined ? [r.words] : [])));

/**
 * Opens a request and returns its code and handle (`yellow-bear-5asx`). Its words are picked inside the write, against
 * the open requests on the branch as it is then, so two requests opened at once never share them. Any number stay open per
 * item and asker: only a wait (to the same braid, or a timed wait) or a review withdraws its asker's earlier one on the item,
 * "replaced by <handle>"; a question withdraws nothing, and the other asker's stays.
 * `replaced`: the handles of those withdrawn. `peek` sees the branch as fetched, for what the caller would otherwise
 * read again after the write (0097/C).
 */
export function openRequest(root: string, request: NewRequest, peek?: (view: BranchView) => void): { readonly code: string; readonly handle: string; readonly replaced: readonly string[]; readonly pushed: boolean; readonly unsure?: true; readonly warning: string | null } {
  let code = "";
  let words: string | undefined;
  let replaced: string[] = [];
  const result = writeRecord(root, (view) => {
    peek?.(view);
    const all = viewAll(view).requests;
    code = newCode((c) => view.has(pathOf(c)));
    const open = takenWords(all);
    words = pickWords(code, (w) => open.has(w));
    const by = askerOf(request);
    const files = new Map<string, string>();
    const handle = handleOf({ code, ...(words === undefined ? {} : { words }) });
    const old = all.filter((r) => r.state === "open" && ((same(r, request.id, by) && replaces(r, request)) || queueReplaces(r, request)));
    replaced = old.map(handleOf);
    for (const r of old) {
      files.set(pathOf(r.code), serialise(withEvent(r, { event: "withdrawn", at: request.at, by, text: `replaced by ${handle}` })));
    }
    files.set(pathOf(code), serialise(newRecord({ ...request, code, ...(words === undefined ? {} : { words }) })));
    return { files, message: `docs(requests): ${request.id} ${request.kind} ${code}` };
  });
  return { code, handle: handleOf({ code, ...(words === undefined ? {} : { words }) }), replaced, pushed: result.pushed, ...(result.unsure === true ? { unsure: true as const } : {}), warning: result.warning };
}

/**
 * `openRequest` for the board, opening only when no open request has the same "done when" (0086/K: a T3 approval or question
 * is one request however many refreshes or board restarts see it). Checked inside the write, against the branch as it is then.
 * Null: one is open already; nothing written.
 */
export async function openUniqueAsync(root: string, request: NewRequest & { readonly doneWhen: string }): Promise<{ readonly code: string; readonly handle: string; readonly warning: string | null } | null> {
  let code = "";
  let words: string | undefined;
  let dup = false;
  const result = await writeRecordAsync(root, (view) => {
    const all = viewAll(view).requests;
    dup = all.some((r) => r.state === "open" && r.doneWhen === request.doneWhen);
    if (dup) {
      return { files: new Map(), message: "" };
    }
    code = newCode((c) => view.has(pathOf(c)));
    const open = takenWords(all);
    words = pickWords(code, (w) => open.has(w));
    return { files: new Map([[pathOf(code), serialise(newRecord({ ...request, code, ...(words === undefined ? {} : { words }) }))]]), message: `docs(requests): ${request.id} ${request.kind} ${code}` };
  });
  return dup ? null : { code, handle: handleOf({ code, ...(words === undefined ? {} : { words }) }), warning: result.warning };
}

/** A T3 "done when" (0086/K): `t3:<thread>` (the thread's pending approvals) or `t3:<thread>/<request id>` (one pending question). */
export const T3_DONE = "t3:";

/** The thread and, for a question, the request id of a T3 "done when"; null for any other. */
export function t3DoneOf(doneWhen: string | undefined): { readonly thread: string; readonly request: string | null } | null {
  if (typeof doneWhen !== "string" || !doneWhen.startsWith(T3_DONE)) {
    return null;
  }
  const rest = doneWhen.slice(T3_DONE.length);
  // A thread id has no slash (a UUID, or T3's percent-encoded delegated-task id); a request id may.
  const slash = rest.indexOf("/");
  const thread = slash < 0 ? rest : rest.slice(0, slash);
  return thread === "" ? null : { thread, request: slash < 0 ? null : rest.slice(slash + 1) || null };
}

/** The "done when" of a thread's approvals, or of one of its questions. */
export const t3Done = (thread: string, request?: string): string => `${T3_DONE}${thread}${request === undefined ? "" : `/${request}`}`;

/** Whether a request is a T3 approval or question (0086/K): approved or answered in T3, never in braid. */
export const isT3Request = (r: { readonly doneWhen?: string | undefined }): boolean => t3DoneOf(r.doneWhen) !== null;

/** How a request ends: its final state, who ended it, and why or the answer. */
export interface Ending {
  readonly state: "answered" | "withdrawn" | "met";
  readonly who: Who;
  readonly text?: string;
  /** The PM's reason, when the PM answered for the user. */
  readonly reason?: string;
  readonly at?: string;
  /** Also record the answer's wake as delivered (`ANSWER_WOKEN`), in the same write: nobody is to be woken (an acknowledgement). */
  readonly woken?: true;
  /** An answer given by `braid answer` or the board's page: record who must still hear it (`owedEvents`). */
  readonly tell?: Tell;
}

/** Who records an answer and who else follows the request. */
export interface Tell {
  /** The thread recording it, when known: that thread needs no wake. */
  readonly recorder: string | null;
  /** The thread besides the asker's that follows the request (the PM that forwarded it); null when one should but none is found yet; undefined when nobody does. */
  readonly follower: (r: Request) => string | null | undefined;
}

/**
 * Why an answer's wake wasn't delivered. A failure's reason on the record is one of these and nothing else (a `sent` mark
 * written by the reader's own thread has the fixed `recorded in that thread`): the record is pushed with the project,
 * which may be public, and an error's own words can name paths, users and hosts (they go to the board's log only).
 */
export const REASONS = {
  noThread: "no asking thread",
  noCoordinator: "no coordinator thread",
  archived: "thread archived",
  held: "braid held",
  failed: "send failed",
  timedOut: "send timed out",
  tooLate: "too late",
} as const;
export type Reason = (typeof REASONS)[keyof typeof REASONS];

/** Whom an answer reaches by a wake: the asking thread, and the `follower` of the request. */
export type Reader = "asker" | "follower";
export const READERS: readonly Reader[] = ["asker", "follower"];

/** The texts of the `reminded` events that say where an answer's wake stands, per reader. */
const MARKS: Readonly<Record<Reader, { readonly due: string; readonly sent: string; readonly failed: string }>> = {
  asker: { due: "answer to send to the asking thread", sent: "answer sent to the asking thread", failed: "answer not delivered to the asking thread" },
  follower: { due: "answer to send to the PM or coordinator thread", sent: "answer sent to the PM or coordinator thread", failed: "answer not delivered to the PM or coordinator thread" },
};

/** The answer an acknowledged look or FYI records: seen by the user, nothing to say (0084/C). */
export const ACKNOWLEDGED = "Acknowledged";
/** The reason a request the user dismissed without an answer is withdrawn with (0084/C). */
export const DISMISSED = "dismissed by the user without an answer";

/** How the user closed a request without answering it: acknowledged (a look, seen) or dismissed; null for any other ending. */
export function outcomeOf(r: Pick<Request, "state" | "kind" | "events">): "acknowledged" | "dismissed" | null {
  const e = closing(r);
  if (e === null || e.by !== "user") {
    return null;
  }
  return r.state === "answered" && r.kind === "look" && e.text === ACKNOWLEDGED ? "acknowledged" : r.state === "withdrawn" && e.text === DISMISSED ? "dismissed" : null;
}

/** The user dismisses a request: withdrawn, with no answer. The asking thread is told once (src/board/wake.ts). */
export const dismissEnding = (): Ending => ({ state: "withdrawn", who: "user", text: DISMISSED });

/** The user acknowledges a look or an FYI: answered, and no one is woken. Any other kind is refused by the caller. */
export const acknowledgeEnding = (): Ending => ({ state: "answered", who: "user", text: ACKNOWLEDGED, woken: true });

/** The event an ending appends. */
const endEvent = (e: Ending, at: string): RequestEvent => ({ event: e.state, at: e.at ?? at, by: e.who, ...(e.text === undefined ? {} : { text: e.text }), ...(e.reason === undefined ? {} : { reason: e.reason }) });

/**
 * Replaces the context of the open request `code` in place (its code, handle and events stay): the cleanup request's list changed, the request did not.
 * Nothing open under that code: no write.
 */
export function setContext(root: string, code: string, context: string): { readonly found: boolean; readonly warning: string | null } {
  if (!loadRequests(root).some((r) => r.code === code)) {
    return { found: false, warning: null };
  }
  const result = writeRecord(root, (view) => {
    const files = new Map<string, string>();
    for (const r of viewAll(view).requests.filter((x) => x.state === "open" && x.code === code)) {
      files.set(pathOf(code), serialise({ ...r, context }));
    }
    return { files, message: `docs(requests): ${code} context updated` };
  });
  return { found: result.commit !== null, warning: result.warning };
}

/**
 * Closes the item's open request of this asker (without `by`: of both) with an event, never a delete; true
 * when there was one. `end` may depend on the request (a review is met, a question withdrawn). A request `keep` holds
 * true for stays open (`start` and `accept` keep those that are `awaited`).
 */
export function closeRequest(root: string, id: string, by: Asker | undefined, end: Ending | ((r: Request) => Ending), keep: (r: Request) => boolean = () => false): { readonly found: boolean; readonly warning: string | null } {
  const closes = (r: Request): boolean => same(r, id, by) && !keep(r);
  // Nothing to close: no lock, no write (start and accept call this on every item).
  if (!loadRequests(root).some(closes)) {
    return { found: false, warning: null };
  }
  const at = new Date().toISOString();
  const result = writeRecord(root, (view) => ({ files: closedFiles(view, closes, end, at), message: `docs(requests): ${id} closed` }));
  return { found: result.commit !== null, warning: result.warning };
}

/** The files that close every open request `closes` picks in a write's view, as `closeRequest` writes them; also for a write that records more with them. */
export function closedFiles(view: BranchView, closes: (r: Request) => boolean, end: Ending | ((r: Request) => Ending), at: string = new Date().toISOString()): Map<string, string> {
  const files = new Map<string, string>();
  for (const r of viewAll(view).requests.filter((x) => x.state === "open" && closes(x))) {
    files.set(pathOf(r.code), serialise(withEvent(r, endEvent(typeof end === "function" ? end(r) : end, at))));
  }
  return files;
}

/**
 * Lifts the open queued records of braid `number` (on the braid or any of its items, 0145): each is met, by `who`, with
 * `text` (`lifted by the PM`, `launched worker 0042/C`). Nothing open: no lock, no write. The handles lifted.
 */
/** `known`: the open requests, when the caller has just read them. */
export function liftQueue(root: string, number: string, who: Who, text: string, at: Date = new Date(), known?: readonly Request[]): { readonly lifted: readonly string[]; readonly warning: string | null } {
  const lifts = (r: Request): boolean => r.state === "open" && isQueued(r) && r.id.slice(0, 4) === number;
  if (!(known ?? loadRequests(root)).some(lifts)) {
    return { lifted: [], warning: null };
  }
  const lifted: string[] = [];
  const result = writeRecord(root, (view) => {
    const files = new Map<string, string>();
    lifted.length = 0;
    for (const r of viewAll(view).requests.filter(lifts)) {
      lifted.push(handleOf(r));
      files.set(pathOf(r.code), serialise(withEvent(r, { event: "met", at: at.toISOString(), by: who, text })));
    }
    return { files, message: `docs(requests): ${number} queue lifted` };
  });
  return { lifted, warning: result.warning };
}

/**
 * Ends one request by its code. Inside the write it is checked again: a request already closed (by
 * someone else meanwhile, too) is left as it is and returned with `ended: false`. Null: no such code.
 * `over`: a changed or late answer (0194/B), the time of the closing event the caller saw: written only while that is still the newest one.
 */
export function endRequest(root: string, code: string, end: Ending | ((r: Request) => Ending), over?: string): { readonly request: Request; readonly ended: boolean; readonly warning: string | null } | null {
  const job = endJob(code, end, over);
  return job.outcome(writeRecord(root, job.change));
}

/** `endRequest` for the board: the same write, without blocking the process; `click`: the id of the click it records (0204/A). */
export async function endRequestAsync(root: string, code: string, end: Ending | ((r: Request) => Ending), over?: string, click?: string): Promise<{ readonly request: Request; readonly ended: boolean; readonly warning: string | null } | null> {
  const job = endJob(code, end, over);
  return job.outcome(await writeRecordAsync(root, (view) => ({ ...job.change(view), click })));
}

/** The request as `end` closes it, with the marks of who must hear it; `over`: `endRequest`'s. Also how the board shows a click that isn't recorded yet. */
export function closedAs(r: Request, end: Ending | ((r: Request) => Ending), over?: string): Request {
  const given = typeof end === "function" ? end(r) : end;
  // The newest closing event is the last by time (`mergeRecord`): a change sorts behind the one it replaces, and reads as a change (`changed`), also on a clock that runs behind.
  const e = over === undefined ? given : { ...given, at: new Date(Math.max(Date.parse(given.at ?? "") || Date.now(), Date.parse(over) + 1, Date.parse(CHANGES_FROM))).toISOString() };
  const closed = withEvent(r, endEvent(e, new Date().toISOString()));
  const marked = [...(e.woken === true && !(e.tell !== undefined && closed.thread === null) ? [boardMark(e.at, ANSWER_WOKEN)] : []), ...(e.tell === undefined ? [] : owedEvents(closed, e, e.tell))];
  return parseRecord(pathOf(r.code), serialise(marked.reduce(withEvent, closed))) as Request;
}

/** A request as a commit of the record has it; null when it isn't there or can't be read. */
export async function requestAt(root: string, commit: string, code: string): Promise<Request | null> {
  const out = await gitAsync(root, ["show", `${commit}:${pathOf(code)}`]);
  const r = out.status === 0 ? parseRecord(pathOf(code), out.stdout) : null;
  return r === null || isRecordProblem(r) ? null : r;
}

type Change = (view: BranchView) => { files: Map<string, string>; message: string };

function endJob(code: string, end: Ending | ((r: Request) => Ending), over?: string): { change: Change; outcome: (r: WriteResult) => { readonly request: Request; readonly ended: boolean; readonly warning: string | null } | null } {
  let found: Request | null = null;
  let ended = false;
  return {
    change: (view) => {
      const text = view.read(pathOf(code));
      const r = text === null ? null : parseRecord(pathOf(code), text);
      found = r === null || isRecordProblem(r) ? null : r;
      ended = found !== null && (over === undefined ? found.state === "open" : closing(found)?.at === over);
      if (found === null || !ended) {
        return { files: new Map(), message: "" };
      }
      found = closedAs(found, end, over);
      return { files: new Map([[pathOf(code), serialise(found)]]), message: `docs(requests): ${found.id} ${code} ${found.state}` };
    },
    outcome: (result) => {
      const request: Request | null = found;
      return request === null ? null : { request, ended, warning: result.warning };
    },
  };
}

/** A request written already answered, in one write (0086/G: `braid programme close` with no question open). The code is picked inside the write. */
function answeredJob(request: NewRequest, ending: Ending): { change: Change; outcome: (r: WriteResult) => { readonly code: string; readonly warning: string | null } } {
  let code = "";
  return {
    change: (view) => {
      code = newCode((c) => view.has(pathOf(c)));
      const record = withEvent(newRecord({ ...request, code }), endEvent(ending, request.at));
      return { files: new Map([[pathOf(code), serialise(record)]]), message: `docs(requests): ${request.id} ${request.kind} ${code} ${ending.state}` };
    },
    outcome: (result) => ({ code, warning: result.warning }),
  };
}

/** Writes a request that is answered, withdrawn or met from the start, in one write. */
export function recordEnded(root: string, request: NewRequest, ending: Ending): { readonly code: string; readonly warning: string | null } {
  const job = answeredJob(request, ending);
  return job.outcome(writeRecord(root, job.change));
}

/** `recordEnded` for the board: the same write, without blocking the process. */
export async function recordEndedAsync(root: string, request: NewRequest, ending: Ending): Promise<{ readonly code: string; readonly warning: string | null }> {
  const job = answeredJob(request, ending);
  return job.outcome(await writeRecordAsync(root, job.change));
}

/** The event that closed a request, or null while it is open. */
export const closing = (r: Pick<Request, "events">): RequestEvent | null => r.events.findLast((e) => FINAL[e.event] !== undefined) ?? null;

/** The event to append, or what makes it from the request as the write finds it. */
type EventOf = RequestEvent | ((r: Request) => RequestEvent);

/**
 * Appends an event to one open request by its code (`braid eta`, the board's reminders), the `eta` field following
 * an `eta` event. Checked again inside the write: a closed request is left and returned with `added: false`. Null: no such code.
 */
export function addEvent(root: string, code: string, event: EventOf): { readonly request: Request; readonly added: boolean; readonly warning: string | null } | null {
  const job = addJob(code, event);
  return job.outcome(writeRecord(root, job.change));
}

/** `addEvent` for the board: the same write, without blocking the process. */
export async function addEventAsync(root: string, code: string, event: EventOf): Promise<{ readonly request: Request; readonly added: boolean; readonly warning: string | null } | null> {
  const job = addJob(code, event);
  return job.outcome(await writeRecordAsync(root, job.change));
}

function addJob(code: string, make: EventOf): { change: Change; outcome: (r: WriteResult) => { readonly request: Request; readonly added: boolean; readonly warning: string | null } | null } {
  let found: Request | null = null;
  let added = false;
  return {
    change: (view) => {
      const text = view.read(pathOf(code));
      const r = text === null ? null : parseRecord(pathOf(code), text);
      found = r === null || isRecordProblem(r) ? null : r;
      added = found !== null && found.state === "open";
      if (found === null || !added) {
        return { files: new Map(), message: "" };
      }
      const event = typeof make === "function" ? make(found) : make;
      const next = withEvent(event.event === "eta" && event.text !== undefined ? { ...found, eta: event.text } : found, event);
      found = next;
      return { files: new Map([[pathOf(code), serialise(next)]]), message: `docs(requests): ${next.id} ${code} ${event.event}` };
    },
    outcome: (result) => {
      const request: Request | null = found;
      return request === null ? null : { request, added, warning: result.warning };
    },
  };
}

/** The text of the `reminded` event that says the board delivered an answer's wake to the asking thread (src/board/wake.ts). */
export const ANSWER_WOKEN = MARKS.asker.sent;

const boardMark = (at: string | undefined, text: string, reason?: string): RequestEvent => ({ event: "reminded", at: at ?? new Date().toISOString(), by: "board", text, ...(reason === undefined ? {} : { reason }) });

/** The texts of the delivery marks. */
const DELIVERY: ReadonlySet<string> = new Set(READERS.flatMap((reader) => Object.values(MARKS[reader])));

/** Since when an answer can be changed (0194/B). A record that two offline commands closed twice before it reads as it did then. */
const CHANGES_FROM = "2026-12-23T00:00:00.000Z";

/** Whether the newest closing event changed an answer or came after the request was closed (0194/B). */
export const changed = (r: Pick<Request, "events">): boolean => endings(r).length > 1 && (closing(r)?.at ?? "") >= CHANGES_FROM;

/** Whether the asking agent is told of a closing event: an answer or a dismissal, not a withdrawal or a met condition. */
const isTold = (e: RequestEvent): boolean => e.event === "answered" || (e.event === "withdrawn" && e.text === DISMISSED);

/**
 * The request up to its newest answer or dismissal, with that one's marks. Only a record on which an offline withdrawal was replayed behind
 * an answer nobody saw there (0194/B) has more: the withdrawal stands, and the agent still gets the answer it is owed.
 */
export function heard(r: Request): Request {
  const all = changed(r) ? endings(r) : [];
  const last = all.findLastIndex((c) => isTold(c.event));
  const [e, next] = [all[last]?.event, all[last + 1]?.event];
  return e === undefined || next === undefined ? r : { ...r, state: FINAL[e.event] ?? r.state, events: r.events.slice(0, r.events.indexOf(next)) };
}

/** The events that say how the newest answer's wakes stand: after a change, only its own. */
function current(r: Pick<Request, "events">): readonly RequestEvent[] {
  if (!changed(r)) {
    return r.events;
  }
  const { event, marks } = endings(r).findLast((c) => isTold(c.event)) ?? { event: undefined, marks: [] };
  return event === undefined ? [] : [event, ...marks];
}

const marked = (r: Pick<Request, "events">, text: string): RequestEvent | undefined => current(r).findLast((e) => e.event === "reminded" && e.text === text);

/**
 * When a reader was told of a closing event; null: it wasn't. `"unknown"`: an answer without any mark for the asker, as older braids and
 * `braid programme close` record one. An acknowledgement carries the asker's "sent" mark, yet nobody was woken with it.
 */
export function toldAt(c: Closed, reader: Reader): string | "unknown" | null {
  if (reader === "asker" && c.event.by === "user" && c.event.text === ACKNOWLEDGED) {
    return null;
  }
  const own = c.marks.filter((m) => Object.values(MARKS[reader]).includes(m.text ?? ""));
  return own.findLast((m) => m.text === MARKS[reader].sent)?.at ?? (reader === "asker" && own.length === 0 && c.event.event === "answered" ? "unknown" : null);
}

/** Whether the user's changed answer replaced one the PM gave: the PM is told too. */
export const overPm = (r: Pick<Request, "events">): boolean => changed(r) && closing(r)?.by === "user" && endings(r).some((c) => c.event.event === "answered" && c.event.by === "pm");

/** Whether this reader already has the answer: its wake was delivered, or it recorded the answer itself. */
export const answerWoken = (r: Pick<Request, "events">, reader: Reader = "asker"): boolean => marked(r, MARKS[reader].sent) !== undefined;

/** What the record says of a wake still owed to a reader: when it became due, and why the last try didn't go (null: not tried). Null: nothing owed. */
export function owed(r: Pick<Request, "events">, reader: Reader): { readonly at: string; readonly failed: { readonly at: string; readonly reason: string } | null } | null {
  const due = marked(r, MARKS[reader].due);
  const failed = marked(r, MARKS[reader].failed);
  const first = due ?? failed;
  return first === undefined || answerWoken(r, reader) ? null : { at: first.at, failed: failed === undefined ? null : { at: failed.at, reason: failed.reason ?? "" } };
}

/**
 * The marks an answer or a dismissal is recorded with: for each reader that must hear it, "to send", or "sent" when
 * that reader's own thread records it. An acknowledgement tells the asker nothing; the follower hears of it too. A request
 * with no asking thread is recorded at once as not delivered to it, the acknowledged one too.
 */
function owedEvents(r: Request, e: Ending, tell: Tell): RequestEvent[] {
  if (e.state !== "answered" && !(e.state === "withdrawn" && e.who === "user" && e.text === DISMISSED)) {
    return [];
  }
  const follower = tell.follower(r);
  const mark = (reader: Reader, thread: string | null): RequestEvent => (thread !== null && thread === tell.recorder ? boardMark(e.at, MARKS[reader].sent, "recorded in that thread") : boardMark(e.at, MARKS[reader].due));
  const asker = r.thread === null ? [boardMark(e.at, MARKS.asker.failed, REASONS.noThread)] : e.woken === true ? [] : [mark("asker", r.thread)];
  return [...asker, ...(follower === undefined || (follower !== null && follower === r.thread) ? [] : [mark("follower", follower)])];
}

/** Whether a hold or a pause of the asking braid held this reader's wake back at some point, also when a later try failed for another reason. */
export const heldBack = (r: Pick<Request, "events">, reader: Reader): boolean => current(r).some((e) => e.event === "reminded" && e.text === MARKS[reader].failed && e.reason === REASONS.held);

/**
 * Whether a hold or pause kept back a wake this reader still hasn't had: this answer's, or one it replaced before it was sent (0194/B).
 * The release told its threads to stay put, so the message that now takes its place says so too (0190/L).
 */
export function keptBack(r: Pick<Request, "events">, reader: Reader): boolean {
  for (const { marks } of endings(r).reverse()) {
    if (marks.some((e) => e.text === MARKS[reader].sent)) {
      return false;
    }
    if (marks.some((e) => e.text === MARKS[reader].failed && e.reason === REASONS.held)) {
      return true;
    }
  }
  return false;
}

/**
 * Why the record says an answer wasn't delivered, the asker's before the follower's; null when every wake went or is still to be
 * tried. When a hold keeps one back and the PM has it already (0199), it says so.
 */
export function undelivered(r: Pick<Request, "events" | "by">): string | null {
  const asker = owed(r, "asker")?.failed?.reason;
  const follower = owed(r, "follower")?.failed?.reason;
  if (asker === REASONS.held && askerOf(r) !== "pm" && answerWoken(r, "follower")) {
    return `${asker}; the PM was told, the asking thread hears it when the braid resumes`;
  }
  if (asker === undefined && follower === REASONS.held && askerOf(r) === "pm" && answerWoken(r)) {
    return `to the coordinator thread: ${follower}; the PM was told, the coordinator hears it when the braid resumes`;
  }
  return asker ?? (follower === undefined ? null : `to the PM or coordinator thread: ${follower}`);
}

/**
 * A request `start` and `accept` may not close, as the user can see it and it must not vanish under them: the PM asked or
 * forwarded it, or the coordinator asked the user. They close only a coordinator's question the PM was never forwarded
 * from, its waits and its own handover; a stale one of the others is withdrawn with a reason (`braid withdraw`).
 */
export const awaited = (r: Pick<Request, "by" | "forwarded" | "to" | "kind">): boolean => askerOf(r) === "pm" || r.forwarded !== undefined || ((r.to === undefined || r.to === "user") && r.kind !== "review");

/** The open requests of an item that `holds` is true for: by default the ones `awaited` by their record alone. */
export const awaitedOn = (root: string, id: string, holds: (r: Request) => boolean = awaited): Request[] => loadRequests(root).filter((r) => r.id === id && holds(r));

/** An awaited request as `accept` and `start` name it: its handle, kind and who holds it. */
export const heldLine = (r: Pick<Request, "code" | "words" | "kind" | "by" | "forwarded" | "to">): string =>
  `${handleOf(r)} (${kindWord(r.kind)}, with the user: ${askerOf(r) === "pm" ? "the PM asked it" : r.forwarded !== undefined ? "the PM forwarded it" : r.to === "pm" ? "escalated from the PM" : "the coordinator asked it"})`;

/** Whether the record has an undelivered wake that can be sent again: anything but a request with no asking thread. */
export const retryable = (r: Pick<Request, "events">): boolean => READERS.some((reader) => {
  const failed = owed(r, reader)?.failed;
  return failed !== undefined && failed !== null && failed.reason !== REASONS.noThread;
});

type Marked = { readonly request: Request; readonly added: boolean; readonly warning: string | null } | null;

/**
 * Records that an answered or dismissed request's wake was delivered: a `reminded` event by `board` (a kind older braid
 * versions read; on a closed request nothing but the history reads it). Checked again inside the write: a request that is
 * neither, or already carries the mark, is left and returned with `added: false`. Null: no such code.
 */
export function markAnswerWoken(root: string, code: string, at: string, reader: Reader = "asker"): Marked {
  const job = markJob(code, boardMark(at, MARKS[reader].sent), reader);
  return job.outcome(writeRecord(root, job.change));
}

/** `markAnswerWoken` for the board: the same write, without blocking the process. `of`: the time of the answer that was sent, which may have been changed since. */
export async function markAnswerWokenAsync(root: string, code: string, at: string, reader: Reader = "asker", of?: string): Promise<Marked> {
  const job = markJob(code, boardMark(at, MARKS[reader].sent), reader, of);
  return job.outcome(await writeRecordAsync(root, job.change));
}

/** Records why a wake didn't go. The same cause as the last one is not written again, so its time stays the first. */
export async function markAnswerFailedAsync(root: string, code: string, at: string, reader: Reader, reason: Reason, of?: string): Promise<Marked> {
  const job = markJob(code, boardMark(at, MARKS[reader].failed, reason), reader, of);
  return job.outcome(await writeRecordAsync(root, job.change));
}

/** A failed send and a timed-out one are one cause: the first stays, and with it the time its day of retries counts from. */
export const cause = (reason: string | undefined): string | undefined => (reason === REASONS.timedOut ? REASONS.failed : reason);

function markJob(code: string, event: RequestEvent, reader: Reader, of?: string): { change: Change; outcome: (r: WriteResult) => Marked } {
  let found: Request | null = null;
  let added = false;
  return {
    change: (view) => {
      const text = view.read(pathOf(code));
      const r = text === null ? null : parseRecord(pathOf(code), text);
      found = r === null || isRecordProblem(r) ? null : r;
      // The answer was changed while its wake went: the mark belongs to the old one, and the new one stays owed. Why an old one didn't go no longer matters.
      const now = found === null ? null : heard(found);
      const old = found === null || now === null || of === undefined || closing(now)?.at === of ? undefined : endings(found).find((c) => c.event.at === of);
      if (found !== null && old !== undefined) {
        added = event.reason === undefined && !old.marks.some((m) => m.text === event.text);
        found = added ? { ...found, events: place(found.events, event, old.event) } : found;
        return added ? { files: new Map([[pathOf(code), serialise(found)]]), message: `docs(requests): ${found.id} ${code} answer woken` } : { files: new Map(), message: "" };
      }
      added = found !== null && now !== null && (now.state === "answered" || outcomeOf(now) === "dismissed") && !answerWoken(found, reader) && (event.reason === undefined || cause(marked(found, event.text ?? "")?.reason) !== cause(event.reason));
      if (found === null || now === null || !added) {
        return { files: new Map(), message: "" };
      }
      const next = now === found ? withEvent(found, event) : { ...found, events: place(found.events, event, closing(now) ?? undefined) };
      found = next;
      return { files: new Map([[pathOf(code), serialise(next)]]), message: `docs(requests): ${next.id} ${code} ${event.reason === undefined ? "answer woken" : "answer not delivered"}` };
    },
    outcome: (result) => {
      const request: Request | null = found;
      return request === null ? null : { request, added, warning: result.warning };
    },
  };
}

/**
 * Hands a request of the item to the user (`braid forward`): the one `code` names, else the oldest that isn't a wait, with a `forwarded`
 * event and the note. Null when it isn't open or is forwarded already; with `sole` (the request was picked by the item's id) also when the
 * item has more than one still to forward. All checked inside the write.
 */
export function forwardRequest(root: string, id: string, at: string, note: string | undefined, code?: string, sole = false): { readonly request: Request | null; readonly warning: string | null } {
  let out: Request | null = null;
  const result = writeRecord(root, (view) => {
    const waiting = viewAll(view).requests.filter((r) => r.state === "open" && same(r, id, "coordinator") && !isWait(r) && r.forwarded === undefined);
    const old = waiting.find((r) => code === undefined || r.code === code);
    if (old === undefined || (sole && waiting.filter((r) => r.to === "pm").length > 1)) {
      out = null;
      return { files: new Map(), message: "" };
    }
    const next = withEvent(old, { event: "forwarded", at, by: "pm", ...(note === undefined ? {} : { text: note }) });
    out = { ...next, to: "user", forwarded: at, ...(note === undefined ? {} : { note }) };
    return { files: new Map([[pathOf(old.code), serialise(next)]]), message: `docs(requests): ${id} ${old.code} forwarded` };
  });
  return { request: out, warning: result.warning };
}

/** The fields the PR checks read. */
type PrFields = Pick<Request, "kind" | "head" | "pr"> & { readonly doneWhen?: string; readonly to?: To | undefined; readonly queue?: Queue | undefined };

/** The PR a request waits on: a `pr:<n>` "done when", else a review's PR. */
export function conditionPr(request: PrFields): number | undefined {
  const m = /^pr:(\d+)$/.exec(request.doneWhen ?? "");
  return m === null ? request.pr : Number(m[1]);
}

/**
 * A request waiting on a PR is void when the PR is no longer open (in any letter case); a review request
 * also when the PR is at another head (the full sha). A PR that can't be read (null) leaves it.
 */
export function voided(request: PrFields, pr: PrNow): boolean {
  if (pr === null || (request.kind !== "review" && !/^pr:/.test(request.doneWhen ?? ""))) {
    return false;
  }
  return pr.state.toUpperCase() !== "OPEN" || (request.kind === "review" && request.head !== undefined && pr.headRefOid !== request.head);
}

/** How a void request ends: met when its PR merged, withdrawn when it closed or (a review's) its head moved. */
export function voidEnding(request: PrFields, pr: NonNullable<PrNow>): Ending {
  const state = pr.state.toUpperCase();
  const n = conditionPr(request) ?? "";
  if (state === "MERGED") {
    return { state: "met", who: "board", text: `PR #${n} merged` };
  }
  if (state !== "OPEN") {
    return { state: "withdrawn", who: "board", text: `PR #${n} ${state.toLowerCase()}` };
  }
  return { state: "withdrawn", who: "board", text: `PR #${n} head moved to ${pr.headRefOid.slice(0, 7)}` };
}

/** What a "done when" is checked against now. */
export interface Conditions {
  /** What GitHub says of a PR; null when it can't be read. */
  readonly pr: (number: number) => PrNow;
  /** Whether braid `number` is Done on the main branch on origin, `"dropped"` when it was dropped (0162/A); null or absent when it can't be told. */
  readonly braidDone?: (number: string) => boolean | "dropped" | null;
  /** The time a `time:` condition is compared with; the clock when absent. */
  readonly now?: Date;
}

/** The conditions, or only what the PRs are (the rest from the clock). */
export type Check = Conditions | ((number: number) => PrNow);

const conditionsOf = (check: Check): Conditions => (typeof check === "function" ? { pr: check } : check);

/**
 * How an open request ends now, by its "done when": `pr:<n>` (and a review's PR) as `voidEnding` says when
 * the PR is void; `braid:<number>` met when that braid is Done on main, or dropped; `time:<iso>` met once now is at or
 * after it. Null while it doesn't hold, can't be told, or the request waits for an answer.
 */
export function conditionEnding(request: PrFields, check: Check): Ending | null {
  // A queued record ends when it is lifted, never by its time: past its until the PM is reminded once (0145).
  if (request.to !== undefined && isQueued({ to: request.to, queue: request.queue })) {
    return null;
  }
  const c = conditionsOf(check);
  const n = conditionPr(request);
  if (n !== undefined) {
    const pr = c.pr(n);
    return pr !== null && voided(request, pr) ? voidEnding(request, pr) : null;
  }
  const braid = /^braid:(\d{4})$/.exec(request.doneWhen ?? "")?.[1];
  if (braid !== undefined) {
    // A wait on a braid that was dropped ends too, saying so: it will never merge (0162/A).
    const done = c.braidDone?.(braid);
    return done === true ? { state: "met", who: "board", text: `braid ${braid} merged into main` } : done === "dropped" ? { state: "met", who: "board", text: `braid ${braid} was dropped; it will not merge` } : null;
  }
  const time = /^time:(.+)$/.exec(request.doneWhen ?? "")?.[1];
  const due = time === undefined ? Number.NaN : Date.parse(time);
  if (!Number.isNaN(due) && (c.now ?? new Date()).getTime() >= due) {
    return { state: "met", who: "board", text: `time ${time ?? ""} reached` };
  }
  return null;
}

/** The requests still open, given what each one's "done when" is now (`conditionEnding`). Pure: it writes nothing, so a board can derive lanes from it. */
export function filterLive<T extends PrFields>(requests: readonly T[], check: Check): T[] {
  return requests.filter((r) => conditionEnding(r, check) === null);
}

/**
 * The open requests whose "done when" holds now, with how each one will end (`conditionEnding`). A read: it writes
 * nothing. Only the running board's tick records the ending, with its wake; `braid requests` shows these as still open.
 */
export function holding(requests: readonly Request[], check: Check): Map<string, Ending> {
  const ends = new Map<string, Ending>();
  for (const r of requests) {
    const e = conditionEnding(r, check);
    if (e !== null) {
      ends.set(r.code, e);
    }
  }
  return ends;
}

/**
 * The requests of the items `match` keeps that the user or the PM answered (waits left out: they ask neither), as decision rows: the answer's
 * time (`YYYY-MM-DD HH:MM`, as log entries have it), the item, and the request with its answer and the PM's
 * reason. Read for `braid decisions` and the recap draft, next to the `Decided:` log entries.
 */
export function answeredRows(requests: readonly Request[], match: (id: string) => boolean): { at: string; id: string; text: string }[] {
  return requests.flatMap((r) => {
    const e = r.state === "answered" ? closing(r) : null;
    if (e === null || (e.by !== "user" && e.by !== "pm") || isWait(r) || !match(r.id)) {
      return [];
    }
    const said = e.text === undefined ? "" : ` -> ${e.text.replace(/\s+/g, " ").trim()}`;
    const reason = e.reason === undefined ? "" : ` (reason: ${e.reason})`;
    return [{ at: e.at.slice(0, 16).replace("T", " "), id: r.id, text: `${handleOf(r)} answered by ${e.by === "pm" ? "the PM" : "the user"}: ${r.text}${said}${reason}` }];
  });
}

/** `5m`, `2h`, `3d`: the age of a request. */
export function age(at: string, now: Date): string {
  const min = Math.max(0, Math.floor((now.getTime() - new Date(at).getTime()) / 60_000));
  return min < 60 ? `${min}m` : min < 2880 ? `${Math.floor(min / 60)}h` : `${Math.floor(min / 1440)}d`;
}

/** What the user does about a request. */
export type Act = "do" | "merge" | "decide" | typeof FYI;

/** The act word of a request: `action` is something to `do` outside braid, `review` a PR to `merge`, `look` an `FYI` (it blocks nothing), every other kind something to `decide`. */
export const actOf = (kind: Kind): Act => (kind === "action" ? "do" : kind === "review" ? "merge" : kind === "look" ? FYI : "decide");

/** An answer that is a lone letter of one of the request's stored options (`a`, `B.`) as that option, `A. <text>`; any other answer as it is. */
export function optionAnswer(r: Pick<Request, "options">, text: string): string {
  const letter = /^\s*([a-dA-D])\s*[.)]?\s*$/.exec(text)?.[1]?.toUpperCase();
  const i = letter === undefined ? -1 : OPTION_LETTERS.indexOf(letter as (typeof OPTION_LETTERS)[number]);
  const option = i < 0 ? undefined : r.options?.[i];
  return option === undefined ? text : `${OPTION_LETTERS[i] ?? ""}. ${option}`;
}

/** The options as `A. <text>` lines. */
export const optionLines = (r: Pick<Request, "options">): string[] => (r.options ?? []).map((o, i) => `${OPTION_LETTERS[i] ?? "?"}. ${withoutOwnLetter(o, OPTION_LETTERS[i] ?? "?")}`);

/** The part of a braid `unblocksOf` reads; a braid whose statuses went through `withStatuses` fits it. */
export interface BraidFacts {
  readonly number: string;
  readonly brief: { readonly status: string; readonly dependencies: readonly string[] };
  readonly strands: readonly { readonly letter: string; readonly brief: { readonly status: string; readonly dependencies: readonly string[] } }[];
}

/**
 * What answering `request` unblocks, derived from the briefs and the record at each read (never stored): its item,
 * and every item that depends on it, directly or not, that isn't Done; for a request on a braid with strands, those
 * strands not Done (a story: the braid itself); plus every other braid with an open wait on the request's braid
 * (`to` its number, or `--done-when braid:<number>`) that isn't Done. A programme request has no item; a `look` unblocks nothing. Sorted, no duplicates.
 */
export function unblocksOf(request: Pick<Request, "code" | "id"> & { readonly kind?: Kind; readonly key?: string | undefined }, braids: readonly BraidFacts[], requests: readonly Pick<Request, "code" | "id" | "to" | "doneWhen" | "state">[]): string[] {
  // A look request or an FYI blocks nothing.
  if (request.kind === "look") {
    return [];
  }
  // The cleanup request (`braid clean`) sits on a braid for the board's sake only; it holds up no work.
  if (request.kind === "action" && request.key === "cleanup") {
    return [];
  }
  const items = new Map<string, { status: string; dependencies: readonly string[] }>();
  for (const b of braids) {
    items.set(b.number, b.brief);
    for (const s of b.strands) {
      items.set(`${b.number}/${s.letter}`, s.brief);
    }
  }
  const number = /^(\d{4})(?:\/|$)/.exec(request.id)?.[1];
  const braid = braids.find((b) => b.number === number);
  if (number === undefined || braid === undefined) {
    return [];
  }
  const live = (id: string): boolean => {
    const s = statusWord(items.get(id)?.status ?? "");
    return s === null || !finished(s);
  };
  const seeds = request.id === number && braid.strands.length > 0 ? braid.strands.map((s) => `${number}/${s.letter}`) : [request.id];
  const found = new Set<string>();
  const queue = [...seeds, ...(request.id === number ? [number] : [])];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (!live(id) || found.has(id)) {
      continue;
    }
    if (id !== number || braid.strands.length === 0) {
      found.add(id);
    }
    for (const [other, brief] of items) {
      if (brief.dependencies.includes(id) && !found.has(other) && live(other)) {
        queue.push(other);
      }
    }
  }
  for (const w of requests) {
    const waiter = /^(\d{4})(?:\/|$)/.exec(w.id)?.[1];
    if (w.state === "open" && w.code !== request.code && waiter !== undefined && waiter !== number && (w.to === number || w.doneWhen === `braid:${number}`) && live(waiter)) {
      found.add(waiter);
    }
  }
  return [...found].sort(compareIds);
}
