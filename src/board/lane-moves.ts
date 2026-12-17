// The board's lane moves (0162/E): Queue, Unqueue, the line's order (drag and drop), To backlog, Drop and Undo drop. Each runs the
// command of the same name (src/commands/queue.ts, moves.ts), so a drop on the page and the command on a terminal make the same
// change by the same code: one commit to `pm/<slug>` for the queue, an event on `braid-requests` for a backlog, drop or undo. A
// refusal, or a write that can't be made (no network, a tip that kept moving), comes back as a message the page shows; nothing
// changed then, so the page puts the card back.
import type { Action } from "../commands/board.js";
import { backlogCommand, dropCommand } from "../commands/moves.js";
import { queueCommand, reorder, unqueueCommand } from "../commands/queue.js";
import type { Sources } from "../commands/coordinate.js";
import { UsageError } from "../commands/usage-error.js";

type Json = Record<string, unknown>;

const bodyOf = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});

/** The braid or strand a body names (`id`): `0310` or `0162/E`; `row` also takes a plan row with no braid yet (`P73`, 0171). */
function idOf(b: Json, verb: string, row = false): string {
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

/** A failure that isn't a usage error (git, the network) as a refusal that says nothing changed. */
async function guarded<T>(verb: string, run: () => T | Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof UsageError) {
      throw error;
    }
    throw new UsageError(`${verb} wasn't made: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}; nothing changed`);
  }
}

/** The seven actions: `queue { id, at? }`, `requeue { id }`, `unqueue { id }`, `order { order: [ids] }`, `backlog { id }`, `drop { id, why, force? }`, `undrop { id }`. */
export function laneMoveActions(root: string, src: Sources = {}): Readonly<Record<string, Action>> {
  return {
    queue: async (body) => {
      const b = bodyOf(body);
      const at = b["at"];
      if (at !== undefined && (typeof at !== "number" || !Number.isInteger(at) || at < 1)) {
        throw new UsageError("Queue: at is a place in the line, 1 for first");
      }
      return guarded("Queue", () => said(queueCommand(root, [idOf(b, "Queue"), ...(at === undefined ? [] : ["--at", String(at)])], src.gh === undefined ? {} : { gh: src.gh })));
    },
    unqueue: (body) => guarded("Unqueue", () => said(unqueueCommand(root, [idOf(bodyOf(body), "Unqueue", true)]))),
    // Back to the queue (0171): `braid queue <n>`, so a Working braid joins at the end of the line; the board's line wake tells its coordinator.
    requeue: (body) =>
      guarded("Back to the queue", () => {
        const id = idOf(bodyOf(body), "Back to the queue");
        // The user's move, whoever's thread started the board: never marked as the PM's.
        const out = queueCommand(root, [id], { env: {}, ...(src.gh === undefined ? {} : { gh: src.gh }) });
        const place = /at place (\d+) of /.exec(out.stdout)?.[1] ?? "?";
        return { ...said(out), text: `${id} goes back to the queue after this step, at place ${place} · its coordinator is told` };
      }),
    order: async (body) => {
      const order = bodyOf(body)["order"];
      if (!Array.isArray(order) || order.length === 0 || !order.every((n) => typeof n === "string" && /^(\d{4}|P\d+)$/.test(n))) {
        throw new UsageError("Order needs { order }: the braid numbers (or row ids) of the line, first in line first");
      }
      // The page names its cards: a row with no braid keeps its place, a braid waiting outside the line is left out (0171).
      return guarded("Order", () => said(reorder(root, order.join(","), undefined, {}, true)));
    },
    backlog: (body) => guarded("To backlog", () => said(backlogCommand(root, [idOf(bodyOf(body), "To backlog")], src))),
    drop: (body) => {
      const b = bodyOf(body);
      const why = typeof b["why"] === "string" ? b["why"] : "";
      return guarded("Drop", async () => said(await dropCommand(root, [idOf(b, "Drop"), "--why", why, ...(b["force"] === true ? ["--force"] : [])], src)));
    },
    undrop: (body) => guarded("Undo drop", async () => said(await dropCommand(root, [idOf(bodyOf(body), "Undo drop"), "--undo"], src))),
  };
}
