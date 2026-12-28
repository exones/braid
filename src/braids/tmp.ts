import { isMainThread, threadId } from "node:worker_threads";

/**
 * The temporary file a write of `file` renames from: one per process, and one more per thread of it. The board's actions write in a
 * thread of their own (src/board/action-thread.ts), so a name by the process id alone could be written by two threads at once.
 */
export const tmpOf = (file: string): string => `${file}.${process.pid}${isMainThread ? "" : `.${threadId}`}.tmp`;
