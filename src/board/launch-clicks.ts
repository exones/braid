// Start and Merge as clicks of the outgoing list (0204/D, docs/board.md "Start and Merge on their way"): saved and answered at once, checked
// on fresh reads right before T3 is asked, and on the list until the board's read shows the coordinator running or the PR merged. A reply
// that got lost is looked up, never sent again by itself.
import { NotNow, UsageError } from "../commands/usage-error.js";
import { coordinatorWarning, type StartContext } from "./model.js";
import { heldAfter } from "./move-clicks.js";
import { pressedAt, type Answer, type Ask, type Click, type ClickKind, type Once, type Sent, type Shown } from "./outgoing.js";
import type { T3Runner } from "./t3.js";
import type { Good } from "./feed.js";
import { notInstalled } from "./timeout.js";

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

/**
 * A Hold that is saved and not on the record yet holds the braid all the same: what the checks read doesn't have it. Its own, its
 * programme's (the braid's programme by the board's last read) or Hold all.
 */
function refuseHeld(what: "Start" | "Merge", id: string, good: Good | undefined, holds: readonly Click[]): void {
  const number = id.split("/")[0] ?? id;
  const programme = good?.board.braids.find((c) => c.id === number)?.programme ?? null;
  for (const { body, label } of holds) {
    const slug = str(body["programme"]);
    const own = str(body["id"]) ?? str(body["braid"]);
    if (body["all"] === true || own === number || (slug !== null && slug === programme)) {
      throw new UsageError(`${what}: ${label} is on its way and not on the record yet; Go releases it`);
    }
    if (slug !== null && good === undefined) {
      throw new NotNow(`${what}: a Hold of ${slug} is on its way, and the board hasn't read whose braid this is`);
    }
  }
}

/** `again`: what a second press says while the first is on its way. */
function once(name: "start" | "merge", checked: (body: Record<string, unknown>, shown: Shown, at: Date) => Record<string, unknown>, again: (first: Click) => string, label: (body: Body) => string, run: Once): ClickKind {
  return {
    checked: (raw, at, _known, shown) => {
      const b = isObj(raw) ? raw : {};
      if (str(b["id"]) === null) {
        throw new UsageError(name === "start" ? "start needs { id }: the braid to start" : "merge needs { id, head }: the item and the head commit the confirmation showed");
      }
      const body = checked(b, shown, at);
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
  /** The title the launched thread gets. */
  readonly title: (plan: StartPlan) => string;
  readonly t3: T3Runner;
  readonly root: string;
}

const rowId = (t: Record<string, unknown>): string | null => str(t["threadId"]) ?? str(t["id"]);
/** The most threads made since the click that are asked for their branch. */
const SHOWN = 20;

/**
 * The thread this launch made: one made since the click that has its title, or else its branch, which only `thread show` says (the rows of
 * `thread list` have none). Its branch was free before the launch in Git, but a thread of an older, deleted branch may still name it, so the
 * time counts too; and a coordinator switches its checkout to the braid branch, so the title counts first. `unread`: T3 couldn't list its
 * threads, so it isn't known whether there is one.
 */
async function launched(runs: StartRuns, click: Click, ask: Ask): Promise<Sent | "unread" | null> {
  const listed = await runs.t3(runs.root, ["thread", "list", "--project", runs.project(), "--json"]);
  if (listed.error !== undefined || listed.status !== 0) {
    // With no `t3` at all nothing was launched either.
    return listed.error !== undefined && notInstalled(listed.error) ? null : "unread";
  }
  const raw = jsonOf(listed.stdout);
  const rows: unknown = Array.isArray(raw) ? raw : isObj(raw) ? raw["threads"] : [];
  const since = Date.parse(click.at);
  const newer = (Array.isArray(rows) ? rows : []).filter(isObj).filter((t) => Date.parse(str(t["createdAt"]) ?? "") >= since).sort((a, b) => String(a["createdAt"]).localeCompare(String(b["createdAt"])));
  let row = newer.find((t) => t["title"] === ask.title);
  for (const t of row === undefined ? newer.slice(0, SHOWN) : []) {
    const id = rowId(t);
    if (id === null) {
      continue;
    }
    const shown = await runs.t3(runs.root, ["thread", "show", id, "--json"]);
    const out = shown.error === undefined && shown.status === 0 ? jsonOf(shown.stdout) : null;
    if (isObj(out) && isObj(out["thread"]) && out["thread"]["branch"] === ask.branch) {
      row = t;
      break;
    }
  }
  if (row === undefined) {
    return null;
  }
  const warning = coordinatorWarning({ provider: str(row["providerInstanceId"]), model: str(row["model"]) }, runs.context());
  return { state: "sent", thread: rowId(row), link: str(row["link"]), warning };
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
      prepare: async (click, good, holds) => {
        const id = String(click.body["id"]);
        refuseHeld("Start", id, good, holds());
        const plan = await runs.ask(click.body);
        // One pressed while the checks read.
        refuseHeld("Start", id, good, holds());
        plans.set(click.id, plan);
        return { base: plan.base, branch: plan.branch, planned: plan.planned, title: runs.title(plan) };
      },
      send: async (click, ask) => {
        const plan = plans.get(click.id) as StartPlan;
        plans.delete(click.id);
        const out = await runs.launch(plan);
        if (out.state !== "refused") {
          return out.state === "sent" ? out : { state: "lost" };
        }
        // T3 can fail after it has made the thread.
        const seen = await launched(runs, click, ask);
        return seen === "unread" ? { state: "lost" } : (seen ?? { state: "refused", why: `Not started: ${out.why ?? "t3 failed"}` });
      },
      find: async (click, ask) => (ask.branch === undefined ? null : launched(runs, click, ask)),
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

/** The thread as T3 shows it with its last messages; null when it can't be asked. */
async function shownThread(runs: MergeRuns, thread: string): Promise<{ readonly thread: Record<string, unknown>; readonly said: readonly { readonly run: string; readonly text: string }[] } | null> {
  const shown = await runs.t3(runs.root, ["thread", "show", thread, "--messages", "20", "--json"]);
  const out = shown.error === undefined && shown.status === 0 ? jsonOf(shown.stdout) : null;
  if (!isObj(out)) {
    return null;
  }
  const messages = Array.isArray(out["messages"]) ? out["messages"].filter(isObj) : [];
  // A message has no time of its own: its run tells it from an earlier one that said the same.
  const said = messages.filter((m) => m["role"] === "user").map((m) => ({ run: str(m["runId"]) ?? "", text: str(m["text"]) ?? "" }));
  return { thread: isObj(out["thread"]) ? out["thread"] : {}, said };
}

/** Whether the thread has the message of this ask; null when T3 doesn't show it, which says nothing: it may wait in the queue. */
async function arrived(runs: MergeRuns, ask: Ask): Promise<Sent | "unread" | null> {
  const { thread, message } = ask;
  if (thread === undefined || thread === null || message === undefined) {
    return null;
  }
  const shown = await shownThread(runs, thread);
  if (shown === null) {
    return "unread";
  }
  if (!shown.said.some((m) => m.text.includes(message) && ask.had?.includes(m.run) !== true)) {
    return null;
  }
  return { state: "sent", thread, link: str(shown.thread["link"]), warning: null };
}

export function mergeKind(runs: MergeRuns): ClickKind {
  return once(
    "merge",
    (b, { good }, at) => {
      const id = String(b["id"]);
      const head = str(b["head"]);
      if (head === null || !/^[0-9a-f]{7,40}$/.test(head)) {
        throw new UsageError("merge needs { id, head }: the item and the head commit the confirmation showed");
      }
      runs.refuse(good, id, head);
      const card = good?.board.braids.flatMap((c) => [c, ...c.strands]).find((c) => c.id === id);
      const question = good?.board.questions?.find((q) => q.id === id && q.merge !== null);
      const pr = card?.merge?.pr ?? question?.merge?.pr;
      // How long the browser kept it: a time of this board's clock, as of a move.
      const age = typeof b["age"] === "number" && b["age"] > 0 ? b["age"] : 0;
      return { id, head, ...(pr === undefined ? {} : { pr }), ...(age === 0 ? {} : { clicked: new Date(at.getTime() - age).toISOString() }) };
    },
    (first) => (first.unsure === true ? "Merge: it may have been asked already; look at the coordinator's thread, or press Retry on its card" : "Merge: the coordinator is already being asked, or has been"),
    (body) => (typeof body["pr"] === "number" ? `Merge PR #${body["pr"]}` : `Merge ${String(body["id"])}`),
    {
      prepare: async (click, good, holds, known) => {
        const id = String(click.body["id"]);
        refuseHeld("Merge", id, good, holds());
        const asked = await runs.ask(click.body);
        const before = await shownThread(runs, asked.thread);
        if (before === null) {
          throw new NotNow("Merge: T3 couldn't be read");
        }
        // One on the record since the press (0204/G): a Hold stops what was pressed before it.
        const late = await heldAfter(runs.root, id.split("/")[0] ?? id, known(), pressedAt(click));
        if (late !== null) {
          const what = late.card === "all" ? "everything" : late.card.startsWith("pm/") ? `programme ${late.card.slice(3)}` : late.card;
          const words = {
            after: `${what} was held after you pressed Merge; Go releases it`,
            untimed: `${what} is held, and when isn't known, so it may have been after you pressed Merge; Go releases it`,
            unreadable: `the hold record of ${what} can't be read, so it can't be told whether it was held after you pressed Merge; braid release ${late.card === "all" ? "--all" : late.card} clears it`,
          };
          throw new UsageError(`Merge: ${words[late.why]}`);
        }
        // One pressed while the checks read.
        refuseHeld("Merge", id, good, holds());
        return { pr: asked.pr, thread: asked.thread, message: asked.message, had: before.said.filter((m) => m.text.includes(asked.message)).map((m) => m.run) };
      },
      send: async (_click, ask) => {
        const sent = await runs.t3(runs.root, ["thread", "send", ask.thread as string, ask.message as string]);
        if (sent.error === undefined && sent.status === 0) {
          return { state: "sent", thread: ask.thread ?? null, link: null, warning: null };
        }
        const why = (sent.stderr.trim().split("\n")[0] ?? "") || sent.error?.message || "t3 failed";
        // No exit status: it was killed or timed out, so T3 may have taken it. No `t3` at all: it didn't.
        const lost = sent.status === null && !/ENOENT/.test(sent.error?.message ?? "");
        if (lost) {
          return { state: "lost" };
        }
        const seen = await arrived(runs, ask);
        return (seen === "unread" ? null : seen) ?? { state: "refused", why: `Not asked: ${why}` };
      },
      find: async (_click, ask) => arrived(runs, ask),
      done: (click, good) => {
        const pr = [...good.github.prs.values()].find((p) => p.number === click.ask?.pr);
        return pr === undefined || pr.state === "open" ? false : pr.state === "merged" ? true : "The PR was closed without a merge";
      },
    },
  );
}
