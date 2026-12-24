// A `--thread` id braid is about to record is checked first, so an agent that cut it short (`mcp:` left off) hears so
// instead of leaving a thread nobody can wake. It must be fast: the host's own id answers for itself, and the one lookup
// is `t3_thread_read` over the stored T3 sign-in (milliseconds). Never `t3` the command line, which takes a second or
// two. Only T3's own "no such thread" or the host's own id refuses; without an answer the id is taken as given.
import { threadShort } from "../braids/logs.js";
import { keyringStore, NoSecretStore, type SecretStore } from "../t3/secret.js";
import { THREAD_FLAGS as FLAGS } from "./thread-flags.js";
import { readSettings, type T3Settings } from "../t3/settings.js";
import { McpError, mcpClient } from "../t3mcp/client.js";

/** How long the sign-in read and the lookups may take together before the id is taken as given. */
const CHECK_TIMEOUT_MS = 700;

export class ThreadRefusal extends Error {
  override readonly name = "ThreadRefusal";
}

/** What T3 says of an id: it has it, or it hasn't (with the id it suggests instead); `why`: it couldn't be asked. */
export type Found = { readonly known: true } | { readonly known: false; readonly suggested: string | null } | { readonly why: string };

/** Asks T3 for one thread. */
export type Lookup = (id: string) => Promise<Found>;

/** Why a lookup got no answer, as the warning says it, with what would let the id be checked. */
const WHY = {
  cli: "T3 access is `cli`; `braid t3 set --access auto` and a sign-in let it be checked",
  signedOut: "braid isn't signed in to T3; `braid t3 login` lets it be checked",
  refused: "T3 refused the sign-in; `braid t3 login` signs in again",
  failed: "T3 couldn't be asked: not running or unreachable",
} as const;

export interface LookupOptions {
  readonly store?: SecretStore;
  readonly settings?: () => T3Settings;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

/** The lookup over the stored sign-in; with `access: cli`, signed out or past its time budget it says why it has no answer. */
export function signedInLookup(options: LookupOptions = {}): Lookup {
  const budget = options.timeoutMs ?? CHECK_TIMEOUT_MS;
  let deadline: Promise<Found> | undefined;
  const ask = async (id: string): Promise<Found> => {
    if ((options.settings ?? readSettings)().access === "cli") {
      return { why: WHY.cli };
    }
    const entry = await (options.store ?? keyringStore()).read();
    if (entry === null || Date.parse(entry.expiresAt) <= Date.now()) {
      return { why: WHY.signedOut };
    }
    const client = mcpClient(entry.mcpUrl, () => entry.token, { timeoutMs: budget, ...(options.fetch === undefined ? {} : { fetch: options.fetch }) });
    try {
      await client.callTool("t3_thread_read", { threadId: id, limit: 1, runLimit: 1, maxCharsPerItem: 1 });
      return { known: true };
    } catch (error) {
      if (error instanceof McpError && error.code === "thread_not_found") {
        return { known: false, suggested: /Did you mean `([^`]+)`/.exec(error.message)?.[1] ?? /Pass `([^`]+)` instead/.exec(error.message)?.[1] ?? null };
      }
      return { why: error instanceof McpError && error.kind === "unauthorized" ? WHY.refused : WHY.failed };
    }
  };
  return (id) => {
    deadline ??= new Promise((done) => setTimeout(done, budget, { why: `no answer from T3 or the secret store within ${budget / 1000} s` }).unref());
    // The store's own words (`NoSecretStore`) say why it couldn't be read.
    return Promise.race([ask(id).catch((error: unknown) => ({ why: error instanceof NoSecretStore ? error.message : WHY.failed })), deadline]);
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The value `parseArgs` would take for the option: the last one given. */
function valueOf(args: readonly string[], flag: string): string | undefined {
  const end = args.indexOf("--");
  let found: string | undefined;
  for (const [i, a] of (end < 0 ? args : args.slice(0, end)).entries()) {
    if (a === flag) {
      found = args[i + 1];
    } else if (a.startsWith(`${flag}=`)) {
      found = a.slice(flag.length + 1);
    }
  }
  return found;
}

/** The longer forms of an id cut short of its prefix. */
const forms = (id: string): string[] => [`mcp:${id}`, `mcp:launch:${id}`];

/** Whether one of two different ids is the other with a prefix up to a `:` cut off or added. */
const sameCut = (a: string, b: string): boolean => a.endsWith(`:${b}`) || b.endsWith(`:${a}`);

/** The ids T3 does have that the unknown `id` stands for: T3's own suggestion, else the longer forms it has. */
async function meant(lookup: Lookup, id: string, suggested: string | null): Promise<string | undefined> {
  if (suggested !== null) {
    return suggested;
  }
  for (const form of forms(id)) {
    const found = await lookup(form);
    if ("known" in found && found.known) {
      return form;
    }
  }
  return undefined;
}

/**
 * Checks every thread `braid <command> <args>` would record from `--thread` and `--child` and throws `ThreadRefusal` for a
 * wrong one, naming the right id. Returns a warning when a bare uuid couldn't be checked. The host's own
 * `T3CODE_THREAD_ID`, which T3 sets to the full id, needs no check. `log` only names its file by the id, so it is warned
 * about a wrong one, never refused, and not at all when the id couldn't be checked.
 */
export async function checkThread(command: string, args: readonly string[], env: NodeJS.ProcessEnv, lookup: Lookup = signedInLookup()): Promise<string | null> {
  const flags = Object.hasOwn(FLAGS, command) ? (FLAGS[command] ?? []) : [];
  const warnings: string[] = [];
  for (const flag of flags) {
    const warning = await checkFlag(command, flag, valueOf(args, flag), env, lookup);
    if (warning !== null) {
      warnings.push(warning);
    }
  }
  return warnings.length > 0 ? warnings.join("\n") : null;
}

/** `checkThread` for one option and the id it was given. */
async function checkFlag(command: string, flag: string, id: string | undefined, env: NodeJS.ProcessEnv, lookup: Lookup): Promise<string | null> {
  const host = env["T3CODE_THREAD_ID"];
  // An id too short for braid is the command's own refusal.
  if (id === undefined || id === host || threadShort(id) === null) {
    return null;
  }
  const log = command === "log";
  const refuse = (words: string): string => {
    if (log) {
      return `warning: ${words}; a log takes the id as given`;
    }
    throw new ThreadRefusal(`${words}; nothing changed`);
  };
  const didYouMean = (full: string) => refuse(`${flag} ${id}: T3 has no such thread; did you mean ${full}? Pass the full id`);
  if (host !== undefined && sameCut(id, host)) {
    return didYouMean(host);
  }
  const found = await lookup(id);
  if ("why" in found) {
    // A user's own thread has a bare uuid too, so this can't refuse.
    return !log && UUID.test(id) ? `warning: ${flag} ${id} couldn't be checked (${found.why}). A thread an agent launched has the id mcp:${id}: if this is one, nothing wakes it; use the full id.` : null;
  }
  if (found.known) {
    return null;
  }
  const full = await meant(lookup, id, found.suggested);
  return full === undefined ? refuse(`${flag}: T3 has no thread ${id}`) : didYouMean(full);
}
