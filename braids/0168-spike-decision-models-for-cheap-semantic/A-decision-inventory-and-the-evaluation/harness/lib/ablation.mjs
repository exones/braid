// 0168/B additions: one frozen set of scrubbed contexts for every pass, a pass runner with a fee-cap ledger, and the A/A comparison.
import crypto from "node:crypto";
import fs from "node:fs";

const top = (p) => Object.entries(p).sort((a, b) => b[1] - a[1])[0];
const round = (x, n = 4) => (x === null || Number.isNaN(x) ? null : Number(x.toFixed(n)));
export const sha256 = (t) => crypto.createHash("sha256").update(t).digest("hex");

/** a seeded shuffle (mulberry32), so a pass's call order is random but recorded and repeatable */
export function shuffle(items, seed) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The fee ledger: cumulative spend per provider across passes, in a file, checked before every call. */
export class FeeLedger {
  constructor(file, capUSD) { this.file = file; this.cap = capUSD; this.spent = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}; }
  of(provider) { return this.spent[provider]?.usd ?? 0; }
  /** throws when one more call of about `estimate` would pass the cap */
  check(provider, estimate) { if (this.of(provider) + estimate > this.cap) throw new CapError(`${provider}: fee cap ${this.cap} USD would be passed (spent ${this.of(provider).toFixed(4)}, next call about ${estimate.toFixed(6)})`); }
  add(provider, usd, tokens) {
    const s = this.spent[provider] ?? (this.spent[provider] = { usd: 0, calls: 0, tokensIn: 0 });
    s.usd += usd; s.calls++; s.tokensIn += tokens;
    fs.writeFileSync(this.file, JSON.stringify(this.spent, null, 1) + "\n");
  }
}
export class CapError extends Error {}

/** the external providers the user's answers allow (warm-kitten-ohq1 narrowed by muddy-robot-o1i4, 2026-12-16: Gemini only) */
export const ALLOWED_EXTERNAL = ["gemini-decisions"];
export function assertAllowed(provider) {
  if (provider.external && !ALLOWED_EXTERNAL.includes(provider.name)) throw new Error(`${provider.name} is not an allowed external provider (allowed: ${ALLOWED_EXTERNAL.join(", ")})`);
}

/** runs one pass over frozen contexts; returns { records, sent, stopped } */
export async function runPass({ provider, contexts, specOf, pass, seed, ledger, pricePerMTok, concurrency = 4, retries = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {} }) {
  assertAllowed(provider);
  const order = shuffle(contexts, seed);
  const records = [], sent = [];
  let next = 0, stopped = null;
  const one = async (ctx, idx) => {
    const estimate = (ctx.tokens * pricePerMTok) / 1e6;
    if (provider.external) ledger.check(provider.name, estimate);
    let t, err, attempts = 0;
    for (let a = 0; a <= retries; a++) {
      attempts++;
      try { t = await provider.decide(specOf(ctx.class), ctx, { id: ctx.caseId }); err = null; break; } catch (e) {
        err = e;
        if (!e.retryable || a === retries) break;
        await sleep(1000 * 2 ** a);
      }
    }
    // a failed call still sent its context: it goes into the manifest with its error (no fee is recorded for it)
    if (err) { sent.push({ provider: provider.name, model: provider.model, external: provider.external, pass, order: idx, caseId: ctx.caseId, level: ctx.level, parts: ctx.parts.map((p) => p.id), tokens: ctx.tokens, tokensBilled: 0, costUSD: 0, attempts, error: err.message.slice(0, 200), redactions: ctx.redactions }); throw err; }
    if (provider.external) ledger.add(provider.name, t.costUSD, t.tokensIn);
    sent.push({ provider: provider.name, model: provider.model, external: provider.external, pass, order: idx, caseId: ctx.caseId, level: ctx.level, parts: ctx.parts.map((p) => p.id), tokens: ctx.tokens, tokensBilled: t.tokensIn, costUSD: t.costUSD, attempts, redactions: ctx.redactions });
    records.push({
      caseId: ctx.caseId, class: ctx.class, request: ctx.request, level: ctx.level, pass, order: idx, provider: provider.name, model: provider.model, modelVersion: t.modelVersion,
      context: { tokens: ctx.tokens, parts: ctx.parts, missing: ctx.missing, sha256: ctx.sha256 }, contextComplete: ctx.complete, policyVersion: ctx.policyVersion,
      probs: t.probs, label: t.label, tokensIn: t.tokensIn, tokensOut: t.tokensOut, latencyMs: t.latencyMs, costUSD: t.costUSD,
      validated: ctx.validated, recorded: ctx.recorded, mandatory: ctx.mandatory,
    });
  };
  const worker = async () => {
    while (!stopped && next < order.length) {
      const idx = next++;
      try { await one(order[idx], idx); if ((idx + 1) % 100 === 0) log(`${provider.name} ${pass}: ${idx + 1}/${order.length}`); } catch (e) { stopped ??= e; }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  records.sort((a, b) => a.order - b.order); sent.sort((a, b) => a.order - b.order);
  return { records, sent, stopped, order: order.map((c) => `${c.caseId}|${c.level}`) };
}

/** A/A: two passes of the same configuration; per class and level the accuracy of each, its difference, and how often the label agrees */
export function aaCompare(a, b) {
  const key = (r) => `${r.caseId}|${r.level}`;
  const bm = new Map(b.map((r) => [key(r), r]));
  const groups = new Map();
  for (const r of a) {
    const s = bm.get(key(r)); if (!s) continue;
    const g = `${r.class}|${r.level}`;
    (groups.get(g) ?? groups.set(g, []).get(g)).push([r, s]);
  }
  const rows = [];
  for (const [g, pairs] of groups) {
    const [cls, level] = g.split("|");
    const sc = pairs.filter(([r]) => r.validated && r.validated in r.probs);
    const accA = sc.filter(([r]) => top(r.probs)[0] === r.validated).length / (sc.length || NaN);
    const accB = sc.filter(([, s]) => top(s.probs)[0] === s.validated).length / (sc.length || NaN);
    rows.push({
      class: cls, level, n: pairs.length, accA: round(accA), accB: round(accB), accDiff: round(Math.abs(accA - accB)),
      sameLabel: round(pairs.filter(([r, s]) => top(r.probs)[0] === top(s.probs)[0]).length / pairs.length),
      meanTopProbDiff: round(pairs.reduce((x, [r, s]) => x + Math.abs(top(r.probs)[1] - top(s.probs)[1]), 0) / pairs.length),
      maxProbDiff: round(Math.max(...pairs.map(([r, s]) => Math.max(...Object.keys(r.probs).map((l) => Math.abs(r.probs[l] - (s.probs[l] ?? 0))))))),
    });
  }
  return rows.sort((x, y) => (x.class + x.level).localeCompare(y.class + y.level));
}

export const readJsonl = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
