// A fresh usage reading (0135/C, approved by the user 2026-12-25): T3 reads a provider's limits by itself only while someone uses it,
// so braid asks the T3 on this machine to read them again. One request, `server.refreshProviders` with `limitsOnly`, over T3's
// websocket, with a read-only sign-in of 5 minutes from T3's own CLI. The sign-in goes to a loopback address only, and lives in this
// module's memory only: nothing T3 or its CLI says is returned, logged or put in an error, only one of the fixed words of
// `ASK_FAILURES`. An asking ends after 45 seconds; what comes later is ignored.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { t3RunnerWith, type T3Runner } from "../board/t3.js";
import { t3Home as defaultT3Home } from "../braids/limits.js";
import { braidHome } from "../notify/config.js";
import { logPace } from "./log.js";
import { providerState, updatePace, type Asked, type AskFailure } from "./state.js";

/** The longest an asking takes, the sign-in included. */
export const ASK_LIMIT_MS = 45_000;
/** The least time between two askings of the board for one provider, also after a failure. */
export const ASK_EVERY_MS = 15 * 60_000;
/** The least time between "Read again" and the asking before it. */
export const ASK_AGAIN_MS = 60_000;

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);
const SIGN_IN = ["auth", "session", "issue", "--scope", "orchestration:read", "--ttl", "5m", "--label", "braid-pace", "--token-only"];

/** The part of the global `WebSocket` used here. */
export interface Socket {
  onopen: (() => void) | null;
  onerror: (() => void) | null;
  onclose: (() => void) | null;
  onmessage: ((e: { readonly data: unknown }) => void) | null;
  send(text: string): void;
  close(): void;
}

export interface AskOptions {
  readonly t3Home?: string;
  readonly caches?: string;
  /** Runs T3's CLI. */
  readonly t3?: T3Runner;
  readonly connect?: (url: URL, headers: Readonly<Record<string, string>>) => Socket;
  readonly limitMs?: number;
  /** How often the cache is looked at once T3 said yes. */
  readonly pollMs?: number;
}

/** T3's address when it is on this machine; else why it can't be asked. */
function t3Origin(home: string): URL | "no-t3" | "not-this-machine" {
  let origin: URL;
  try {
    origin = new URL((JSON.parse(readFileSync(join(home, "userdata", "server-runtime.json"), "utf8")) as { origin: string }).origin);
  } catch {
    return "no-t3";
  }
  return (origin.protocol === "http:" || origin.protocol === "https:") && LOOPBACK.has(origin.hostname) ? origin : "not-this-machine";
}

/** The time of the cached reading (ms); 0 without one. */
function readAt(caches: string, provider: string): number {
  try {
    const { usageLimits } = JSON.parse(readFileSync(join(caches, `${provider}.json`), "utf8").replace(/^\uFEFF/, "")) as { usageLimits?: { checkedAt?: string } };
    return Date.parse(usageLimits?.checkedAt ?? "") || 0;
  } catch {
    return 0;
  }
}

// Node's own WebSocket takes request headers, which the browser's type doesn't know.
const connectNode = (url: URL, headers: Readonly<Record<string, string>>): Socket => new WebSocket(url, { headers } as unknown as string[]) as unknown as Socket;

/** Whether T3's message answers the request: true, a failure, or null for another message. */
function answerOf(data: unknown): true | AskFailure | null {
  let got: unknown;
  try {
    got = JSON.parse(typeof data === "string" ? data : new TextDecoder().decode(data as ArrayBuffer));
  } catch {
    return null;
  }
  for (const m of (Array.isArray(got) ? got : [got]) as ({ _tag?: unknown; requestId?: unknown; exit?: { _tag?: unknown } } | null)[]) {
    if (m?._tag === "Defect") {
      return "refused";
    }
    if (m?._tag === "Exit" && String(m.requestId) === "1") {
      return m.exit?._tag === "Success" ? true : "refused";
    }
  }
  return null;
}

/** Asks T3 for a new reading of one provider; null once it is in T3's cache, else why not. Never throws. */
export function askT3(provider: string, opts: AskOptions = {}): Promise<AskFailure | null> {
  const home = opts.t3Home ?? defaultT3Home();
  const caches = opts.caches ?? join(home, "caches");
  const origin = t3Origin(home);
  if (typeof origin === "string") {
    return Promise.resolve(origin);
  }
  const limitMs = opts.limitMs ?? ASK_LIMIT_MS;
  const before = readAt(caches, provider);
  return new Promise((answer) => {
    let over = false;
    let agreed = false;
    let socket: Socket | null = null;
    let poll: NodeJS.Timeout | undefined;
    const stop = new AbortController();
    const end = (why: AskFailure | null): void => {
      if (over) {
        return;
      }
      over = true;
      clearTimeout(timer);
      clearInterval(poll);
      stop.abort();
      try {
        socket?.close();
      } catch {
        // It never opened.
      }
      answer(why);
    };
    const timer = setTimeout(() => end(agreed ? "no-new-reading" : "no-answer"), limitMs);
    const heard = (data: unknown): void => {
      const said = over || agreed ? null : answerOf(data);
      if (said === null) {
        return;
      }
      if (said !== true) {
        end(said);
        return;
      }
      agreed = true;
      // T3 writes its cache a moment after it answers.
      const look = (): void => {
        if (readAt(caches, provider) > before) {
          end(null);
        }
      };
      look();
      if (!over) {
        poll = setInterval(look, opts.pollMs ?? 500);
      }
    };
    const run = opts.t3 ?? t3RunnerWith(limitMs);
    void run(home, SIGN_IN, undefined, { signal: stop.signal }).then(
      (r) => {
        const token = r.status === 0 ? r.stdout.trim() : "";
        if (over) {
          return;
        }
        if (!/^\S+$/.test(token)) {
          end("no-sign-in");
          return;
        }
        const url = new URL("/ws?orchestrationProtocol=2", origin);
        url.protocol = origin.protocol === "https:" ? "wss:" : "ws:";
        try {
          socket = (opts.connect ?? connectNode)(url, { authorization: `Bearer ${token}` });
        } catch {
          end("refused");
          return;
        }
        const s = socket;
        s.onopen = () => {
          if (!over) {
            s.send(JSON.stringify({ _tag: "Request", id: "1", tag: "server.refreshProviders", payload: { instanceId: provider, limitsOnly: true }, headers: [] }));
          }
        };
        s.onerror = () => {
          if (!agreed) {
            end("refused");
          }
        };
        s.onclose = s.onerror;
        s.onmessage = (e) => heard(e.data);
      },
      () => end("no-sign-in"),
    );
  });
}

/** What an asking came to: a new reading, a failure, or not asked (another one runs or was just made; the pace or the asking is off). */
export type AskOutcome = { readonly state: "read" } | { readonly state: "failed"; readonly why: AskFailure } | { readonly state: "too-soon" } | { readonly state: "off" };

export type Refresher = (provider: string, by: Asked["by"]) => Promise<AskOutcome>;

/** Whether an asking may start now; one in the future (the clock was set back) doesn't count. */
export function mayAsk(last: Asked | null, by: Asked["by"], now: number): boolean {
  const since = last === null ? Number.POSITIVE_INFINITY : now - Date.parse(last.at);
  return since < 0 || since >= (by === "user" ? ASK_AGAIN_MS : ASK_EVERY_MS);
}

/** The asking with its record in `pace.json`, which also keeps two boards from asking at once, and its row in the decision log. */
export function refresher(opts: { readonly home?: string; readonly now?: () => Date; readonly ask?: (provider: string) => Promise<AskFailure | null> } = {}): Refresher {
  const home = opts.home ?? braidHome();
  const now = opts.now ?? (() => new Date());
  const ask = opts.ask ?? ((provider: string) => askT3(provider));
  const record = (provider: string, change: (was: Asked | null) => Asked | null): void =>
    updatePace((pace) => {
      const was = providerState(pace, provider);
      const asked = change(was.asked);
      return { pace: asked === null ? null : { ...pace, providers: { ...pace.providers, [provider]: { ...was, asked } } }, result: undefined };
    }, home);
  return async (provider, by) => {
    const started = now();
    const at = started.toISOString();
    const claim = updatePace((pace): { pace: typeof pace | null; result: AskOutcome | null } => {
      if (pace.mode === "off" || !pace.settings.refresh) {
        return { pace: null, result: { state: "off" } };
      }
      const was = providerState(pace, provider);
      if (!mayAsk(was.asked, by, started.getTime())) {
        return { pace: null, result: { state: "too-soon" } };
      }
      return { pace: { ...pace, providers: { ...pace.providers, [provider]: { ...was, asked: { at, by, done: null, why: null } } } }, result: null };
    }, home);
    if (claim !== null) {
      return claim;
    }
    const why = await ask(provider);
    const done = now();
    logPace([{ at: started.getTime(), provider, event: "asked", why: why ?? "read", waitMs: Math.max(0, done.getTime() - started.getTime()) }], home);
    // Another asking may have begun meanwhile: only this one's record is ended.
    record(provider, (was) => (was?.at === at ? { ...was, done: done.toISOString(), why } : null));
    return why === null ? { state: "read" } : { state: "failed", why };
  };
}
