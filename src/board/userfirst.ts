// The user's messages first (0196/A, docs/board.md "Wakes"): in each coordinator and PM thread, a waiting message of the user's,
// and a message of the board's that carries the user's answer or merge, is moved before the first agent's message
// (`t3_queue` reorder), the user's keeping their order. A message of the board's (no sender thread) never moves past another of the
// board's, whatever it says: it goes up only to just behind the last one ahead of it, so an answer (and a resume edited into it)
// stays behind the pause or hold sent before it. The worklist message is true at any moment, so it may be passed. Each is moved once. Only messages can be reordered: a helper's report or a
// notification older than the message in front still goes first.
import type { McpClient } from "../t3mcp/client.js";
import { waitingIn, type QueueSource, type WaitingMessage } from "../usage/t3queue.js";
import { watched } from "./valve.js";
import type { Waker } from "./wake.js";
import { isWorklistText } from "./worklist.js";

/** A line of the board's that carries the user's answer, dismissal or merge (the texts of src/board/wake.ts and the page's Merge). */
const USERS = [
  /^Wake: \S+ answered (late )?by the user\b/m,
  /^Wake: the answer to \S+ changed\. The user /m,
  /^Wake: \S+ dismissed by the user\b/m,
  /^\S+ (answered|dismissed) by the user\b/m,
  /^Merge #\d+ at [0-9a-f]+, from the board\./m,
];

export const usersMessage = (m: Pick<WaitingMessage, "writer" | "text">): boolean => m.writer === "user" || (m.writer === "other" && USERS.some((r) => r.test(m.text)));

export function userFirst(mcp: () => McpClient | null, queue: QueueSource): Waker {
  const moved = new Set<string>();
  return async ({ good }, _at, warn) => {
    const client = mcp();
    const view = client === null ? null : queue();
    if (client === null || view === null) {
      return;
    }
    for (const w of watched(good.board, good.t3, good.sig, null)) {
      const rows: readonly WaitingMessage[] = waitingIn(view, w.thread)?.messages.filter((m) => m.lane === "message") ?? [];
      /** The lane as it is after the moves made so far. */
      const order = [...rows];
      for (const m of rows) {
        if (!usersMessage(m) || moved.has(m.run)) {
          continue;
        }
        const from = order.indexOf(m);
        const agent = order.findIndex((x) => x.writer === "agent");
        const behind = m.writer === "other" ? order.slice(0, from).findLastIndex((x) => x.writer === "other" && !isWorklistText(x.text)) + 1 : 0;
        const to = Math.max(agent, behind);
        if (agent < 0 || to >= from) {
          continue;
        }
        try {
          await client.callTool("t3_queue", { action: "reorder", threadId: w.thread, queuedRunId: m.run, beforeRunId: order[to]?.run });
          moved.add(m.run);
          order.splice(to, 0, ...order.splice(from, 1));
        } catch (error) {
          // The next one must not overtake it: tried again at the next refresh.
          warn(`a message of the user's couldn't be moved to the front (${error instanceof Error ? error.message : String(error)})`, `reorder ${m.run}`);
          break;
        }
      }
    }
  };
}
