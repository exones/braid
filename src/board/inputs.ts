// The one input of the lanes (docs/board.md, "Lanes"): the board, `braid status`, Start, Open thread and the Merge action all read it here, so they
// give the same lane for the same braid. It is the braids, GitHub, T3, the signals (requests, lifecycle, pauses, the plans of the programmes and
// the pauses their holds put on the braids) and the start context. Reading it writes nothing; the step after a derivation (`sig.commit(alarms)`) does.
import { finished } from "../braids/brief.js";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Braid } from "../braids/store.js";
import type { Failure } from "./failure.js";
import type { Github } from "./github.js";
import type { StartContext } from "./model.js";
import type { PlanRead } from "./plans.js";
import { NO_FACTS, withHolds, type HoldFacts } from "../braids/holds.js";
import { withStatuses } from "../braids/lifecycle.js";
import { markDone } from "../braids/sprinters.js";
import type { ReadSignals } from "./signals.js";
import type { PrChecks, T3 } from "./t3.js";

/** What the lanes are read from: the pieces of `Sources` (the board's) that `braid status` fills from its own runners. */
export interface InputSources {
  braids(): Braid[] | Promise<Braid[]>;
  github(): Github | Promise<Github>;
  /** `prs` tells a PR watch whether its PR's checks are pending (0136); it asks GitHub's read, which runs beside T3's. */
  t3(prs?: PrChecks): Promise<T3>;
  signals(github: Github): ReadSignals | Promise<ReadSignals>;
  /** Adds the PRs of accepted items that `github` lacks (older than the PR list's window, 0167); absent: none are added. */
  accepted?(github: Github, lifecycle: ReadSignals["lifecycle"], braids: readonly Braid[]): Github | Promise<Github>;
  /** Why idle threads of open items failed, by thread id; absent: none. A failed read gives none. */
  failures?(t3: T3, braids: readonly Braid[]): Promise<ReadonlyMap<string, Failure>>;
  /** Fetches `braid-requests` from origin; called only on a fresh read (the Refresh button), alongside GitHub and T3. Absent: never. */
  fetchRequests?(): Promise<unknown>;
  /** The plans of the project's programmes (`pm/*` branches); absent: none. A failed read gives none. */
  plans?(): Promise<PlanRead[]>;
  start(): StartContext;
  /** What stops the folder from working as a braid project. */
  readiness?(github: Github | null): readonly { readonly key: string }[] | Promise<readonly { readonly key: string }[]>;
}

export interface LaneInputs {
  readonly braids: Braid[];
  readonly github: Github;
  readonly t3: T3;
  readonly sig: ReadSignals;
  readonly start: StartContext;
}

/**
 * Reads every input of the lanes once; every source call it starts settles before it returns. `fetch` also fetches the requests record
 * (the Refresh button); `timed` wraps each read (the board's timings).
 */
export async function readInputs(src: InputSources, fetch = false, timed: <T>(name: string, read: () => T | Promise<T>) => Promise<T> = (_name, read) => Promise.resolve().then(read)): Promise<LaneInputs> {
  const github = timed("github", () => src.github());
  const prs: PrChecks = async () => prChecksOf(await github);
  const t3 = timed("t3", () => src.t3(prs));
  const requests = fetch && src.fetchRequests !== undefined ? timed("requests fetch", () => src.fetchRequests?.()).catch(() => {}) : Promise.resolve();
  github.catch(() => {}); // their failure is reported when they are awaited below
  t3.catch(() => {});
  try {
    const [gh, threads] = [await github, await t3];
    // A brief the loader can't read (a malformed brief.md) is no error here: the board's loader keeps it as a Needs You card (0150), and the
    // readiness problems list it. Any other failure of the read still fails it.
    const braids = await timed("braids", () => src.braids());
    const failures = await timed("failures", async () => {
      try {
        return (await src.failures?.(threads, braids)) ?? new Map<string, Failure>();
      } catch {
        return new Map<string, Failure>(); // the cards then say only that they stalled
      }
    });
    const tied = await timed("plans", async () => {
      try {
        return (await src.plans?.()) ?? [];
      } catch {
        return []; // the programmes are left out, never the lanes
      }
    });
    await requests;
    const read = await timed("signals", () => src.signals(gh));
    const gh2 = src.accepted === undefined ? gh : await timed("accepted PRs", async () => src.accepted?.(gh, read.lifecycle, braids) ?? gh);
    // A braid is Done as its card reads it (its merged PR, 0075): a merged one is no longer open for its programme's hold, nor for Hold all.
    const over = new Set(braids.flatMap((b) => (finished(withStatuses(b, read.lifecycle ?? new Map(), gh2.prs).brief.status) ? [b.number] : [])));
    const plans = markDone(tied, (n) => over.has(n));
    // Every hold through the one reader (0086/C, 0180): the braids' own, their programmes' and Hold all.
    const holdFacts = { ...readOnce(read.holdFacts ?? NO_FACTS), open: braids.flatMap((b) => (over.has(b.number) ? [] : [b.number])) };
    const held: ReadSignals = plans.length === 0 && holdFacts.all === null ? read : { ...read, plans, holdFacts, pauses: withHolds(plans, read.pauses ?? new Map(), read.now, holdFacts) };
    const sig: ReadSignals = failures.size === 0 ? held : { ...held, failures };
    await timed("done dates", () => sig.prepare?.(braids));
    return { braids, github: gh2, t3: threads, sig, start: src.start() };
  } finally {
    await Promise.allSettled([github, t3, requests]);
  }
}

/** The facts with what they read of `.braid/resumed.json` kept: every card asks for each programme, and one read's cards all go by the same answer (0097/D). */
function readOnce(facts: HoldFacts): HoldFacts {
  const once = <T>(read: (slug: string) => T): ((slug: string) => T) => {
    const known = new Map<string, T>();
    return (slug) => {
      const value = known.has(slug) ? (known.get(slug) as T) : read(slug);
      known.set(slug, value);
      return value;
    };
  };
  return { ...facts, released: once(facts.released), ended: once(facts.ended) };
}

/** What BRAID.md says about the main branch and the coordinator (`models.coordinator: <provider> / <model> / effort=…`). */
export function readStartContext(root: string): StartContext {
  const text = existsSync(join(root, "BRAID.md")) ? readFileSync(join(root, "BRAID.md"), "utf8") : "";
  const model = /^\s+coordinator:\s*([^\s/]+)\s*\/\s*([^\s/]+)\s*\//m.exec(text);
  return { main: /^main:\s*([\w./-]+)\s*$/m.exec(text)?.[1] ?? "main", expected: model === null ? null : { provider: model[1] ?? "", model: model[2] ?? "" } };
}


/** The open PRs' checks of a GitHub read: PR number to whether they are pending; null when GitHub couldn't be read. */
export function prChecksOf(gh: Github): ReadonlyMap<number, boolean> | null {
  return gh.status.state === "ok" ? new Map([...gh.prs.values(), ...(gh.planning?.values() ?? [])].filter((p) => p.state === "open").map((p) => [p.number, p.checks === "pending"] as const)) : null;
}
