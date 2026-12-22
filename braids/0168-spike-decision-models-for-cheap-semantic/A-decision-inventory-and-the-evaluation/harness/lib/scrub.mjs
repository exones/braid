// Removes secrets, credentials, local paths and user or host names from text before it could be sent anywhere.
import os from "node:os";

const RULES = [
  ["private-key", /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, "<private-key>"],
  ["bearer", /\b(Bearer|Basic)\s+[A-Za-z0-9._~+\/=-]{8,}/gi, "$1 <token>"],
  ["jwt", /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g, "<jwt>"],
  ["key-prefix", /\b(?:sk-ant-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|npm_[A-Za-z0-9]{30,}|glpat-[A-Za-z0-9_-]{16,})/g, "<api-key>"],
  ["url-credentials", /\b([a-z][a-z0-9+.-]*:\/\/)[^\s\/:@]+:[^\s\/@]+@/gi, "$1<credentials>@"],
  ["assignment", /\b((?:api[_-]?key|apikey|access[_-]?key|secret(?:[_-]?key)?|client[_-]?secret|token|passw(?:or)?d|authorization)\s*[:=]\s*)(["']?)[^\s"',;]{4,}\2/gi, "$1<secret>"],
  ["email", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "<email>"],
  ["ntfy-topic", /\b(ntfy\.sh\/)[A-Za-z0-9_-]+/gi, "$1<topic>"],
  ["win-path", /\b[A-Za-z]:[\\/](?:[^\s"'`<>|*?)\]]+)/g, "<path>"],
  ["unix-home", /(?:\/(?:home|Users)\/[^\s"'`<>|*?)\]]+)/g, "<path>"],
  ["host", /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:ts\.net|local|lan|internal)\b/gi, "<host>"],
  ["ip", /\b(?!127\.0\.0\.1\b|0\.0\.0\.0\b)(?:\d{1,3}\.){3}\d{1,3}\b/g, "<ip>"],
  // a 40-hex run after a sha word is a commit id (public); any other long opaque run is treated as a secret
  ["long-token", /(?<!(?:\b(?:at|head|commit|sha|merge|rev)[ :=]|\/commit\/|\.\.\.?))\b(?=[A-Za-z0-9_-]{32,}\b)(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{32,}\b/g, "<token>"],
];

/** names to remove everywhere: the OS user, this host and anything the caller adds */
export function localNames(extra = []) {
  const names = new Set(extra.filter(Boolean));
  try { names.add(os.userInfo().username); } catch { /* none */ }
  names.add(os.hostname());
  return [...names].filter((n) => n.length >= 3);
}

export function scrub(text, { names = localNames() } = {}) {
  const counts = {};
  let out = String(text);
  for (const [kind, re, to] of RULES) {
    out = out.replace(re, (...m) => {
      counts[kind] = (counts[kind] ?? 0) + 1;
      return to.replace(/\$(\d)/g, (_, i) => m[Number(i)] ?? "");
    });
  }
  for (const n of names) {
    const re = new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    out = out.replace(re, () => { counts.name = (counts.name ?? 0) + 1; return "<name>"; });
  }
  return { text: out, redactions: counts };
}

/** Throws when any of the planted strings is still in the text: the check a send relies on. */
export function assertClean(text, planted) {
  const left = planted.filter((p) => text.includes(p));
  if (left.length) throw new Error(`scrubber left ${left.length} planted secret(s): ${left.map((p) => p.slice(0, 6) + "…").join(", ")}`);
}
