// Each role's share of the tokens over the recorded period, from the trace database (read-only).
// Tokens = input + cache_read + cache_write_5m + cache_write_1h + output + reasoning (raw), and "effective" = weighted by the
// seeded prices (Claude models only; other models weight 1 per raw token, so effective is only compared within Claude).
// Provider by model family (claude-* = the Claude account; gpt = codex; grok/composer = cursor; gemini = antigravity).
// Role from threads.role by calls.thread; a call with no thread row is "untied". Usage: node run/roles.mjs > run/roles.json
import { openRO, iso } from "./db.mjs";
const db = openRO();
// The period of the limit snapshots (2026-12-05 23:00Z on), so shares and the replay cover the same days.
const FROM = Date.parse("2026-12-05T23:00:00Z");
const slotted = new Set(["worker", "reviewer"]);
const rows = db.prepare(`
  SELECT COALESCE(t.role, CASE WHEN c.thread IS NULL THEN 'untied' ELSE 'no-thread-row' END) role,
         CASE WHEN c.model LIKE 'claude-%' OR c.model = '<synthetic>' THEN 'claude' WHEN c.model LIKE 'gpt-%' THEN 'codex' WHEN c.model LIKE 'grok-%' OR c.model LIKE 'composer%' THEN 'cursor' WHEN c.model LIKE 'gemini-%' THEN 'antigravity' ELSE 'other' END provider,
         CASE WHEN c.model LIKE 'claude-opus%' OR c.model LIKE 'claude-fable%' THEN 5.0/3 WHEN c.model LIKE 'claude-sonnet%' THEN 1 WHEN c.model LIKE 'claude-haiku%' THEN 1.0/3 ELSE 1 END s,
         COUNT(*) n, SUM(input) i, SUM(cache_read) cr, SUM(cache_write_5m) w5, SUM(cache_write_1h) w1, SUM(output) o, SUM(reasoning) r
  FROM calls c LEFT JOIN threads t ON t.thread = c.thread WHERE c.at >= ?
  GROUP BY 1, 2, 3`).all(FROM);
const span = db.prepare("SELECT MIN(at) a, MAX(at) b, COUNT(*) n, SUM(input+cache_read+cache_write_5m+cache_write_1h+output+reasoning) tok FROM calls WHERE at >= ?").get(FROM);
const agg = new Map();
const add = (k, x) => { const a = agg.get(k) ?? { calls: 0, raw: 0, eff: 0, out: 0 }; a.calls += x.n; a.raw += x.i + x.cr + x.w5 + x.w1 + x.o + x.r; a.eff += x.s * (x.i + 0.1 * x.cr + 1.25 * x.w5 + 2 * x.w1 + 5 * x.o); a.out += x.o; agg.set(k, a); };
for (const x of rows) { add(`${x.provider}|${x.role}`, x); add(`*|${x.role}`, x); add(`${x.provider}|*`, x); add(`*|*`, x); }
const table = [...agg].map(([k, a]) => { const [provider, role] = k.split("|"); return { provider, role, slotted: role === "*" ? null : slotted.has(role), ...a }; });
const tot = (p) => agg.get(`${p}|*`);
for (const t of table) { t.rawShare = +(t.raw / tot(t.provider).raw).toFixed(4); t.effShare = +(t.eff / tot(t.provider).eff).toFixed(4); }
const check = { callsTotal: span.n, rawTotal: span.tok, rawSumOfRoles: table.filter((t) => t.provider === "*" && t.role !== "*").reduce((s, t) => s + t.raw, 0) };
const split = {};
for (const p of new Set(table.map((t) => t.provider))) {
  const rs = table.filter((t) => t.provider === p && t.role !== "*");
  split[p] = { slottedRaw: +rs.filter((t) => t.slotted).reduce((s, t) => s + t.rawShare, 0).toFixed(3), slottedEff: +rs.filter((t) => t.slotted).reduce((s, t) => s + t.effShare, 0).toFixed(3) };
}
console.log(JSON.stringify({ period: { from: iso(span.a), to: iso(span.b) }, check, split, table: table.sort((a, b) => a.provider.localeCompare(b.provider) || b.raw - a.raw) }, null, 1));
