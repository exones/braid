// One action of the board's page, in a thread of its own (`threadedAction`, src/board/action-thread.ts).
import { parentPort, workerData } from "node:worker_threads";
import { NotNow, UsageError } from "../commands/usage-error.js";
import { workOnClick } from "../braids/gitbranch.js";
import { PublicTextError } from "../braids/private-text.js";
import type { ActionData, FromThread, ToThread } from "./action-thread.js";
import type { BoardData } from "./model.js";
import { askedBraids, type T3Result, type T3Runner } from "./t3.js";

const { name, root, body, snapshot, click, board } = workerData as ActionData;
workOnClick(click ?? null);

type Asked = { [K in "board" | "t3"]: Omit<Extract<FromThread, { ask: K }>, "id"> }["board" | "t3"];
const waiting = new Map<number, { done: (value: unknown) => void; fail: (error: Error) => void }>();
let asks = 0;
const ask = (what: Asked): Promise<unknown> =>
  new Promise((done, fail) => {
    waiting.set(++asks, { done, fail });
    parentPort?.postMessage({ ...what, id: asks });
  });
parentPort?.on("message", (m: ToThread) => {
  const w = waiting.get(m.id);
  waiting.delete(m.id);
  if (m.error === undefined) {
    w?.done(m.value);
  } else {
    w?.fail(new Error(m.error));
  }
});

const t3: T3Runner = async (at, args, input) => {
  const r = (await ask({ ask: "t3", root: at, args, input })) as Omit<T3Result, "error"> & { error?: { message: string; code?: string } };
  const { error, ...rest } = r;
  return { ...rest, ...(error === undefined ? {} : { error: Object.assign(new Error(error.message), { code: error.code }) }) };
};

/** Only the module the action needs is loaded: the thread starts for one action. */
async function run(): Promise<unknown> {
  const data = board ? () => ask({ ask: "board" }) as Promise<BoardData | null> : undefined;
  if (name === "hold" || name === "go") {
    const { goAction, holdAction } = await import("./holding.js");
    return (name === "hold" ? holdAction(root, undefined, undefined, () => snapshot) : goAction(root, t3, () => snapshot))(body, data);
  }
  if (name === "resume") {
    return (await import("../commands/board.js")).resumeAction(root)(body, data);
  }
  if (name === "autonomy" || name === "close") {
    const { autonomyAction, closeAction } = await import("../commands/programme.js");
    return name === "autonomy" ? autonomyAction(root)(body) : closeAction(root)(body, data);
  }
  const { laneMoveActions } = await import("./lane-moves.js");
  return laneMoveActions(root, {}, { t3, snapshot: () => snapshot })[name]?.(body, data);
}

/** The thread ends once nothing waits: its port is closed after the answer. */
const answer = (m: FromThread): void => {
  parentPort?.postMessage(m);
  parentPort?.close();
};
run().then(
  (done) => answer({ done, asked: askedBraids() }),
  (error: unknown) => {
    const failed = error instanceof Error ? error.message : String(error);
    const refused = error instanceof NotNow ? "later" : error instanceof UsageError ? "usage" : error instanceof PublicTextError ? "private" : undefined;
    answer({ failed, ...(refused === undefined ? {} : { refused }), asked: askedBraids() });
  },
);
