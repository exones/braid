// The fake T3 of the tests of 0204/C, on its own: a board process that is killed loads it, and must make no folder it can't remove.
export const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
export const CO = "c0000001-f696-4f45-8e45-f35a4a90cf9b";
export const CO3 = "c0000003-f696-4f45-8e45-f35a4a90cf9b";

export interface FakeT3 {
  readonly run: (root: string, args: readonly string[], input?: string) => Promise<{ status: number; stdout: string; stderr: string }>;
  readonly sent: { thread: string; text: string }[];
  /** Threads T3 refuses a send to. */
  readonly away: Set<string>;
}
const agent = (threadId: string, title: string) => ({ threadId, projectId: "p1", title, status: "running", updatedAt: new Date().toISOString(), settled: false, relationshipToParent: null, pendingBackgroundTasks: [] });
/** T3 with the coordinators of 0001 (working) and 0003, and the PM. */
export function fakeT3(sent: { thread: string; text: string }[] = [], hang?: (when: "before" | "after") => Promise<unknown> | null): FakeT3 {
  const away = new Set<string>();
  const ok = (data: unknown) => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });
  return {
    sent,
    away,
    run: async (_root, args, input) => {
      const thread = args[2] ?? "";
      if (args[1] === "list") {
        return ok([agent(CO, "🧵 proj 0001 coordinator: run"), agent(CO3, "🧵 proj 0003 coordinator: run"), agent(PM, "🧭 proj demo pm")]);
      }
      if (args[1] === "show") {
        return ok({ thread: { threadId: thread, status: "running", worktreePath: null, branch: null, pendingRequestCount: 0 }, messages: [] });
      }
      if (args[1] === "send") {
        await hang?.("before");
        if (away.has(thread)) {
          return { status: 1, stdout: "", stderr: "unknown thread" };
        }
        sent.push({ thread, text: input ?? args[3] ?? "" });
        await hang?.("after");
      }
      return ok({});
    },
  };
}
