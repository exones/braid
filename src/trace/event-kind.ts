// The event kind of a command, in a module of its own: the CLI asks it before every command, and a read-only command
// must not load the trace record (src/trace/events.ts) to hear that it writes nothing (0152/B).

/**
 * The event kind of a command, or null when it only reads. `pause --hold` is a hold, `pause --provider` a pause; waits and
 * the gate are events too (their duration is the wait). Commands that write only machine settings (`trace`, `t3 set`,
 * `projects`, `notify`) are not braid state.
 */
export function eventKindOf(argv: readonly string[]): string | null {
  const [first, second] = argv;
  switch (first) {
    case "launch":
    case "start":
    case "accept":
    case "ask":
    case "answer":
    case "withdraw":
    case "forward":
    case "review":
    case "clean":
    case "eta":
    case "handover":
    case "title":
    case "log":
    case "report":
    case "brief":
    case "edit":
    case "backlog":
    case "drop":
    case "new":
      return first;
    case "strand":
      return second === "new" ? "new-strand" : null;
    case "handoff":
      return argv.some((a) => a === "--file" || a.startsWith("--file=")) ? "handoff" : null;
    case "pause":
      return argv.includes("--hold") ? "hold" : "pause";
    case "resume":
      // `resume --limit` clears the pause through the board's one resume path, which records it (src/board/resume.ts): not twice.
      return argv.includes("--limit") ? null : "resume";
    case "wait":
      return "ci-wait";
    case "pr":
      return second === "wait" ? "ci-wait" : null;
    case "gate":
      return "gate";
    case "note":
      return "note";
    case "inbox":
      return ["take", "pass", "drop", "reopen"].includes(second ?? "") ? `inbox-${second}` : null;
    case "import-backlog":
      return argv.includes("--dry-run") ? null : "import-backlog";
    default:
      return null;
  }
}
