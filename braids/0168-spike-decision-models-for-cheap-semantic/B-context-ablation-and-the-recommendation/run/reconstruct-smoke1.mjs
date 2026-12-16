// Puts the refused first smoke call into its sent manifest, reconstructed: the pass ran with --seed 200 --limit 1 over the frozen contexts,
// so the context sent is the first of that seeded order (the same one the second smoke call answered). No text is written.
// usage: node run/reconstruct-smoke1.mjs <contexts.jsonl> <run/smoke-1-failed/sent-manifest.json>
import fs from "node:fs";
import { readJsonl, sha256, shuffle } from "../../A-decision-inventory-and-the-evaluation/harness/lib/ablation.mjs";
const [ctxFile, manifestFile] = process.argv.slice(2);
const contexts = readJsonl(ctxFile).slice(0, 1); // the pass applied --limit 1 before the shuffle
const ctx = shuffle(contexts, 200)[0];
const m = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
m.sent = [{ provider: "gemini-decisions", model: "gemini-decision-2", external: true, pass: "smoke", order: 0, caseId: ctx.caseId, level: ctx.level, parts: ctx.parts.map((p) => p.id), tokens: ctx.tokens, tokensBilled: 0, costUSD: 0, attempts: 1,
  error: "gemini-decisions: HTTP 400: Unknown parameter 'prompt' at 'questions.decision'.", outcome: "refused", reconstructed: true, contextSha256: ctx.sha256, redactions: ctx.redactions }];
m.calls = 1; m.externalCalls = 1; m.totals = { calls: 1, tokens: 0, usd: 0 };
m.reconstructed = "the entry was written after the run (0168/B review): the runner of that time did not record failed calls; the context is the first of seed 200 over the first context of the frozen file, checked against the second smoke call";
m.contextsSha256 ??= sha256(fs.readFileSync(ctxFile, "utf8"));
fs.writeFileSync(manifestFile, JSON.stringify(m, null, 1) + "\n");
console.log(`${ctx.caseId} at ${ctx.level}, parts ${ctx.parts.map((p) => p.id).join(", ")}`);
