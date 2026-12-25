// The models `braid init` writes (0100/B): T3's own providers from one read-only `orchestrator_capabilities` call over
// braid's sign-in, and the BRAID.md line each gives. braid keeps no list of recommended models: names age, T3's doesn't.
// It opens no browser and writes nothing; without an answer it says why.
import { parseModelLine } from "../braids/limits.js";
import { McpError, mcpClient } from "../t3mcp/client.js";
import { keyringStore, NoSecretStore, type SecretStore } from "./secret.js";
import { readSettings, type T3Settings } from "./settings.js";

/** A provider that can run a task, with the model init would write for it. */
export interface Provider {
  readonly id: string;
  /** T3's kind of agent behind it (`codex`, `claudeAgent`); two accounts of one agent share it. */
  readonly kind: string;
  readonly name: string | null;
  /** The whole BRAID.md value: `<provider> / <model>[ / key=value, ...]`. */
  readonly line: string;
}

export type Providers = { readonly providers: readonly Provider[] } | { readonly why: string };

export interface ProvidersOptions {
  readonly store?: SecretStore;
  readonly settings?: () => T3Settings;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
  readonly storeTimeoutMs?: number;
}

/** How long the secret store may take to give the sign-in. */
const STORE_TIMEOUT_MS = 10_000;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The line for a model when `braid launch`'s parser reads it back as this provider, model and these options; else null. */
function written(instanceId: string, model: string, options: readonly (readonly [string, string | boolean])[]): string | null {
  const reads = (line: string, opts: readonly (readonly [string, string | boolean])[]): boolean => {
    const got = parseModelLine("role", line);
    return got !== null && got.instanceId === instanceId && got.model === model && Object.keys(got.options).length === opts.length && opts.every(([k, v]) => got.options[k] === v);
  };
  const base = `${instanceId} / ${model}`;
  if (/[\r\n<>"']|\s#/.test(base) || !reads(base, [])) {
    return null;
  }
  // An option the line can't hold is left out: T3 then applies its default anyway.
  const kept = options.filter(([k, v]) => !/[\r\n<>"']|\s#/.test(`${k}=${String(v)}`) && reads(`${base} / ${k}=${String(v)}`, [[k, v]]));
  const line = kept.length === 0 ? base : `${base} / ${kept.map(([k, v]) => `${k}=${String(v)}`).join(", ")}`;
  return reads(line, kept) ? line : base;
}

/** The providers in T3's answer that can run a task and have a model, in T3's order; null when the answer has another form. */
export function usableProviders(answer: unknown): Provider[] | null {
  const list = obj(answer)?.["providers"];
  if (!Array.isArray(list)) {
    return null;
  }
  const found: Provider[] = [];
  for (const item of list) {
    const p = obj(item);
    const id = p?.["providerInstanceId"];
    if (p === null || typeof id !== "string" || typeof p["canRunChildTask"] !== "boolean" || !Array.isArray(p["models"])) {
      return null;
    }
    if (!p["canRunChildTask"]) {
      continue;
    }
    // The user's favourite in T3, else the first listed.
    const models = arr(p["models"]).map(obj).filter((m): m is Json => m !== null && typeof m["id"] === "string");
    for (const model of [...models.filter((m) => m["favorite"] === true), ...models]) {
      const options = arr(model["options"]).map(obj).flatMap((o) => {
        const key = o?.["id"];
        const value = o?.["default"];
        return typeof key === "string" && (typeof value === "string" || typeof value === "boolean") ? [[key, value] as const] : [];
      });
      const line = written(id, model["id"] as string, options);
      if (line !== null) {
        found.push({ id, kind: typeof p["driverKind"] === "string" ? p["driverKind"] : id, name: typeof p["displayName"] === "string" ? p["displayName"] : null, line });
        break;
      }
    }
  }
  return found;
}

/** The provider for the second role (the reviewer): none of `taken`, of another kind of agent if T3 has one; null when all are taken. */
export function secondProvider(providers: readonly Provider[], taken: readonly string[]): Provider | null {
  const kinds = new Set(providers.filter((p) => taken.includes(p.id)).map((p) => p.kind));
  const others = providers.filter((p) => !taken.includes(p.id));
  return others.find((p) => !kinds.has(p.kind)) ?? others[0] ?? null;
}

/** Asks T3 for the providers, over the stored sign-in only. */
export async function readProviders(options: ProvidersOptions = {}): Promise<Providers> {
  if ((options.settings ?? readSettings)().access === "cli") {
    return { why: "T3 access is `cli` (`braid t3 set --access auto` lets braid use the sign-in)" };
  }
  let entry;
  let timer: NodeJS.Timeout | undefined;
  try {
    // A locked keyring can wait for a password nobody sees: after the limit it counts as no secret store.
    const limit = options.storeTimeoutMs ?? STORE_TIMEOUT_MS;
    const late = new Promise<never>((_, fail) => {
      timer = setTimeout(() => fail(new NoSecretStore(`no answer from the secret store within ${limit / 1000} s`)), limit);
    });
    entry = await Promise.race([(options.store ?? keyringStore()).read(), late]);
  } catch (error) {
    return { why: error instanceof NoSecretStore ? error.message : "the secret store couldn't be read" };
  } finally {
    clearTimeout(timer);
  }
  if (entry === null || Date.parse(entry.expiresAt) <= Date.now()) {
    return { why: "braid isn't signed in to T3" };
  }
  const { token, mcpUrl } = entry;
  // No `refresh` and no `search`: T3 would probe its providers again, or list other models.
  const client = mcpClient(mcpUrl, () => token, { timeoutMs: options.timeoutMs ?? 30_000, ...(options.fetch === undefined ? {} : { fetch: options.fetch }) });
  let answer: unknown;
  try {
    answer = await client.callTool("orchestrator_capabilities", {});
  } catch (error) {
    const kind = error instanceof McpError ? error.kind : "error";
    return { why: kind === "unauthorized" ? "T3 refused the sign-in" : kind === "unreachable" ? "T3 isn't running or can't be reached" : "T3 refused to list its providers" };
  }
  const providers = usableProviders(answer);
  return providers === null ? { why: "T3's list of providers has a form this braid doesn't know" } : { providers };
}
