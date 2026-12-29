// A fake T3 for the tests of Start and Merge as clicks (0204/D): the threads it made and the messages it took are files in `dir`, so that a
// board process that is killed and the next one read the same.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The fields a real T3 (0.1.17) prints, read once with `thread list --json` and `thread show --json`: a row of the list has no `branch`, and
 * a message has no time. The fake prints these and nothing else.
 */
const ROW_KEYS = ["threadId", "projectId", "title", "link", "createdBy", "creationSource", "status", "latestRunId", "providerInstanceId", "model", "runtimeMode", "interactionMode", "linkedPullRequest", "pullRequests", "pullRequestCount", "openPullRequestCount", "settled", "settledAt", "snoozed", "snoozedUntil", "pinned", "blockedOnThreadWait", "pendingBackgroundTasks", "waitingForInput", "parentThreadId", "relationshipToParent", "itemCount", "createdAt", "updatedAt"];
const SHOWN_KEYS = ["threadId", "projectId", "title", "link", "createdBy", "creationSource", "status", "latestRunId", "activeRunId", "providerInstanceId", "model", "runtimeMode", "interactionMode", "linkedPullRequest", "pullRequests", "pullRequestCount", "openPullRequestCount", "titleRegeneration", "branch", "worktreePath", "parentThreadId", "relationshipToParent", "runCount", "itemCount", "pendingRequestCount", "archived", "settled", "settledAt", "snoozed", "snoozedUntil", "pinned", "createdAt", "updatedAt"];
const only = (keys: readonly string[], values: Readonly<Record<string, unknown>>) => Object.fromEntries(keys.map((k) => [k, values[k] ?? null]));

export interface Fake {
  readonly run: (root: string, args: readonly string[]) => Promise<{ readonly status: number | null; readonly stdout: string; readonly stderr: string }>;
  readonly calls: (verb: string) => readonly (readonly string[])[];
}

const lines = (file: string): string[][] => (existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as string[]) : []);
const json = (v: unknown) => Promise.resolve({ status: 0, stdout: JSON.stringify(v), stderr: "" });

/** `hang`: `before` or `after` makes a `thread start` or `send` hang before or after T3 took it; `lost` takes it and answers nothing. */
export function fakeT3(dir: string, hang: () => "before" | "after" | "lost" | null = () => null): Fake {
  const made = join(dir, "threads.jsonl");
  const sent = join(dir, "sent.jsonl");
  const log = join(dir, "calls.jsonl");
  const take = (file: string, line: readonly string[]): void => appendFileSync(file, `${JSON.stringify(line)}\n`);
  return {
    calls: (verb) => lines(log).filter((a) => a[1] === verb),
    run: (_root, args) => {
      take(log, args);
      const verb = args[1];
      const threads = () => lines(made).map(([threadId, branch, title, createdAt]) => ({ threadId, branch, title, createdAt, status: "completed", providerInstanceId: "Claude_Everix", model: "other-model" }));
      if (verb === "list") {
        return json(threads().map((t) => only(ROW_KEYS, t)));
      }
      if (verb === "show") {
        const said = lines(sent).filter(([t]) => t === args[2]).map(([, text], i) => ({ role: "user", runId: `run-${i + 1}`, text }));
        return json({ thread: only(SHOWN_KEYS, threads().find((t) => t.threadId === args[2]) ?? { threadId: args[2] }), messages: said, error: null });
      }
      const how = hang();
      const taken = how !== "before";
      if (taken && verb === "start") {
        take(made, [`new-${lines(made).length + 1}`, args[args.indexOf("--branch") + 1] as string, args[args.indexOf("--title") + 1] as string, new Date().toISOString()]);
      }
      if (taken && verb === "send") {
        take(sent, [args[2] as string, args[3] as string]);
      }
      if (how === "before" || how === "after") {
        writeFileSync(join(dir, "t3.at"), "");
        return new Promise(() => {});
      }
      if (how === "lost") {
        return Promise.resolve({ status: null, stdout: "", stderr: "" });
      }
      return json(verb === "start" ? { threadId: `new-${lines(made).length}` } : {});
    },
  };
}
