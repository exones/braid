// The actions of the board's page that write run in a thread of their own (0097/E), as the snooze write does (0097/D). Their `git`,
// `gh` and their waits for the record's, a plan's or the pauses' lock block that thread, never the board's: the board keeps answering,
// and an asynchronous write of its own that holds such a lock can finish, so neither hangs. The action's code is the one a command
// runs, unchanged. What it needs from the board (its last read, the `t3` runner) is asked for over messages, and what it asks of the
// board's next T3 read (`askNext`) comes back with its answer.
import { Worker } from "node:worker_threads";
import { NotNow, UsageError } from "../commands/usage-error.js";
import { refreshHolds } from "../braids/holdrecord.js";
import { PublicTextError } from "../braids/private-text.js";
import type { BoardData } from "./model.js";
import { askNext, type T3, type T3Runner } from "./t3.js";

export type ThreadedName = "hold" | "go" | "resume" | "autonomy" | "close" | "queue" | "unqueue" | "requeue" | "order" | "backlog" | "drop" | "undrop";

export interface ActionData {
  readonly name: ThreadedName;
  readonly root: string;
  readonly body: unknown;
  readonly snapshot: T3 | undefined;
  /** The click of the board's list this is a try of (0204/C): its commits name it. */
  readonly click?: string | undefined;
  /** Whether the action was given a board to ask for. */
  readonly board: boolean;
}

export type FromThread =
  | { readonly ask: "board"; readonly id: number }
  | { readonly ask: "t3"; readonly id: number; readonly root: string; readonly args: readonly string[]; readonly input?: string | undefined }
  | { readonly done: unknown; readonly asked: readonly string[] }
  | { readonly failed: string; readonly refused?: "usage" | "private" | "later"; readonly asked: readonly string[] };

export interface ToThread {
  readonly id: number;
  readonly value?: unknown;
  readonly error?: string;
}

/** The board action `name` of `root`, run in a thread; `t3` and `snapshot` are the board's. */
export function threadedAction(root: string, name: ThreadedName, t3: T3Runner, snapshot: () => T3 | undefined) {
  return (body: unknown, board?: () => Promise<BoardData | null>, _known?: unknown, click?: string): Promise<unknown> =>
    new Promise((done, fail) => {
      const data: ActionData = { name, root, body, snapshot: snapshot(), click, board: board !== undefined };
      const worker = new Worker(new URL("./action-worker.js", import.meta.url), { workerData: data });
      const reply = (id: number, run: () => Promise<unknown>): void =>
        void run().then(
          (value) => worker.postMessage({ id, value } satisfies ToThread),
          (error: unknown) => worker.postMessage({ id, error: error instanceof Error ? error.message : String(error) } satisfies ToThread),
        );
      let answered = false;
      worker.on("message", (m: FromThread) => {
        if ("ask" in m) {
          reply(m.id, async () => {
            if (m.ask === "board") {
              return (await board?.()) ?? null;
            }
            const r = await t3(m.root, m.args, m.input);
            // Only plain values cross to the thread: an error keeps its message and code (a timeout is told by it).
            return { status: r.status, stdout: r.stdout, stderr: r.stderr, ...(r.error === undefined ? {} : { error: { message: r.error.message, code: (r.error as NodeJS.ErrnoException).code } }) };
          });
          return;
        }
        answered = true;
        for (const number of m.asked) {
          askNext(root, number);
        }
        // What the thread wrote, the board's own copies don't have yet: the holds it keeps are read again before the reply.
        void refreshHolds(root)
          .catch(() => undefined)
          .then(() => {
            if ("done" in m) {
              done(m.done);
              return;
            }
            fail(m.refused === "later" ? new NotNow(m.failed) : m.refused === "usage" ? new UsageError(m.failed) : m.refused === "private" ? new PublicTextError(m.failed) : new Error(m.failed));
          });
      });
      worker.once("error", fail);
      worker.once("exit", (code) => {
        if (!answered) {
          fail(new Error(`the ${name} stopped without an answer (exit ${code})`));
        }
      });
    });
}
