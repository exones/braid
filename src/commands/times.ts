// `braid times [<id>] [--since <date>]`: how long each item took, from records braid already keeps and no new store:
// the launch (the `started` event of `braid start` or `braid launch`, the lifecycle file on `braid-records`),
// the handover (the first review request of the item on the same branch), and the PR's opening and merge (GitHub,
// one `gh pr list`). It reads only. What no record holds (the go before the launch, review and CI time) isn't shown;
// a time an item has no record for is named instead of left out.
import { compareIds } from "../braids/letters.js";
import { keyOfBranch, runGh, type GhRunner } from "../board/github.js";
import { loadLifecycle, type Lifecycle } from "../braids/lifecycle.js";
import { loadRecord, type Request } from "../braids/requests.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { parse, str } from "./args.js";

export interface TimesOptions {
  readonly gh?: GhRunner;
  /** The lifecycle record; read from the local `braid-records` when not given. */
  readonly lifecycle?: ReadonlyMap<string, Lifecycle>;
  /** The requests (any state); read from the local `braid-records` when not given. */
  readonly requests?: readonly Pick<Request, "id" | "at" | "pr">[];
}

export interface Pr {
  readonly number: number;
  readonly createdAt: string;
  readonly mergedAt: string | null;
}

export interface ItemTimes {
  readonly id: string;
  readonly launched: string | null;
  readonly handover: string | null;
  readonly pr: Pr | null;
}

const MIN = 60_000;
const ms = (from: string | null | undefined, to: string | null | undefined): number => (from == null || to == null ? Number.NaN : Date.parse(to) - Date.parse(from));

/** `2h05m`, `12m`, `3d4h`; `-` for a negative or unknown span. */
export function span(from: string | null | undefined, to: string | null | undefined): string {
  const d = ms(from, to);
  if (!Number.isFinite(d) || d < 0) {
    return "-";
  }
  const m = Math.round(d / MIN);
  if (m < 60) {
    return `${m}m`;
  }
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h${String(m % 60).padStart(2, "0")}m` : `${Math.floor(h / 24)}d${h % 24}h`;
}

/** How many pull requests GitHub is asked for; a list that long may leave older ones out. */
export const PR_LIMIT = 1000;

/** The PRs of item branches by item key; of several for one key, the newest merged one, else the newest opened. */
export function prsByItem(run: GhRunner, root: string): Map<string, Pr> {
  return readPrs(run, root).prs;
}

/** `prsByItem`, and whether the list came back as long as asked for. */
export function readPrs(run: GhRunner, root: string): { prs: Map<string, Pr>; cut: boolean } {
  const r = run(root, ["pr", "list", "--state", "all", "--limit", String(PR_LIMIT), "--json", "number,headRefName,createdAt,mergedAt"]);
  if (r.error !== undefined || r.status !== 0) {
    throw new UsageError(`can't read the PRs from GitHub: ${(r.stderr.trim().split(/\r?\n/)[0] ?? "") || r.error?.message || "gh failed"}`);
  }
  let rows: { number: number; headRefName: string; createdAt: string; mergedAt?: string | null }[];
  try {
    rows = JSON.parse(r.stdout) as typeof rows;
  } catch {
    throw new UsageError("gh gave unreadable output");
  }
  const out = new Map<string, Pr>();
  const rank = (p: Pr): string => `${p.mergedAt === null ? "0" : "1"}${p.createdAt}`;
  for (const p of rows) {
    const key = keyOfBranch(p.headRefName);
    const pr: Pr = { number: p.number, createdAt: p.createdAt, mergedAt: p.mergedAt ?? null };
    const had = key === null ? undefined : out.get(key);
    if (key !== null && (had === undefined || rank(had) < rank(pr))) {
      out.set(key, pr);
    }
  }
  return { prs: out, cut: rows.length >= PR_LIMIT };
}

/** The times of every item with a launch, a handover or a PR, oldest first. */
export function itemTimes(lifecycle: ReadonlyMap<string, Lifecycle>, requests: readonly Pick<Request, "id" | "at" | "pr">[], prs: ReadonlyMap<string, Pr>): ItemTimes[] {
  const ids = new Set<string>([...prs.keys(), ...[...lifecycle].filter(([, l]) => l.events.some((e) => e.kind === "started")).map(([id]) => id)]);
  const first = (a: string | null, b: string): string => (a === null || b < a ? b : a);
  const out: ItemTimes[] = [];
  for (const id of ids) {
    const launched = lifecycle.get(id)?.events.find((e) => e.kind === "started")?.at ?? null;
    const handover = requests.filter((q) => q.id === id && q.pr !== undefined).reduce<string | null>((at, q) => first(at, q.at), null);
    out.push({ id, launched, handover, pr: prs.get(id) ?? null });
  }
  const sortKey = (t: ItemTimes): string => t.launched ?? t.pr?.createdAt ?? t.handover ?? "";
  return out.sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || compareIds(a.id, b.id));
}

const when = (iso: string): string => iso.slice(0, 16).replace("T", " ");

/** One item's line: each time with the span from the launch, and what no record holds. */
export function line(t: ItemTimes): string {
  const base = t.launched ?? t.pr?.createdAt ?? null;
  const parts = [
    t.launched === null ? "launched: no record (not started with braid start or launch)" : `launched ${when(t.launched)} UTC`,
    t.pr === null ? "PR: none found" : `PR #${t.pr.number} opened ${t.launched === null ? when(t.pr.createdAt) + " UTC" : `+${span(t.launched, t.pr.createdAt)}`}`,
    t.handover === null ? "handover: no record" : span(base, t.handover) === "-" ? `handover ${when(t.handover)} UTC` : `handover +${span(base, t.handover)}${t.launched === null ? " (from PR open)" : ""}`,
    t.pr === null ? "merged: no PR" : t.pr.mergedAt === null ? "merged: not yet" : `merged +${span(t.launched ?? t.pr.createdAt, t.pr.mergedAt)}${t.launched === null ? " (from PR open)" : ""} (PR to merge ${span(t.pr.createdAt, t.pr.mergedAt)})`,
  ];
  return `${t.id.padEnd(7)} ${parts.join(" · ")}`;
}

/** A braid's total: the first launch of it or its strands to the last merge. */
function total(items: readonly ItemTimes[]): string {
  const starts = items.flatMap((t) => t.launched ?? t.pr?.createdAt ?? []).sort();
  const merged = items.flatMap((t) => t.pr?.mergedAt ?? []).sort();
  const done = items.filter((t) => t.pr?.mergedAt != null).length;
  const first = starts[0] ?? null;
  const last = merged[merged.length - 1] ?? null;
  return `total   ${done} of ${items.length} merged · first start ${first === null ? "-" : when(first)} UTC · last merge ${last === null ? "-" : when(last)} UTC · ${done === items.length ? span(first, last) : `${span(first, last)} so far`}`;
}

export function timesCommand(root: string, args: readonly string[], opts: TimesOptions = {}): string {
  const { positionals, values } = parse("braid times", args, { since: { type: "string" } });
  const usage = "usage: braid times [<id>] [--since <YYYY-MM-DD>]  (a braid number like 0094: that braid and its strands; a strand id like 0094/A: that one; none: every item)";
  if (positionals.length > 1) {
    throw new UsageError(usage);
  }
  const id = positionals[0] === undefined ? null : normaliseId(positionals[0]);
  const from = str(values, "since");
  if (from !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    throw new UsageError(`--since needs a date (YYYY-MM-DD); got: ${from}`);
  }
  const lifecycle = opts.lifecycle ?? loadLifecycle(root);
  const requests = opts.requests ?? loadRecord(root).requests;
  const all = itemTimes(lifecycle, requests, prsByItem(opts.gh ?? runGh, root));
  const items = all.filter((t) => (id === null || t.id === id || (id.length === 4 && t.id.startsWith(`${id}/`))) && (from === undefined || ((t.launched ?? t.pr?.createdAt ?? t.handover ?? "").slice(0, 10) >= from)));
  const what = `${id === null ? "item" : `item of ${id}`}${from === undefined ? "" : ` since ${from}`}`;
  if (items.length === 0) {
    return `no ${what} has a launch record, handover or PR\n`;
  }
  const lines = id === null ? items.map(line) : items.filter((t) => t.id.length === 4).concat(items.filter((t) => t.id.length > 4)).map((t) => (t.id.length > 4 && id.length === 4 ? `  ${line(t)}` : line(t)));
  if (id !== null && id.length === 4) {
    lines.push(total(items));
  }
  return `${lines.join("\n")}\n`;
}
