// `braid board --host`: which Tailscale address the board may listen on, and who may use it there.
// Everything comes from tailscaled at run time (`tailscale status --json`, `tailscale whois --json`);
// tests pass a fake runner, so no real tailscaled is needed.
import { execFile } from "node:child_process";
import { BlockList, isIP } from "node:net";
import { UsageError } from "../commands/usage-error.js";

export interface TailscaleResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs `tailscale <args>`. A call that fails to start or times out resolves with a null status. */
export type TailscaleRunner = (args: readonly string[]) => Promise<TailscaleResult>;

/** How long one `tailscale` call may take before it counts as failed. */
export const TAILSCALE_TIMEOUT_MS = 3_000;

export const runTailscale: TailscaleRunner = (args) =>
  new Promise((done) => {
    execFile("tailscale", [...args], { encoding: "utf8", timeout: TAILSCALE_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      const code = error === null ? 0 : typeof (error as { code?: unknown }).code === "number" ? (error as { code: number }).code : null;
      done({ status: code, stdout: stdout ?? "", stderr: stderr || error?.message || "" });
    });
  });

/** This machine on its tailnet, from `tailscale status --json`. */
export interface Tailnet {
  /** This machine's Tailscale addresses, IPv4 first. */
  readonly ips: readonly string[];
  /** The MagicDNS name without the trailing dot (`pc.tail1234.ts.net`), or null when MagicDNS is off. */
  readonly name: string | null;
  /** The login of the Tailscale user who owns this machine; the only one the board serves. */
  readonly owner: string;
}

const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const parse = (text: string): Record<string, unknown> | null => {
  try {
    return obj(JSON.parse(text));
  } catch {
    return null;
  }
};
const firstLine = (r: TailscaleResult): string => r.stderr.trim().split(/\r?\n/)[0] || "tailscale failed";
const refuse = (why: string): never => {
  throw new UsageError(`--host: ${why}`);
};

/**
 * A refusal that may pass by itself: tailscaled not answering yet, Tailscale not Running, no address yet (right after a
 * boot or a logon). `reason` is the message without the `--host: ` prefix. Every other refusal won't change by waiting.
 */
export class TailscaleNotReady extends UsageError {
  override name = "TailscaleNotReady";
  constructor(readonly reason: string) {
    super(`--host: ${reason}`);
  }
}
const notReady = (why: string): never => {
  throw new TailscaleNotReady(why);
};

/**
 * Reads this machine's Tailscale addresses, MagicDNS name and owner. Refuses (UsageError) when Tailscale can't serve the
 * board: with `TailscaleNotReady` when that may pass by itself, with a plain UsageError when it won't (no `tailscale`
 * command, an unreadable answer, a tagged node, no owner).
 */
export async function readTailnet(run: TailscaleRunner = runTailscale): Promise<Tailnet> {
  const r = await run(["status", "--json"]);
  if (r.status === null && /ENOENT/.test(r.stderr)) {
    refuse(`Tailscale isn't installed (${firstLine(r)})`);
  }
  if (r.status !== 0) {
    notReady(`Tailscale isn't available (${firstLine(r)})`);
  }
  const status = parse(r.stdout);
  if (status === null) {
    refuse("tailscale status --json gave no readable answer");
  }
  // The state first: right after a boot tailscaled answers NoState, Starting or NeedsLogin with no Self (or a null one).
  const state = status?.["BackendState"];
  if (typeof state === "string" && state !== "Running") {
    notReady(`Tailscale is ${state}, not Running; connect it first`);
  }
  const self = obj(status?.["Self"]);
  const ips = Array.isArray(self?.["TailscaleIPs"]) ? (self["TailscaleIPs"] as unknown[]).filter((ip): ip is string => typeof ip === "string" && isIP(ip) !== 0) : [];
  if (ips.length === 0) {
    notReady("this machine has no Tailscale address; connect Tailscale first");
  }
  const tags = self?.["Tags"];
  if (Array.isArray(tags) && tags.length > 0) {
    refuse(`this machine is a tagged node (${tags.join(", ")}), so no Tailscale user owns it and nobody could be let in`);
  }
  const owner = obj(obj(status?.["User"])?.[String(self?.["UserID"])])?.["LoginName"];
  if (typeof owner !== "string" || owner === "") {
    refuse("tailscale status --json doesn't say which user owns this machine");
  }
  const dns = typeof self?.["DNSName"] === "string" ? (self["DNSName"] as string).replace(/\.$/, "").toLowerCase() : "";
  return { ips: [...ips].sort((a, b) => isIP(a) - isIP(b)), name: dns === "" ? null : dns, owner: owner as string };
}

/**
 * The address the Tailscale listener binds for `--host <host>`: `tailscale` is the IPv4 Tailscale address, a
 * Tailscale IP of this machine is itself, its MagicDNS name is the IPv4 address. Anything else, `0.0.0.0` and
 * `::` included, is refused with the reason, before anything listens.
 */
export function tailnetAddress(host: string, tailnet: Tailnet): string {
  const ipv4 = tailnet.ips.find((ip) => isIP(ip) === 4) ?? tailnet.ips[0] ?? "";
  const h = host.trim().toLowerCase().replace(/^\[(.*)\]$/, "$1").replace(/\.$/, "");
  if (h === "tailscale" || (tailnet.name !== null && h === tailnet.name)) {
    return ipv4;
  }
  const mine = tailnet.ips.find((ip) => ip.toLowerCase() === h);
  if (mine !== undefined) {
    return mine;
  }
  const allowed = `tailscale, ${[...tailnet.ips, ...(tailnet.name === null ? [] : [tailnet.name])].join(", ")}`;
  if (h === "0.0.0.0" || h === "::" || h === "") {
    return refuse(`${host || "an empty address"} would serve every network; the board serves only this machine's Tailscale address (${allowed})`);
  }
  return refuse(`${host} is not this machine's Tailscale address; use one of ${allowed}`);
}

/** An address range: its first address and its prefix length (`address/prefix`). */
export interface AddressRange {
  readonly address: string;
  readonly prefix: number;
}

/**
 * The range every Tailscale node's IPv4 address comes from: 100.64.0.0/10, the shared address space of RFC 6598
 * (carrier-grade NAT), which isn't routed on the public internet. Tailscale assigns from it in every tailnet, so it is
 * safe to hard-code: an IPv4 address outside it is never this machine's Tailscale address.
 * See https://tailscale.com/kb/1015/100.x-addresses.
 */
export const TAILSCALE_IPV4_RANGE: AddressRange = { address: "100.64.0.0", prefix: 10 };

/**
 * The range every Tailscale node's IPv6 address comes from: fd7a:115c:a1e0::/48, a unique local address prefix that
 * Tailscale uses, fixed, for every tailnet, so it is safe to hard-code too.
 * See https://tailscale.com/kb/1033/ip-and-dns-addresses.
 */
export const TAILSCALE_IPV6_RANGE: AddressRange = { address: "fd7a:115c:a1e0::", prefix: 48 };

const cidr = (r: AddressRange): string => `${r.address}/${r.prefix}`;

/** Both ranges, for checking an address. */
const TAILSCALE_RANGES = (() => {
  const b = new BlockList();
  b.addSubnet(TAILSCALE_IPV4_RANGE.address, TAILSCALE_IPV4_RANGE.prefix, "ipv4");
  b.addSubnet(TAILSCALE_IPV6_RANGE.address, TAILSCALE_IPV6_RANGE.prefix, "ipv6");
  return b;
})();

/**
 * What can be refused about `--host <host>` without asking Tailscale: an empty address, `0.0.0.0` or `::`, and an IP
 * outside Tailscale's ranges can never be this machine's Tailscale address. `tailscale`, a Tailscale IP and a name pass
 * here; `tailnetAddress` checks them once Tailscale answers.
 */
export function tailnetHostPlausible(host: string): void {
  const h = host.trim().toLowerCase().replace(/^\[(.*)\]$/, "$1").replace(/\.$/, "");
  if (h === "0.0.0.0" || h === "::" || h === "") {
    refuse(`${host || "an empty address"} would serve every network; the board serves only this machine's Tailscale address`);
  }
  const kind = isIP(h);
  if (kind !== 0 && !TAILSCALE_RANGES.check(h, kind === 4 ? "ipv4" : "ipv6")) {
    refuse(`${host} is not a Tailscale address (${cidr(TAILSCALE_IPV4_RANGE)} or ${cidr(TAILSCALE_IPV6_RANGE)}); use tailscale, this machine's Tailscale IP or its MagicDNS name`);
  }
}

/** The `Host` values the Tailscale listener answers to: its address and MagicDNS name, with the port. */
export function tailnetHosts(address: string, name: string | null, port: number): string[] {
  return [isIP(address) === 6 ? `[${address}]:${port}` : `${address}:${port}`, ...(name === null ? [] : [`${name}:${port}`])];
}

/** Decides whether a connection from `address:port` may use the board; it never rejects. */
export type Gate = (address: string, port: number) => Promise<boolean>;

/**
 * How long tailscaled's "this is the owner" is kept per remote address without asking again. A tailnet address
 * changes owner only when a node is removed and its address handed to another user's node, which takes minutes,
 * not seconds; asking at most every 5 minutes keeps `tailscale whois` off a busy machine's hot path.
 */
export const OWNER_FRESH_MS = 5 * 60_000;
/**
 * How long after tailscaled last said "this is the owner" that answer may still let the address in while a new ask
 * runs in the background, so a slow or failing tailscaled doesn't refuse the owner. It bounds how long a tailscaled
 * that stopped answering keeps an earlier-confirmed address in; past it a failed ask refuses.
 */
export const OWNER_STALE_MS = 30 * 60_000;
/** How long "not the owner" (another user, a tagged node, an unknown peer) is kept; it is never extended by a failure. */
export const REFUSAL_KEPT_MS = 5_000;

export interface GateOptions {
  /** How long the owner's answer is kept without asking again (OWNER_FRESH_MS). */
  readonly freshMs?: number;
  /** How long after the owner's last answer it may serve while asking in the background (OWNER_STALE_MS). */
  readonly staleMs?: number;
  /** How long "not the owner" is kept (REFUSAL_KEPT_MS). */
  readonly refusalMs?: number;
  /** How long a whois may take; a slower one refuses. */
  readonly timeoutMs?: number;
  readonly now?: () => number;
}

/** True when tailscaled says the peer is a node of `owner` and carries no tags. */
export function ownerOf(whois: string, owner: string): boolean {
  const reply = parse(whois);
  const login = obj(reply?.["UserProfile"])?.["LoginName"];
  const node = obj(reply?.["Node"]);
  const tags = node?.["Tags"];
  return node !== null && typeof login === "string" && login === owner && (tags === undefined || tags === null || (Array.isArray(tags) && tags.length === 0));
}

/**
 * The Tailscale listener's identity check: `tailscale whois --json <ip>:<port>` of each connection, allowed only for
 * the owner's login on an untagged node. Every failure (tailscaled down, an unknown peer, unreadable output,
 * a timeout) refuses, unless tailscaled said "the owner" for that address within OWNER_STALE_MS.
 *
 * Per remote address: the owner's answer is kept OWNER_FRESH_MS without asking. Past that, until OWNER_STALE_MS after
 * it was given, the request is let in at once and one ask runs in the background: "the owner" renews it, "not the
 * owner" refuses from then on, a failure changes nothing. With no such answer the request waits for the ask, and a
 * failure refuses only that request (the next one asks again). "Not the owner" is kept REFUSAL_KEPT_MS and drops the
 * owner's answer, so only a new "the owner" lets that address in again. Concurrent asks share one call.
 */
export function whoisGate(owner: string, run: TailscaleRunner = runTailscale, options: GateOptions = {}): Gate {
  const fresh = options.freshMs ?? OWNER_FRESH_MS;
  const stale = options.staleMs ?? OWNER_STALE_MS;
  const refusal = options.refusalMs ?? REFUSAL_KEPT_MS;
  const timeout = options.timeoutMs ?? TAILSCALE_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  /** Per address: when tailscaled last said "the owner" and "not the owner", and the ask in flight. */
  const kept = new Map<string, { yes?: number | undefined; no?: number | undefined; asking?: Promise<boolean | null> | undefined }>();
  /** True or false when tailscaled answered; null when it didn't (a timeout, a failure to run, a non-zero exit). */
  const ask = async (ip: string, port: number): Promise<boolean | null> => {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<null>((done) => {
      timer = setTimeout(() => done(null), timeout);
      timer.unref();
    });
    try {
      const r = await Promise.race([run(["whois", "--json", isIP(ip) === 6 ? `[${ip}]:${port}` : `${ip}:${port}`]), late]);
      return r !== null && r.status === 0 ? ownerOf(r.stdout, owner) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
  return (address, port) => {
    const ip = address.replace(/^::ffff:(?=\d+\.)/, "");
    if (isIP(ip) === 0) {
      return Promise.resolve(false);
    }
    let entry = kept.get(ip);
    if (entry === undefined) {
      entry = {};
      kept.set(ip, entry);
    }
    const e = entry;
    const t = now();
    if (e.no !== undefined && t - e.no < refusal) {
      return Promise.resolve(false);
    }
    const age = e.yes === undefined ? Infinity : t - e.yes;
    if (age < fresh) {
      return Promise.resolve(true);
    }
    // One ask per address at a time; only a definite answer changes what is kept.
    e.asking ??= ask(ip, port).then((r) => {
      if (r === true) {
        e.yes = now();
        e.no = undefined;
      } else if (r === false) {
        e.yes = undefined;
        e.no = now();
      }
      e.asking = undefined;
      return r;
    });
    if (age < stale) {
      return Promise.resolve(true);
    }
    return e.asking.then((r) => r === true);
  };
}
