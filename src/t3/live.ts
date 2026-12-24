// The checkouts of every live T3 thread, subagents included at any depth, for `braid clean` (0085/B): T3's own live list
// (`t3_thread_list` with `allProjects`, `includeSubagents` and the live statuses) over the stored sign-in, each thread's
// worktree from the row or from `t3_thread_read`. The `t3` command line lists no subagents, so without the sign-in there is no answer.
import { LIST_CUT_OFF, LIST_UNEVEN, LIVE_STATUSES, listLive, listUnsettled } from "../board/t3-mcp.js";
import { McpError, mcpClient, type McpClient } from "../t3mcp/client.js";
import { keyringStore, T3Off, type SecretStore } from "./secret.js";
import { readSettings, type T3Settings } from "./settings.js";

/** Each live thread with its checkout (null: none of its own), or why the list can't be trusted. */
export type Live = { readonly threads: readonly { readonly id: string; readonly folder: string | null }[] } | { readonly why: string };

export type LiveCheckouts = () => Promise<Live>;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const MAX_PAGES = 100;

/** Every live thread of every project over `client`, its worktree read when the list row lacks it; any failure is the answer's `why`. */
export async function liveThreads(client: McpClient): Promise<Live> {
  const rows: Json[] = [];
  let cursor: unknown;
  for (let n = 0; ; n++) {
    if (n === MAX_PAGES) {
      return { why: "T3's live thread list didn't end" };
    }
    const page = obj(await client.callTool("t3_thread_list", { allProjects: true, includeSubagents: true, statuses: [...LIVE_STATUSES], limit: 100, ...(cursor == null ? {} : { cursor }) }));
    const list = page?.["threads"];
    if (!Array.isArray(list)) {
      return { why: "T3's live thread list gave no threads" };
    }
    rows.push(...list.map(obj).filter((r): r is Json => r !== null));
    cursor = page?.["nextCursor"];
    if (cursor == null) {
      break;
    }
  }
  const threads: { id: string; folder: string | null }[] = [];
  for (const row of rows) {
    const id = str(row["threadId"]);
    if (id === null) {
      return { why: "T3 listed a live thread without an id" };
    }
    let folder = str(row["worktreePath"]);
    if (folder === null) {
      const detail = obj(obj(await client.callTool("t3_thread_read", { threadId: id, limit: 1, runLimit: 1, maxCharsPerItem: 1 }))?.["thread"]);
      if (detail === null) {
        return { why: `T3 couldn't read live thread ${id}` };
      }
      folder = str(detail["worktreePath"]);
    }
    threads.push({ id, folder });
  }
  return { threads };
}

/** The threads of every project that may work (the unsettled and the live ones, subagents included) as list rows, or why they can't be read this way. */
export type ListThreads = (signal?: AbortSignal) => Promise<readonly Json[] | { readonly why: string }>;

/** Why the list failed, in braid's own words: T3's text could name a path or an address, so of a refusal only its code is said. */
function listWhy(error: unknown): string {
  if (error instanceof T3Off) {
    return error.message;
  }
  if (!(error instanceof McpError)) {
    return "braid's T3 sign-in couldn't be read";
  }
  if (error.kind === "unauthorized") {
    return "T3 refused the sign-in: `braid t3 login`";
  }
  if (error.code === LIST_CUT_OFF) {
    return "T3's thread list was cut off: too many pages";
  }
  if (error.code === LIST_UNEVEN) {
    return "T3's thread list didn't add up: rows are missing";
  }
  if (error.kind === "unreachable") {
    // The client's own words: "no answer within <n> ms" or "T3 is unreachable (<code>)".
    return /no answer within \d+ ms/.exec(error.message)?.[0].replace(/^/, "T3 gave ") ?? /T3 is unreachable( \([A-Z0-9_]+\))?/.exec(error.message)?.[0] ?? "T3 is unreachable";
  }
  const code = String(error.code ?? "");
  return `T3 answered with an error${/^[\w-]{1,60}$/.test(code) ? ` (${code})` : ""}`;
}

/**
 * A client that asks a call that got no answer once more: one slow page, or a connection the server closed while braid was blocked in git,
 * must not lose the whole thread list (0097/B). For reads only.
 */
const askingTwice = (client: McpClient): McpClient => ({
  call: (method, params) => client.call(method, params),
  callTool: (name, args) =>
    client.callTool(name, args).catch((error: unknown) => {
      if (error instanceof McpError && error.kind === "unreachable") {
        return client.callTool(name, args);
      }
      throw error;
    }),
});

/** `listUnsettled` and `listLive` over the stored sign-in (0159/H, 0097/O); with `access: cli`, signed out, an empty list or any failure it says which (0097/J), and the caller asks thread by thread. */
export function signedInThreads(options: { readonly store?: SecretStore; readonly settings?: () => T3Settings; readonly timeoutMs?: number } = {}): ListThreads {
  return async (signal) => {
    try {
      if ((options.settings ?? readSettings)().access === "cli") {
        return { why: "T3 access is `cli`" };
      }
      const entry = await (options.store ?? keyringStore()).read();
      if (entry === null) {
        return { why: "braid isn't signed in to T3: `braid t3 login`" };
      }
      if (Date.parse(entry.expiresAt) <= Date.now()) {
        return { why: "braid's T3 sign-in has expired: `braid t3 login`" };
      }
      // 15 s a call, not 30: a call may be made twice, and a page then costs at most what one try did.
      // The caller's limit cancels it: after that no page and no second try is sent.
      const client = askingTwice(mcpClient(entry.mcpUrl, () => entry.token, { timeoutMs: options.timeoutMs ?? 15_000, ...(signal === undefined ? {} : { signal }) }));
      const unsettled = await listUnsettled(client);
      const rows = [...new Map([...unsettled, ...(await listLive(client))].map((r) => [r["threadId"], r])).values()];
      return rows.length === 0 ? { why: "T3's thread list is empty" } : rows;
    } catch (error) {
      return { why: listWhy(error) };
    }
  };
}

/** The live list over the stored sign-in; with `access: cli`, signed out or unreachable it says why there is no answer. */
export function signedInLive(options: { readonly store?: SecretStore; readonly settings?: () => T3Settings } = {}): LiveCheckouts {
  return async () => {
    try {
      if ((options.settings ?? readSettings)().access === "cli") {
        return { why: "T3 access is `cli`, which lists no subagent threads (`braid t3 set --access auto` and `braid t3 login`)" };
      }
      const entry = await (options.store ?? keyringStore()).read();
      if (entry === null || Date.parse(entry.expiresAt) <= Date.now()) {
        return { why: "braid isn't signed in to T3 (`braid t3 login`), and only the sign-in lists subagent threads" };
      }
      return await liveThreads(mcpClient(entry.mcpUrl, () => entry.token, { timeoutMs: 30_000 }));
    } catch (error) {
      return { why: `T3's live thread list couldn't be read (${error instanceof Error ? error.message.split("\n")[0] : String(error)})` };
    }
  };
}

/** The stored sign-in as a client for one read, cancelled by `signal`; null with `access: cli`, signed out or expired (0097/A). */
export type SignIn = (signal: AbortSignal) => Promise<McpClient | null>;

/** The budget of one MCP call of such a read: a slow T3 gives the CLI read its turn. */
const SIGNED_CALL_MS = 15_000;

export function storedSignIn(options: { readonly store?: SecretStore; readonly settings?: () => T3Settings } = {}): SignIn {
  return async (signal) => {
    try {
      if ((options.settings ?? readSettings)().access === "cli") {
        return null;
      }
      const entry = await (options.store ?? keyringStore()).read();
      if (entry === null || Date.parse(entry.expiresAt) <= Date.now()) {
        return null;
      }
      return mcpClient(entry.mcpUrl, () => entry.token, { timeoutMs: SIGNED_CALL_MS, signal });
    } catch {
      return null;
    }
  };
}
