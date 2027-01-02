// The board's lane moves (0162/E): Queue, Unqueue, the line's order (drag and drop), To backlog, Drop and Undo drop. Each runs the
// command of the same name (src/commands/queue.ts, moves.ts), so a drop on the page and the command on a terminal make the same
// change by the same code: one commit to `pm/<slug>` for the queue, an event on `braid-records` for a backlog, drop or undo. A
// refusal, or a write that can't be made (no network, a tip that kept moving), comes back as a message the page shows; nothing
// changed then, so the page puts the card back.
import type { Action } from "../commands/board.js";
import { step } from "./action-steps.js";
import { backlogFromHeld, liftable, queueFromHeld } from "./held-moves.js";
import { laterOf } from "./holding.js";
import { readPlansSync } from "./plans.js";
import type { T3, T3Runner } from "./t3.js";
import { backlogCommand, dropCommand } from "../commands/moves.js";
import { dropFromLine, liftLines, queueCommand, reorder, unqueueCommand } from "../commands/queue.js";
import type { Sources } from "../commands/coordinate.js";
import { NotNow, UsageError } from "../commands/usage-error.js";
import { clickMade, clickStep } from "../braids/gitbranch.js";
import { checkPublicText, PublicTextError } from "../braids/private-text.js";
import { REQUESTS_BRANCH } from "../braids/requests.js";

type Json = Record<string, unknown>;

const bodyOf = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});

/** The braid or strand a body names (`id`): `0310` or `0162/E`; `row` also takes a plan row with no braid yet (`P73`, 0171). */
export function idOf(b: Json, verb: string, row = false): string {
  const id = typeof b["id"] === "string" ? b["id"].trim() : "";
  if (!/^\d{4}(\/[A-Za-z]{1,2})?$/.test(id) && !(row && /^P\d+$/.test(id))) {
    throw new UsageError(`${verb} needs { id }: a braid number like 0310 or a strand like 0162/E`);
  }
  return id;
}

/** What a command said, as the action's reply: the first line is what the page's confirmation shows. */
const said = (out: { readonly stdout: string; readonly stderr: string }): { readonly ok: true; readonly text: string; readonly note: string } => ({
  ok: true,
  text: out.stdout.split("\n")[0] ?? "",
  note: out.stderr.trim(),
});

/** A failure that isn't a refusal of its own (git, the network) as one that says nothing changed. */
async function guarded<T>(verb: string, run: () => T | Promise<T>): Promise<T> {
  try {
    return await step(verb, "move", run);
  } catch (error) {
    if (error instanceof UsageError || error instanceof PublicTextError) {
      throw error;
    }
    throw new NotNow(`${verb} wasn't made: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}; nothing changed`);
  }
}

const DONE = { ok: true as const, text: "", note: "" };

/** One write of a click of the board's list, once: a try after a crash finds it made (0204/C), and lifts what a line write lifts. */
function once<T>(root: string, name: "line" | "backlog", run: () => T): T | typeof DONE {
  if (clickMade(root, name) === null) {
    return clickStep(name, run);
  }
  if (name === "line") {
    liftLines(root);
  }
  return DONE;
}

/** How many braids the later Holds that passed a click (`later`) put at the front of their programmes' lines: its place counts from there. */
function putFirst(root: string, later: ReadonlySet<string>): number {
  const plan = readPlansSync(root).find((p) => later.has(`pm/${p.slug}`))?.plan;
  const n = plan?.hold == null ? 0 : plan.queue.findIndex((e) => e.since !== plan.hold?.since);
  return n < 0 ? (plan?.queue.length ?? 0) : n;
}

/** What a Held card's moves need to lift the hold and tell the threads (the board's Go). */
export interface HeldSeam {
  readonly t3: T3Runner;
  readonly snapshot: () => T3 | undefined;
}

/** The seven actions: `queue { id, at?, release? }`, `requeue { id }`, `unqueue { id }`, `order { order: [ids] }`, `backlog { id, release? }` (`release`: a Held card's move, which lifts the hold, unless a later Hold of the braid passed it), `drop { id, why, force? }`, `undrop { id }`. */
export function laneMoveActions(root: string, src: Sources = {}, held?: HeldSeam): Readonly<Record<string, Action>> {
  return {
    queue: async (body, board) => {
      const b = bodyOf(body);
      const asked = b["at"];
      if (asked !== undefined && (typeof asked !== "number" || !Number.isInteger(asked) || asked < 1)) {
        throw new UsageError("Queue: at is a place in the line, 1 for first");
      }
      const at = asked === undefined ? undefined : asked + putFirst(root, laterOf(b));
      if (b["release"] === true && held !== undefined) {
        const id = idOf(b, "Queue");
        const data = board === undefined ? null : await board();
        return guarded("Queue", async () => {
          if (clickMade(root, "release") !== null) {
            return DONE;
          }
          const stays = laterOf(b).has(id) ? ("stays" as const) : undefined;
          if (stays === undefined && liftable(root, id, "Queue", false, laterOf(b).has("all")) === null) {
            return once(root, "line", () => said(queueCommand(root, [id, ...(at === undefined ? [] : ["--at", String(at)])], src.gh === undefined ? {} : { gh: src.gh })));
          }
          const text = await queueFromHeld(root, id, at, { t3: held.t3, snapshot: held.snapshot(), data, gh: src.gh }, stays);
          return { ok: true as const, text, note: "" };
        });
      }
      return guarded("Queue", () => once(root, "line", () => said(queueCommand(root, [idOf(b, "Queue"), ...(at === undefined ? [] : ["--at", String(at)])], src.gh === undefined ? {} : { gh: src.gh }))));
    },
    unqueue: (body) => guarded("Unqueue", () => once(root, "line", () => said(unqueueCommand(root, [idOf(bodyOf(body), "Unqueue", true)])))),
    // Back to the queue (0171): `braid queue <n>`, so a Working braid joins at the end of the line; the board's line wake tells its coordinator.
    requeue: (body) =>
      guarded("Back to the queue", () => once(root, "line", () => {
        const id = idOf(bodyOf(body), "Back to the queue");
        // The user's move, whoever's thread started the board: never marked as the PM's.
        const out = queueCommand(root, [id], { env: {}, ...(src.gh === undefined ? {} : { gh: src.gh }) });
        const place = /at place (\d+) of /.exec(out.stdout)?.[1] ?? "?";
        return { ...said(out), text: `${id} goes back to the queue after this step, at place ${place} · its coordinator is told` };
      })),
    order: async (body) => {
      const order = bodyOf(body)["order"];
      if (!Array.isArray(order) || order.length === 0 || !order.every((n) => typeof n === "string" && /^(\d{4}|P\d+)$/.test(n))) {
        throw new UsageError("Order needs { order }: the braid numbers (or row ids) of the line, first in line first");
      }
      // The page names its cards: a row with no braid keeps its place, a braid waiting outside the line is left out (0171).
      return guarded("Order", () => once(root, "line", () => said(reorder(root, order.join(","), undefined, {}, true))));
    },
    backlog: async (body, board) => {
      const b = bodyOf(body);
      const id = idOf(b, "To backlog");
      const data = b["release"] === true && board !== undefined ? await board() : null;
      return guarded("To backlog", async () => {
        if (clickMade(root, "release") !== null) {
          return DONE;
        }
        const stays = laterOf(b).has(id) ? ("stays" as const) : undefined;
        if (b["release"] !== true || held === undefined || (stays === undefined && liftable(root, id, "To backlog", true, laterOf(b).has("all")) === null)) {
          const out = once(root, "backlog", () => said(backlogCommand(root, [id], src)));
          if (b["release"] === true && out === DONE && clickMade(root, "line") === null) {
            // The hold went meanwhile, between this click's own steps: what is left is its place in the line.
            clickStep("line", () => dropFromLine(root, id));
          }
          return out;
        }
        const text = await backlogFromHeld(root, id, null, "user", { t3: held.t3, snapshot: held.snapshot(), data, gh: src.gh }, stays);
        return { ok: true as const, text, note: "" };
      });
    },
    drop: (body) => {
      const b = bodyOf(body);
      const why = typeof b["why"] === "string" ? b["why"] : "";
      return guarded("Drop", async () => {
        const id = idOf(b, "Drop");
        // Checked here first, so the page names its own field and not the command's flag.
        checkPublicText(root, REQUESTS_BRANCH, [["the reason", why]], undefined, undefined, true);
        return said(await dropCommand(root, [id, "--why", why, ...(b["force"] === true ? ["--force"] : [])], src));
      });
    },
    undrop: (body) => guarded("Undo drop", () => once(root, "backlog", async () => said(await dropCommand(root, [idOf(bodyOf(body), "Undo drop"), "--undo"], src)))),
  };
}
