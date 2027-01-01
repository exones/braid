// braid new, braid strand new, braid edit and braid brief: the only way braids and
// strands are made and changed, so nobody edits brief.md front matter by hand.
import { requireAnswered } from "../board/ghfailure.js";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { BRAID_ID, DELIVERY_MODES, OLD_STATUSES, STATUSES, statusWord, type Delivery, type Status } from "../braids/brief.js";
import { countedMerge, doneBlocked, doneOn, lastMove, loadLifecycle, recordDone, recordEvent, reserveNumber, statusOf, type Lifecycle } from "../braids/lifecycle.js";
import { availablePresets, PRESET_NAME } from "../braids/autonomy.js";
import { braidBranches, loadKnownBraids } from "../braids/branches.js";
import { fetchBranch, fetchForCertain, lockedBranch } from "../braids/gitbranch.js";
import { gitSync } from "../braids/gitio.js";
import { threadShort } from "../braids/logs.js";
import { checkPublicText, machineNames, type PublicField } from "../braids/private-text.js";
import { mainCheckoutOf } from "../braids/repo.js";
import { reservedElsewhere } from "../braids/check.js";
import { REQUESTS, REQUESTS_BRANCH } from "../braids/requests.js";
import { lifeOf, withAcceptedPrs } from "../board/accepted-prs.js";
import { readPrStates, runGh, type GhRunner, type PullRequest } from "../board/github.js";
import { fetchProblem, fetchRemotes, nextLetter, nextNumber, takenIds } from "../braids/numbers.js";
import { assertReadable, loadBraids, type Braid, type Item } from "../braids/store.js";
import { checkSectionText, setSection, slugify, writeBrief, type BriefFields } from "../braids/write.js";
import { markNoChange } from "../trace/nochange.js";
import { normaliseId, UsageError } from "./usage-error.js";
import type { Said } from "./inbox.js";

import { parse, str, type Options, type Parsed } from "./args.js";

export { parse, str, type Parsed };

const FIELD_OPTIONS: Options = {
  status: { type: "string" },
  labels: { type: "string", multiple: true },
  dep: { type: "string", multiple: true },
  related: { type: "string", multiple: true },
  order: { type: "string" },
  delivery: { type: "string" },
  autonomy: { type: "string" },
};

const CREATE_OPTIONS: Options = {
  ...FIELD_OPTIONS,
  slug: { type: "string" },
  "no-fetch": { type: "boolean" },
};

function list(values: Parsed["values"], key: string): string[] | undefined {
  const value = values[key];
  if (!Array.isArray(value)) {
    return undefined;
  }
  const items = value
    .flatMap((item) => String(item).split(","))
    .map((item) => item.trim())
    .filter((item) => item !== "");
  // `none` clears the list: an empty '' argument does not survive the Windows braid.cmd shim.
  return items.length === 1 && items[0] === "none" ? [] : items;
}

function oneLine(what: string, text: string): string {
  const trimmed = text.trim();
  if (trimmed === "") {
    throw new UsageError(`${what} must not be empty`);
  }
  if (/[\r\n]/.test(trimmed)) {
    throw new UsageError(`${what} must be one line`);
  }
  return trimmed;
}

/** A status word, any case; an older word (`To Do`) is taken and written as its new one (`Planned`). */
function status(text: string): Status {
  const found = [...STATUSES, ...Object.keys(OLD_STATUSES)].find((s) => s.toLowerCase() === text.trim().toLowerCase());
  const word = found === undefined ? null : statusWord(found);
  if (word === null) {
    throw new UsageError(`status must be one of ${STATUSES.join(", ")}; got: ${text}`);
  }
  return word;
}

const warned = (warning: string | null): string => (warning === null ? "" : `warning: ${warning}\n`);

/**
 * The merged PR that makes `id` Done (0174/A: `countedMerge`), read from GitHub; refused when there is none or GitHub
 * can't be read: Done comes from a merge, and an item finished without one is dropped.
 */
function mergedFor(root: string, id: string, gh: GhRunner): PullRequest {
  const number = id.slice(0, 4);
  const braid = loadKnownBraids(root, number).find((b) => b.number === number);
  const life = loadLifecycle(root);
  const github = withAcceptedPrs(root, readPrStates(root, gh), lifeOf(life, braid === undefined ? [] : [braid]), gh, { braids: braid === undefined ? [] : [braid] });
  if (github.status.state !== "ok") {
    throw new UsageError(`${id}: --status Done needs its merged PR, and GitHub could not be read (${github.status.reason}); nothing changed`);
  }
  requireAnswered(github);
  const pr = braid === undefined ? null : countedMerge(braid, id, life, github.prs);
  if (pr === null) {
    throw new UsageError(`${id} has no merged PR that makes it Done: Done comes from the merge (braid accept); an item finished without one is dropped with braid drop ${id} --why "<reason>"; nothing changed`);
  }
  return pr;
}

/**
 * `--status Done` while a drop or a backlog move is the item's last move on the record is refused (D0162.1: a drop wins
 * even over a merged PR): the move is undone first, and a later `braid start` lifts it, as `statusOf` reads it. A Done
 * item moved back to Planned may be marked Done again.
 */
function doneOverMove(id: string, life: Lifecycle | undefined): void {
  if (doneBlocked(life, null, true)) {
    const last = lastMove(life)?.kind;
    const how = last === "dropped" ? `braid drop ${id} --undo, then braid edit ${id} --status Planned first` : `braid edit ${id} --status Planned first`;
    throw new UsageError(`${id} reads ${last === "dropped" ? "Dropped" : "Backlog"} on the record (${REQUESTS_BRANCH}), so --status Done wouldn't show: ${how}; nothing changed`);
  }
}

/**
 * Keeps the record in step with a status written here (0162/A). A move on the record (`braid backlog`, `braid drop`)
 * wins over the stored status, so a status the record would read otherwise is recorded too: Backlog and Planned as their
 * event; Done as a `done` event, and only with a merged PR (0174/A); Dropped only through `braid drop --why`, and Working
 * not over a record that reads Backlog or Dropped. Returns the write to make after the brief's, or null when the record
 * already reads `to`.
 */
function recordFor(root: string, id: string, to: Status, gh: GhRunner): (() => string) | null {
  if (to === "Done") {
    // The record as the remote has it: a drop made elsewhere counts before Done.
    fetchBranch(root, REQUESTS);
  }
  const life = loadLifecycle(root).get(id);
  if (to === "Done") {
    doneOverMove(id, life);
    const pr = mergedFor(root, id, gh);
    return doneOn(life) ? null : () => warned(recordDone(root, id, pr.number, { mergedAt: pr.mergedAt ?? null, explicit: true }).warning);
  }
  const reads = statusOf(to, life, null).status;
  if (reads === to) {
    return null;
  }
  if (to === "Backlog" || to === "Planned") {
    const kind = to === "Backlog" ? "backlog" : "planned";
    return () => {
      const r = recordEvent(root, id, { kind, at: new Date().toISOString(), thread: null });
      return r.warning === null ? "" : `warning: ${r.warning}\n`;
    };
  }
  const how = to === "Dropped" ? `drop it with braid drop ${id} --why "<reason>"` : reads === "Dropped" ? `braid drop ${id} --undo first` : `braid edit ${id} --status Planned first`;
  throw new UsageError(`${id} reads ${reads} on the record (${REQUESTS_BRANCH}), so --status ${to} wouldn't show: ${how}; nothing changed`);
}

function delivery(text: string): Delivery {
  const found = DELIVERY_MODES.find((d) => d === text.trim());
  if (found === undefined) {
    throw new UsageError(`delivery must be epic or main; got: ${text}`);
  }
  return found;
}

/** A preset name that exists here (a project file or a shipped preset), or null for `none`. */
function autonomy(root: string, text: string): string | null {
  const name = text.trim();
  if (name === "none") {
    return null;
  }
  if (!PRESET_NAME.test(name)) {
    throw new UsageError(`autonomy must be a preset name like steady, or none; got: ${text}`);
  }
  const available = availablePresets(root);
  if (!available.has(name)) {
    throw new UsageError(`no autonomy preset ${name}; available here: ${[...available.keys()].join(", ")} (braid autonomy --list)`);
  }
  return name;
}

function order(text: string): number | null {
  if (text.trim() === "none") {
    return null;
  }
  if (!/^\d+$/.test(text.trim())) {
    throw new UsageError(`order must be a whole number or none; got: ${text}`);
  }
  return Number(text.trim());
}

function exists(braids: readonly Braid[], id: string): boolean {
  const [number, letter] = id.split("/");
  const braid = braids.find((b) => b.number === number);
  return braid !== undefined && (letter === undefined || braid.strands.some((s) => s.letter === letter));
}

function dependencies(braids: readonly Braid[], raw: readonly string[], self: string): string[] {
  const ids: string[] = [];
  for (const item of raw) {
    const id = normaliseId(item);
    if (id === self) {
      throw new UsageError(`${self} can't depend on itself`);
    }
    if (!exists(braids, id)) {
      throw new UsageError(`dependency ${id} does not exist`);
    }
    if (!ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}

/**
 * The `--related` ids, braids only. An id found in no source (working tree, braid and strand
 * branches, `plan/` branches) is kept with a warning: its braid may be on a branch not fetched here.
 */
function related(root: string, raw: readonly string[], self: string, warnings: string[]): string[] {
  const ids: string[] = [];
  for (const item of raw) {
    const id = normaliseId(item);
    if (!BRAID_ID.test(id)) {
      throw new UsageError(`related takes braid ids like 0002, not ${id}`);
    }
    if (id === self) {
      throw new UsageError(`${self} can't be related to itself`);
    }
    if (!ids.includes(id)) {
      ids.push(id);
    }
  }
  if (ids.length > 0) {
    const known = new Set(loadKnownBraids(root).map((b) => b.number));
    for (const id of ids.filter((i) => !known.has(i))) {
      warnings.push(`warning: related braid ${id} is not in the working tree or on any braid or plan/ branch here; kept\n`);
    }
  }
  return ids;
}

function labels(raw: readonly string[]): string[] {
  return [...new Set(raw.map((label) => oneLine("a label", label)))];
}

/** Applies the field options to `fields`; `strand` rejects --delivery and --related. Warnings go to `warnings`. */
function applyFields(
  root: string,
  fields: BriefFields,
  values: Parsed["values"],
  braids: readonly Braid[],
  strand: boolean,
  warnings: string[] = [],
): BriefFields {
  let next = { ...fields };
  const s = str(values, "status");
  if (s !== undefined) {
    next = { ...next, status: status(s) };
  }
  const title = str(values, "title");
  if (title !== undefined) {
    next = { ...next, title: oneLine("title", title) };
  }
  const l = list(values, "labels");
  if (l !== undefined) {
    next = { ...next, labels: labels(l) };
  }
  const d = list(values, "dep");
  if (d !== undefined) {
    next = { ...next, dependencies: dependencies(braids, d, fields.id) };
  }
  const r = list(values, "related");
  if (r !== undefined) {
    if (strand) {
      throw new UsageError("related is set per braid, not per strand");
    }
    next = { ...next, related: related(root, r, fields.id, warnings) };
  }
  const o = str(values, "order");
  if (o !== undefined) {
    next = { ...next, order: order(o) };
  }
  const del = str(values, "delivery");
  if (del !== undefined) {
    if (strand) {
      throw new UsageError("delivery is set per braid, not per strand");
    }
    next = { ...next, delivery: delivery(del) };
  }
  const a = str(values, "autonomy");
  if (a !== undefined) {
    if (strand) {
      throw new UsageError("autonomy is set per braid, not per strand");
    }
    next = { ...next, autonomy: autonomy(root, a) };
  }
  return next;
}

function slug(values: Parsed["values"], title: string, fallback: string): string {
  const given = str(values, "slug");
  if (given === undefined) {
    return slugify(title, fallback);
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(given)) {
    throw new UsageError(`slug must be lowercase letters and digits joined by single hyphens; got: ${given}`);
  }
  return given;
}

/**
 * Refuses a title or `--slug` that names a private detail (`checkPublicText`): the folder's name goes on the public record branch with the
 * reservation (0191/A). A slug writes a name with hyphens (`my-pc` for `my.pc` or `my pc`), so each name counts in that form too, and the
 * folder name made from a title is checked as well: it may join what the title writes apart.
 */
function checkPublicName(root: string, title: string, folderSlug: string, slugGiven: boolean, names: readonly string[], nothing = "nothing was reserved or created"): void {
  const known = [...new Set([...names, ...names.map((n) => slugify(n, "")).filter((n) => n.length >= 3)])];
  const check = (...fields: PublicField[]): void => checkPublicText(root, REQUESTS_BRANCH, fields, nothing, known);
  if (slugGiven) {
    check(["the title", title], ["--slug", folderSlug]);
  } else {
    check(["the title", title]);
    check(["the folder name made from the title", folderSlug]);
  }
}

/**
 * `braid new <title>`: the next free number, reserved on origin (0191/A), then a folder and its brief.md. Every other check comes first, so a
 * refused command reserves nothing. A number that can't be reserved is used all the same, with a line on stderr that says so and why.
 */
export function newBraid(root: string, args: readonly string[], names: readonly string[] = machineNames()): Said {
  const { positionals, values } = parse("braid new", args, CREATE_OPTIONS);
  if (positionals.length !== 1) {
    throw new UsageError("braid new takes one title (quote it); got: " + (positionals.join(" ") || "none"));
  }
  const title = oneLine("title", positionals[0] ?? "");
  const folderSlug = slug(values, title, "braid");
  checkPublicName(root, title, folderSlug, str(values, "slug") !== undefined, names);
  const braids = loadBraids(root);
  const repository = mainCheckoutOf(root) !== null;
  const notFetched = repository && values["no-fetch"] !== true ? fetchProblem(root) : null;
  // Only an origin that doesn't answer rules the reservation out: the fetch may also fail for another remote or in this clone.
  const offline = notFetched?.offline ?? null;
  const unreserved = !repository ? "not a Git repository" : values["no-fetch"] === true ? "--no-fetch" : offline !== null ? `can't reach origin (${offline})` : null;
  // Origin answers, so the record itself must be up to date: a number an older braid reserved on the old branch would go unseen (0191/B).
  if (notFetched !== null && offline === null) {
    fetchForCertain(root, REQUESTS);
  }
  // A braid planned offline keeps its number; someone may have reserved it since (0191/B). Read from the record the fetch above brought.
  const clashes = reservedElsewhere(loadLifecycle(root), braids.map((b) => b.folder.slice("braids/".length)));
  // The number is picked last, so the fields are checked without it.
  const base: BriefFields = { id: "", title, status: "Planned", labels: [], dependencies: [], related: [], order: null, delivery: "epic", autonomy: null };
  const warnings: string[] = [];
  const fields = applyFields(root, base, values, braids, false, warnings);
  const folderOf = (number: string | null): string => {
    if (number === null) {
      throw new UsageError("no braid numbers left (9999 used)");
    }
    if (fields.related.includes(number)) {
      throw new UsageError(`${number} can't be related to itself`);
    }
    return `${number}-${folderSlug}`;
  };
  const host = process.env["T3CODE_THREAD_ID"];
  const thread = host === undefined || threadShort(host) === null ? null : host;
  const create = () => {
    const taken = takenIds(root);
    const got = repository ? reserveNumber(root, taken, folderOf, thread, unreserved) : { folder: folderOf(nextNumber(taken)), unreserved };
    const number = got.folder.slice(0, 4);
    const folder = `braids/${got.folder}`;
    const dir = join(root, folder);
    mkdirSync(dir, { recursive: true });
    writeBrief(join(dir, "brief.md"), `${folder}/brief.md`, { ...fields, id: number }, "");
    return { number, folder, unreserved: got.unreserved, unsure: "unsure" in got && got.unsure === true, warning: "warning" in got ? got.warning : undefined };
  };
  // Under the record's lock two runs in one clone see each other's folders, also without a remote.
  const made = repository ? lockedBranch(root, REQUESTS, create) : create();
  if (made.unreserved !== null) {
    warnings.push(`warning: number ${made.number} ${made.unsure === true ? "may not be reserved" : "isn't reserved"} on origin (${made.unreserved}): someone planning elsewhere could get the same one\n`);
  } else if (notFetched !== null) {
    warnings.push(`warning: number ${made.number} is reserved, but ${notFetched.why}: a number used on a branch that wasn't fetched is not seen\n`);
  }
  if (made.warning !== undefined) {
    warnings.push(`warning: ${made.warning}\n`);
  }
  warnings.push(...clashes.map((clash) => `warning: ${clash}\n`));
  return { stdout: `Created ${made.number} ${made.folder}\n`, stderr: warnings.join("") };
}

/** `braid strand new <braid> <title>`: the next free letter inside the braid. */
export function newStrand(root: string, args: readonly string[], names: readonly string[] = machineNames()): string {
  const { positionals, values } = parse("braid strand new", args, CREATE_OPTIONS);
  if (positionals.length !== 2) {
    throw new UsageError("braid strand new takes a braid id and one title (quote it), like: braid strand new 0002 'Read braids'");
  }
  const number = normaliseId(positionals[0] ?? "");
  if (!BRAID_ID.test(number)) {
    throw new UsageError(`strands belong to a braid; give a braid id like 0002, not ${number}`);
  }
  const title = oneLine("title", positionals[1] ?? "");
  // The folder's name is the strand's branch, which `braid start` publishes (0197).
  checkPublicName(root, title, slug(values, title, "strand"), str(values, "slug") !== undefined, names, "nothing was created");
  const braids = loadBraids(root);
  if (values["no-fetch"] !== true) {
    fetchRemotes(root);
  }
  const braid = braids.find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  const letter = nextLetter(takenIds(root), number);
  if (letter === null) {
    throw new UsageError(`no strand letters left in ${number} (ZZ used)`);
  }
  const id = `${number}/${letter}`;
  const base: BriefFields = { id, title, status: "Planned", labels: [], dependencies: [], related: [], order: null, delivery: null, autonomy: null };
  const fields = applyFields(root, base, values, braids, true);
  const folder = `${braid.folder}/${letter}-${slug(values, title, "strand")}`;
  const dir = join(root, folder);
  mkdirSync(dir, { recursive: true });
  writeBrief(join(dir, "brief.md"), `${folder}/brief.md`, fields, "");
  // l9nz (0187/A): a recorded Done outranks the new strand, so the braid would drop out of `braid list --open` unnoticed.
  const note = doneOn(loadLifecycle(root).get(number)) ? `warning: braid ${number} reads Done on the record, so the new strand ${id} won't show it as open: braid edit ${number} --status Planned\n` : "";
  return `Created ${id} ${folder}\n${note}`;
}

export function find(braids: readonly Braid[], raw: string | undefined, command: string): { item: Item; strand: boolean } {
  if (raw === undefined) {
    throw new UsageError(`${command} needs an id, like 0002 or 0002/A`);
  }
  const id = normaliseId(raw);
  const [number, letter] = id.split("/");
  const braid = braids.find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  assertReadable(braid);
  if (letter === undefined) {
    return { item: braid, strand: false };
  }
  const strand = braid.strands.find((s) => s.letter === letter);
  if (strand === undefined) {
    throw new UsageError(`no strand ${id}`);
  }
  return { item: assertReadable(strand), strand: true };
}

function fieldsOf(item: Item): BriefFields {
  const b = item.brief;
  return {
    id: b.id,
    title: b.title,
    status: b.status,
    labels: b.labels,
    dependencies: b.dependencies,
    related: b.related,
    order: b.order,
    delivery: b.delivery,
    autonomy: b.autonomy,
  };
}

/**
 * Where the item's brief lives (0174/A): its own branch (its braid or strand branch, local or on origin, or the one its
 * `started` event names, also once the branch is deleted after the merge), `own` true; else, for a strand, its braid's
 * branch, `own` false; empty when the brief lives in the working tree only (a braid not started, on `main` or a `plan/` branch).
 */
export function homeOf(root: string, id: string): { branches: string[]; own: boolean } {
  const [number, letter] = id.split("/");
  const refs = braidBranches(root, number);
  const names = (l: string | null): string[] => refs.filter((r) => r.number === number && r.letter === l).map((r) => (r.local ? r.branch : r.branch.replace(/^[^/]+\//, "")));
  const started = loadLifecycle(root).get(id)?.events.findLast((e) => e.kind === "started");
  const own = [...new Set([...names(letter ?? null), ...(started?.kind === "started" ? [started.branch] : [])])];
  if (own.length > 0 || letter === undefined) {
    return { branches: own, own: true };
  }
  return { branches: [...new Set(names(null))], own: false };
}

/**
 * `braid edit <id> --status <word>` from a checkout that isn't on the item's own branch (0174/A, o0s0): the move is
 * recorded on braid-records and the working tree is left alone, as `braid drop` does; the brief catches up at its
 * branch's next commit. Backlog and Planned are their events, Done a `done` event with its merged PR; Dropped is
 * `braid drop --why`, and Working is set on the item's branch.
 */
function recordStatus(root: string, id: string, to: Status, branch: string, head: string, gh: GhRunner): Said {
  const number = id.slice(0, 4);
  const away = `this checkout is on ${head === "" ? "a detached HEAD" : head}, not ${branch}`;
  if (to === "Dropped") {
    throw new UsageError(`${id}: drop it with braid drop ${id} --why "<reason>"; nothing changed`);
  }
  if (to === "Working") {
    throw new UsageError(`${id}: Working is set on its branch (${away}): braid edit ${id} --status Working there, in the commit that starts it; nothing changed`);
  }
  // The record as the remote has it: a move made elsewhere counts before this one.
  fetchBranch(root, REQUESTS);
  const braid = loadKnownBraids(root, number).find((b) => b.number === number);
  const item = braid === undefined ? undefined : id.includes("/") ? braid.strands.find((s) => s.brief.id === id) : braid;
  if (item === undefined) {
    throw new UsageError(id.includes("/") ? `no strand ${id}` : `no braid ${number}`);
  }
  assertReadable(item);
  const life = loadLifecycle(root).get(id);
  const reads = statusOf(item.brief.status, life, null).status;
  let write: () => string;
  if (to === "Done") {
    doneOverMove(id, life);
    const pr = mergedFor(root, id, gh);
    if (doneOn(life)) {
      markNoChange();
      return { stdout: `Nothing changed in ${id}: the record on ${REQUESTS_BRANCH} reads Done\n`, stderr: "" };
    }
    write = () => warned(recordDone(root, id, pr.number, { mergedAt: pr.mergedAt ?? null, explicit: true }).warning);
  } else {
    if (reads === to) {
      markNoChange();
      return { stdout: `Nothing changed in ${id}: the record on ${REQUESTS_BRANCH} reads ${to}\n`, stderr: "" };
    }
    const kind = to === "Backlog" ? "backlog" : "planned";
    write = () => warned(recordEvent(root, id, { kind, at: new Date().toISOString(), thread: null }).warning);
  }
  const warning = write();
  return { stdout: `${id}: ${reads} → ${to}, recorded on ${REQUESTS_BRANCH}; ${away}, so its brief was left alone. It catches up at the next commit on ${branch}: braid edit ${id} --status ${to}\n`, stderr: warning };
}

/** `braid edit <id>`: status, title, labels, dependencies, related braids, order, delivery mode and autonomy preset. */
export function editItem(root: string, args: readonly string[], gh: GhRunner = runGh, names: readonly string[] = machineNames()): Said {
  const { positionals, values } = parse("braid edit", args, { ...FIELD_OPTIONS, title: { type: "string" } });
  if (positionals.length > 1) {
    throw new UsageError(`braid edit takes one id; got: ${positionals.join(" ")}`);
  }
  if (Object.keys(values).length === 0) {
    throw new UsageError("braid edit needs at least one of --status, --title, --labels, --dep, --related, --order, --delivery, --autonomy");
  }
  const renamed = str(values, "title");
  if (renamed !== undefined) {
    const title = oneLine("title", renamed);
    checkPublicName(root, title, slugify(title, "braid"), false, names, "nothing changed");
  }
  const given = str(values, "status");
  if (given !== undefined && positionals[0] !== undefined) {
    const id = normaliseId(positionals[0]);
    const home = homeOf(root, id);
    const head = gitSync(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout.trim();
    // A strand not started lives on its braid's branch; a planning checkout (`plan/…`) still writes it, as planning does.
    if (home.branches.length > 0 && !home.branches.includes(head) && (home.own || !head.startsWith("plan/"))) {
      if (Object.keys(values).length > 1) {
        throw new UsageError(`${id} lives on ${home.branches[0] ?? ""}, and this checkout is on ${head === "" ? "a detached HEAD" : head}: --status is recorded from here alone; set the other fields on that branch; nothing changed`);
      }
      return recordStatus(root, id, status(given), home.branches[0] ?? "", head, gh);
    }
  }
  const braids = loadBraids(root);
  const { item, strand } = find(braids, positionals[0], "braid edit");
  const warnings: string[] = [];
  const before = fieldsOf(item);
  const fields = applyFields(root, before, values, braids, strand, warnings);
  // A status given is checked against the record even when the brief has it already: the brief may have caught up before the record.
  const record = given === undefined ? null : recordFor(root, item.brief.id, fields.status, gh);
  if (JSON.stringify(fields) === JSON.stringify(before) && record === null) {
    // Nothing to write: say so, and the trace records no event for it (0132/K).
    markNoChange();
    return { stdout: `Nothing changed in ${item.brief.id}
`, stderr: warnings.join("") };
  }
  writeBrief(join(root, item.folder, "brief.md"), `${item.folder}/brief.md`, fields, item.brief.body);
  const recorded = record === null ? "" : record();
  return { stdout: `Updated ${item.brief.id}${record === null ? "" : `; recorded ${fields.status} on ${REQUESTS_BRANCH}`}\n`, stderr: warnings.join("") + recorded };
}

export function readText(values: Parsed["values"]): string {
  const file = str(values, "file");
  const text = str(values, "text");
  if ((file === undefined) === (text === undefined)) {
    throw new UsageError("braid brief needs either --file <path> (--file - for standard input) or --text <text>");
  }
  let raw = text ?? "";
  if (file === "-") {
    if (process.stdin.isTTY) {
      throw new UsageError("--file - reads standard input; pipe the text in");
    }
    raw = readFileSync(0, "utf8");
  } else if (file !== undefined) {
    try {
      raw = readFileSync(file, "utf8");
    } catch {
      throw new UsageError(`can't read ${file}`);
    }
  }
  return raw
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/^(?:[ \t]*\n)+/, "")
    .trimEnd();
}

/** `braid brief <id> <section>`: sets one `## ` section of the brief. */
export function setBriefSection(root: string, cwd: string, args: readonly string[]): string {
  const { positionals, values } = parse("braid brief", args, { file: { type: "string" }, text: { type: "string" } });
  if (positionals.length !== 2) {
    throw new UsageError("braid brief takes an id and a section name, like: braid brief 0002 Goal --file goal.md");
  }
  const section = oneLine("section name", positionals[1] ?? "").replace(/^#+\s*/, "");
  if (section === "") {
    throw new UsageError("section name must not be empty");
  }
  const file = str(values, "file");
  const text = readText(file === undefined || file === "-" ? values : { ...values, file: resolve(cwd, file) });
  const problem = checkSectionText(text);
  if (problem !== null) {
    throw new UsageError(problem);
  }
  const braids = loadBraids(root);
  const { item } = find(braids, positionals[0], "braid brief");
  const body = setSection(item.brief.body, section, text);
  writeBrief(join(root, item.folder, "brief.md"), `${item.folder}/brief.md`, fieldsOf(item), body);
  return `Updated ${item.brief.id}: section ${section}\n`;
}
