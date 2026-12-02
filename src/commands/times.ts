// `braid times [<number>]`: how long each item took, from the records braid already keeps: the start (`braid start` or
// `braid launch --role worker`, the lifecycle file on `braid-requests`), the PR's opening and merge (GitHub, one `gh pr list`),
// and the acceptance (the lifecycle again). It reads only. Nothing records the PM's or coordinator's go before the start, the
// review rounds or the CI runs, so those aren't shown (docs/cli.md says so).
import { keyOfBranch, runGh, type GhRunner } from "../board/github.js";
import { loadLifecycle, type Lifecycle } from "../braids/lifecycle.js";
import { UsageError } from "./braids.js";
import { parse } from "./edit.js";

export interface TimesOptions {
  readonly gh?: GhRunner;
  /** The lifecycle record; read from the local `braid-requests` when not given. */
  readonly lifecycle?: ReadonlyMap<string, Lifecycle>;
}

interface Pr {
  readonly number: number;
  readonly createdAt: string;
  readonly mergedAt: string | null;
}

export interface ItemTimes {
  readonly id: string;
  readonly started: string | null;
  readonly pr: Pr | null;
  readonly accepted: string | null;
}

const MIN = 60_000;

/** `2h05m`, `12m`, `3d4h`; `-` for a negative or unknown span. */
export function span(from: string | null, to: string | null): string {
  const ms = from === null || to === null ? Number.NaN : Date.parse(to) - Date.parse(from);
  if (!Number.isFinite(ms) || ms < 0) {
    return "-";
  }
  const m = Math.round(ms / MIN);
  if (m < 60) {
    return `${m}m`;
  }
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h${String(m % 60).padStart(2, "0")}m` : `${Math.floor(h / 24)}d${h % 24}h`;
}

/** The middle value of the spans (minutes) as a span; `-` for none. */
function median(spans: readonly number[]): string {
  if (spans.length === 0) {
    return "-";
  }
  const sorted = [...spans].sort((a, b) => a - b);
  const mid = sorted.length % 2 === 1 ? (sorted[(sorted.length - 1) / 2] ?? 0) : ((sorted[sorted.length / 2 - 1] ?? 0) + (sorted[sorted.length / 2] ?? 0)) / 2;
  return span(new Date(0).toISOString(), new Date(mid * MIN).toISOString());
}

/** The PRs of item branches, by item key: the newest opened per item. */
function prsByItem(run: GhRunner, root: string): Map<string, Pr> {
  const r = run(root, ["pr", "list", "--state", "all", "--limit", "1000", "--json", "number,headRefName,createdAt,mergedAt"]);
  if (r.error !== undefined || r.status !== 0) {
    throw new UsageError(`can't read the PRs from GitHub: ${(r.stderr.trim().split(/\r?\n/)[0] ?? "") || r.error?.message || "gh failed"}`);
  }
  const out = new Map<string, Pr>();
  let rows: { number: number; headRefName: string; createdAt: string; mergedAt?: string | null }[];
  try {
    rows = JSON.parse(r.stdout) as typeof rows;
  } catch {
    throw new UsageError("gh gave unreadable output");
  }
  for (const p of rows) {
    const key = keyOfBranch(p.headRefName);
    const had = key === null ? undefined : out.get(key);
    if (key !== null && (had === undefined || had.createdAt < p.createdAt)) {
      out.set(key, { number: p.number, createdAt: p.createdAt, mergedAt: p.mergedAt ?? null });
    }
  }
  return out;
}

/** The times of the items with a recorded start (of braid `number`, or all), oldest start first. */
export function itemTimes(lifecycle: ReadonlyMap<string, Lifecycle>, prs: ReadonlyMap<string, Pr>, number: string | null): ItemTimes[] {
  const out: ItemTimes[] = [];
  for (const [id, l] of lifecycle) {
    if (number !== null && id.slice(0, 4) !== number) {
      continue;
    }
    const started = l.events.find((e) => e.kind === "started")?.at ?? null;
    if (started === null) {
      continue;
    }
    const accepted = [...l.events].reverse().find((e) => e.kind === "accepted")?.at ?? null;
    out.push({ id, started, pr: prs.get(id) ?? null, accepted });
  }
  return out.sort((a, b) => (a.started ?? "").localeCompare(b.started ?? "") || a.id.localeCompare(b.id));
}

const when = (iso: string): string => iso.slice(0, 16).replace("T", " ");

export function timesCommand(root: string, args: readonly string[], opts: TimesOptions = {}): string {
  const { positionals } = parse("braid times", args, {});
  const m = positionals.length === 0 ? null : /^(\d{1,4})$/.exec(positionals[0] ?? "");
  if (positionals.length > 1 || (positionals.length === 1 && m === null)) {
    throw new UsageError("usage: braid times [<number>]  (a braid number like 0094: that braid and its strands; none: every item with a recorded start)");
  }
  const number = m === null ? null : (m[1] ?? "").padStart(4, "0");
  const lifecycle = opts.lifecycle ?? loadLifecycle(root);
  const items = itemTimes(lifecycle, prsByItem(opts.gh ?? runGh, root), number);
  if (items.length === 0) {
    return `no item${number === null ? "" : ` of braid ${number}`} has a recorded start (braid start or braid launch --role worker) on braid-requests\n`;
  }
  const lines = items.map((t) => {
    const pr = t.pr === null ? "no PR" : `PR #${t.pr.number} opened +${span(t.started, t.pr.createdAt)}`;
    const merged = t.pr?.mergedAt == null ? "not merged" : `merged +${span(t.started, t.pr.mergedAt)}`;
    const accepted = t.accepted === null ? "" : ` · accepted +${span(t.started, t.accepted)}`;
    return `${t.id.padEnd(7)} started ${when(t.started ?? "")} UTC · ${pr}${accepted} · ${merged}`;
  });
  const minutes = (from: string | null, to: string | null | undefined): number[] => {
    const ms = from === null || to == null ? Number.NaN : Date.parse(to) - Date.parse(from);
    return Number.isFinite(ms) && ms >= 0 ? [ms / MIN] : [];
  };
  const toPr = items.flatMap((t) => minutes(t.started, t.pr?.createdAt));
  const toMerge = items.flatMap((t) => minutes(t.started, t.pr?.mergedAt));
  const prToMerge = items.flatMap((t) => minutes(t.pr?.createdAt ?? null, t.pr?.mergedAt));
  return `${lines.join("\n")}\nmedian: start to PR ${median(toPr)} (${toPr.length}), PR to merge ${median(prToMerge)} (${prToMerge.length}), start to merge ${median(toMerge)} (${toMerge.length})\n`;
}
