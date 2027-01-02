// The send of a click on the page (the answer's wake, Retry) over T3's MCP when signed in (0097/E): `t3 thread send` takes seconds
// to start. `mode: "auto"`: an idle thread starts; a working one reads the text within its running turn instead of starting a turn
// for each answer after it. The `t3` command line can only queue, so signed out it is the next turn.
import { McpError, type McpClient } from "../t3mcp/client.js";
import type { T3Runner } from "./t3.js";

/** `cli`, except that a `thread send` goes over the signed-in client when there is one. */
export function signedSend(client: () => McpClient | null, cli: T3Runner): T3Runner {
  return async (root, args, input, options) => {
    const [command, verb, thread, given] = args;
    const message = given === "-" ? input : given;
    const signedIn = command === "thread" && verb === "send" && args.length === 4 ? client() : null;
    if (signedIn === null || thread === undefined || message === undefined) {
      return cli(root, args, input, options);
    }
    try {
      await signedIn.callTool("t3_thread_send", { threadId: thread, message, mode: "auto" });
      return { status: 0, stdout: "", stderr: "" };
    } catch (error) {
      // T3 surely didn't take it (the sign-in, a JSON-RPC or tool failure, a 4xx): the command line may send. No answer, or one
      // that doesn't say: it may have arrived, so it isn't sent a second time here; the record keeps the wake as not delivered and
      // it is tried again as any failed one.
      if (error instanceof McpError && error.kind !== "unreachable" && !error.unsure) {
        return cli(root, args, input, options);
      }
      return { status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
    }
  };
}
