// The thread the running board starts its processes from (src/braids/offthread.ts): one message in per process, one out with its
// process id and one with its result.
import { parentPort } from "node:worker_threads";
import { startProcess, type Answered, type Asked, type Started } from "./offthread.js";

const port = parentPort;
port?.on("message", (asked: Asked) => {
  const say = (a: Omit<Answered, "id">): void => port.postMessage({ id: asked.id, ...a } satisfies Answered);
  try {
    const pid = startProcess(asked, (error, stdout, stderr) =>
      say({ error: error === null ? null : { message: error.message, code: error.code ?? null, killed: error.killed ?? false, signal: error.signal ?? null }, stdout, stderr }),
    );
    if (pid !== undefined) {
      port.postMessage({ id: asked.id, pid } satisfies Started);
    }
  } catch (error) {
    say({ error: { message: error instanceof Error ? error.message : String(error), code: (error as { code?: string }).code ?? null }, stdout: "", stderr: "" });
  }
});
