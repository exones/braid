// The one delivery seam (0086/E): every text the board sends a thread for a hold, a Go, a limit pause or its resume goes through `deliver`.
// Today it is `t3 thread send` on standard input (no shell quoting); a send to a busy thread queues behind its turn. 0080 replaces
// this body by an interrupt through T3's API; nothing else in the hold and go paths calls `t3 thread send`.
import type { T3Runner } from "./t3.js";

/** How many times a text is tried on one thread before the send counts as failed. */
export const DELIVER_TRIES = 2;

export type Delivered = { readonly ok: true; /** The notice gate (src/board/notices.ts) holds the text for its thread's window: not delivered yet, not a failure. */ readonly queued?: true } | { readonly ok: false; readonly reason: string };

/** Delivers `text` to `thread`: up to `tries` sends (DELIVER_TRIES by default); the last failure's first line when none went through. */
export async function deliver(t3: T3Runner, root: string, thread: string, text: string, tries: number = DELIVER_TRIES): Promise<Delivered> {
  let reason = "t3 failed";
  for (let i = 0; i < tries; i++) {
    try {
      const r = await t3(root, ["thread", "send", thread, "-"], text);
      if (r.queued === true) {
        return { ok: true, queued: true };
      }
      if (r.error === undefined && r.status === 0) {
        return { ok: true };
      }
      reason = (r.stderr.trim().split("\n")[0] ?? "") || r.error?.message || "t3 failed";
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    }
  }
  return { ok: false, reason };
}
