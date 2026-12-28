// Start and Merge as clicks of the outgoing list (0204/D, docs/board.md "Start and Merge on their way"): saved and answered at once, checked
// on fresh reads right before T3 is asked, and on the list until the board's read shows the coordinator running or the PR merged. A reply
// that got lost is looked up, never sent again by itself.
import { UsageError } from "../commands/usage-error.js";
import { coordinatorWarning, type StartContext } from "./model.js";
import type { Answer, Ask, Click, ClickKind, Once, Sent, Shown } from "./outgoing.js";
import type { T3Runner } from "./t3.js";
import type { Good } from "./feed.js";

type Body = Click["body"];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const jsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** `again`: what a second press says while the first is on its way. */
function once(name: "start" | "merge", checked: (body: Record<string, unknown>, shown: Shown) => Record<string, unknown>, again: (first: Click) => string, label: (body: Body) => string, run: Once): ClickKind {
  return {
    checked: (raw, _at, _known, shown) => {
      const b = isObj(raw) ? raw : {};
      if (str(b["id"]) === null) {
        throw new UsageError(name === "start" ? "start needs { id }: the braid to start" : "merge needs { id, head }: the item and the head commit the confirmation showed");
      }
      const body = checked(b, shown);
      const first = shown.going.find((c) => c.action === name && c.body["id"] === body["id"] && c.body["head"] === body["head"]);
      if (first !== undefined) {
        throw new UsageError(again(first));
      }
      return body;
    },
    label,
    key: (body) => `once:${name}:${String(body["id"])}`,
    name: (body) => String(body["id"]),
    once: run,
    record: () => Promise.resolve(null),
    tell: () => Promise.resolve(null),
    apply: () => null,
    recorded: () => false,
  };
}

export interface StartPlan {
  readonly id: string;
  readonly base: string;
  readonly branch: string;
  readonly planned: boolean;
  readonly title: string;
  readonly ctx: StartContext;
}

export interface StartRuns {
  /** Every check of a Start, on fresh reads; nothing is launched. */
  readonly ask: (body: Body) => Promise<StartPlan>;
  readonly launch: (plan: StartPlan) => Promise<Answer & { readonly why?: string }>;
  readonly context: () => StartContext;
  /** The project as `t3 thread list --project` names it. */
  readonly project: () => string;
  readonly t3: T3Runner;
  readonly root: string;
}

/** The thread of `branch`: the branch was free before the launch, so only that launch can have made it. */
async function launched(runs: StartRuns, branch: string): Promise<Sent | null> {
  const listed = await runs.t3(runs.root, ["thread", "list", "--project", runs.project(), "--json"]);
  if (listed.error !== undefined || listed.status !== 0) {
    return null;
  }
  const raw = jsonOf(listed.stdout);
  const rows: unknown = Array.isArray(raw) ? raw : isObj(raw) ? raw["threads"] : [];
  const row = (Array.isArray(rows) ? rows : []).filter(isObj).find((t) => t["branch"] === branch);
  if (row === undefined) {
    return null;
  }
  const warning = coordinatorWarning({ provider: str(row["providerInstanceId"]), model: str(row["model"]) }, runs.context());
  return { state: "sent", thread: str(row["threadId"]) ?? str(row["id"]), link: str(row["link"]), warning };
}

export function startKind(runs: StartRuns): ClickKind {
  // The plan of the latest checks: what `send` launches. A click that is sent was checked just before, in this process.
  const plans = new Map<string, StartPlan>();
  return once(
    "start",
    (b) => ({ id: b["id"] }),
    (first) => (first.unsure === true ? `Start: ${String(first.body["id"])} may have started already; look in T3, or press Retry on its card` : `Start: ${String(first.body["id"])} is already starting`),
    (body) => `Start ${String(body["id"])}`,
    {
      prepare: async (click) => {
        const plan = await runs.ask(click.body);
        plans.set(click.id, plan);
        return { base: plan.base, branch: plan.branch, planned: plan.planned };
      },
      send: async (click) => {
        const plan = plans.get(click.id) as StartPlan;
        plans.delete(click.id);
        const out = await runs.launch(plan);
        if (out.state !== "refused") {
          return out.state === "sent" ? out : { state: "lost" };
        }
        // T3 can fail after it has made the thread.
        return (await launched(runs, plan.branch)) ?? { state: "refused", why: `Not started: ${out.why ?? "t3 failed"}` };
      },
      find: async (_click, ask) => (ask.branch === undefined ? null : launched(runs, ask.branch)),
      done: (click, good: Good) => {
        const id = String(click.body["id"]);
        if (good.board.braids.find((c) => c.id === id)?.lane === "Done") {
          return true;
        }
        const thread = click.ask?.thread ?? null;
        return good.t3.status.state === "ok" && (good.t3.coordinators?.has(id) === true || (thread !== null && good.t3.idleCoordinators?.get(id)?.id === thread));
      },
    },
  );
}

export interface MergeRuns {
  /** Every check of a Merge, on fresh reads; whom to ask what. */
  readonly ask: (body: Body) => Promise<{ readonly pr: number; readonly thread: string; readonly message: string }>;
  /** What the board's last read already knows against it. */
  readonly refuse: (good: Good | undefined, id: string, head: string) => void;
  readonly t3: T3Runner;
  readonly root: string;
}

/** Whether the thread has the message; null when T3 doesn't show it, which says nothing: it may wait in the queue. */
async function arrived(runs: MergeRuns, ask: Ask): Promise<Sent | null> {
  const { thread, message } = ask;
  if (thread === undefined || thread === null || message === undefined) {
    return null;
  }
  const shown = await runs.t3(runs.root, ["thread", "show", thread, "--messages", "20", "--json"]);
  const out = shown.error === undefined && shown.status === 0 ? jsonOf(shown.stdout) : null;
  const messages = isObj(out) && Array.isArray(out["messages"]) ? out["messages"] : [];
  if (!messages.filter(isObj).some((m) => str(m["text"])?.includes(message) === true)) {
    return null;
  }
  const t = isObj(out) && isObj(out["thread"]) ? out["thread"] : {};
  return { state: "sent", thread, link: str(t["link"]), warning: null };
}

export function mergeKind(runs: MergeRuns): ClickKind {
  return once(
    "merge",
    (b, { good }) => {
      const id = String(b["id"]);
      const head = str(b["head"]);
      if (head === null || !/^[0-9a-f]{7,40}$/.test(head)) {
        throw new UsageError("merge needs { id, head }: the item and the head commit the confirmation showed");
      }
      runs.refuse(good, id, head);
      const card = good?.board.braids.flatMap((c) => [c, ...c.strands]).find((c) => c.id === id);
      const question = good?.board.questions?.find((q) => q.id === id && q.merge !== null);
      const pr = card?.merge?.pr ?? question?.merge?.pr;
      return { id, head, ...(pr === undefined ? {} : { pr }) };
    },
    (first) => (first.unsure === true ? "Merge: it may have been asked already; look at the coordinator's thread, or press Retry on its card" : "Merge: the coordinator is already being asked, or has been"),
    (body) => (typeof body["pr"] === "number" ? `Merge PR #${body["pr"]}` : `Merge ${String(body["id"])}`),
    {
      prepare: async (click) => {
        const asked = await runs.ask(click.body);
        return { pr: asked.pr, thread: asked.thread, message: asked.message };
      },
      send: async (_click, ask) => {
        const sent = await runs.t3(runs.root, ["thread", "send", ask.thread as string, ask.message as string]);
        if (sent.error === undefined && sent.status === 0) {
          return { state: "sent", thread: ask.thread ?? null, link: null, warning: null };
        }
        const why = (sent.stderr.trim().split("\n")[0] ?? "") || sent.error?.message || "t3 failed";
        // No exit status: it was killed or timed out, so T3 may have taken it. No `t3` at all: it didn't.
        const lost = sent.status === null && !/ENOENT/.test(sent.error?.message ?? "");
        return lost ? { state: "lost" } : ((await arrived(runs, ask)) ?? { state: "refused", why: `Not asked: ${why}` });
      },
      find: async (_click, ask) => arrived(runs, ask),
      done: (click, good) => {
        const pr = [...good.github.prs.values()].find((p) => p.number === click.ask?.pr);
        return pr === undefined || pr.state === "open" ? false : pr.state === "merged" ? true : "The PR was closed without a merge";
      },
    },
  );
}
