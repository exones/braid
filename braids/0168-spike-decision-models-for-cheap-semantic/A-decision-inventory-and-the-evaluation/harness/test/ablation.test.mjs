import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { aaCompare, assertAllowed, CapError, FeeLedger, runPass, shuffle } from "../lib/ablation.mjs";
import { geminiDecisionProvider, jevProvider } from "../lib/providers.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ablation-"));
const ctx = (i, level = "A") => ({ caseId: `R:${i}`, class: "R", request: `q-${i}`, level, text: "x".repeat(400), sha256: "h", tokens: 100, parts: [{ id: "spec" }], missing: [], complete: true, policyVersion: null, redactions: {}, validated: "pm", recorded: "pm", mandatory: false });
const spec = () => ({ id: "R", question: "q", criteria: "c", labels: ["pm", "user"] });
const paidProvider = (usd) => ({ name: "gemini-decisions", model: "m", external: true, async decide() { return { label: "pm", probs: { pm: 0.9, user: 0.1 }, modelVersion: "m", tokensIn: 100, tokensOut: 0, latencyMs: 1, costUSD: usd }; } });

test("shuffle is seeded: same seed same order, another seed another order, nothing lost", () => {
  const xs = Array.from({ length: 50 }, (_, i) => i);
  assert.deepEqual(shuffle(xs, 7), shuffle(xs, 7));
  assert.notDeepEqual(shuffle(xs, 7), shuffle(xs, 8));
  assert.deepEqual([...shuffle(xs, 7)].sort((a, b) => a - b), xs);
});

test("the fee ledger stops a pass before the cap is passed and keeps the spend across passes", async () => {
  const file = path.join(tmp(), "fees.json");
  const contexts = Array.from({ length: 10 }, (_, i) => ctx(i));
  const ledger = new FeeLedger(file, 0.5);
  // each call costs 0.1 by its answer and is estimated at 100 tokens * 1000 USD/M = 0.1 before it
  const r = await runPass({ provider: paidProvider(0.1), contexts, specOf: spec, pass: "p1", seed: 1, ledger, pricePerMTok: 1000, concurrency: 1 });
  assert.ok(r.stopped instanceof CapError);
  assert.equal(r.records.length, 5);
  assert.ok(new FeeLedger(file, 0.5).of("gemini-decisions") <= 0.5 + 1e-9);
  const again = await runPass({ provider: paidProvider(0.1), contexts, specOf: spec, pass: "p2", seed: 2, ledger: new FeeLedger(file, 0.5), pricePerMTok: 1000, concurrency: 1 });
  assert.equal(again.records.length, 0, "a later pass sees the earlier spend");
});

test("a pass records its order, and retries only retryable errors", async () => {
  let calls = 0;
  const flaky = { name: "f", model: "m", external: false, async decide() { calls++; if (calls === 1) { const e = new Error("429"); e.retryable = true; throw e; } return { label: "pm", probs: { pm: 1, user: 0 }, modelVersion: "m", tokensIn: 1, tokensOut: 0, latencyMs: 0, costUSD: 0 }; } };
  const r = await runPass({ provider: flaky, contexts: [ctx(1), ctx(2)], specOf: spec, pass: "p", seed: 3, ledger: new FeeLedger(path.join(tmp(), "f.json"), 1), pricePerMTok: 0, concurrency: 1, sleep: async () => {} });
  assert.equal(r.records.length, 2);
  assert.deepEqual(r.records.map((x) => x.order), [0, 1]);
  const fatal = { ...flaky, async decide() { throw new Error("400 bad request"); } };
  const f = await runPass({ provider: fatal, contexts: [ctx(1)], specOf: spec, pass: "p", seed: 3, ledger: new FeeLedger(path.join(tmp(), "g.json"), 1), pricePerMTok: 0, concurrency: 1, sleep: async () => {} });
  assert.match(f.stopped.message, /400/);
});

test("an HTTP error is retryable on 429 and 5xx and never carries the key", async () => {
  process.env.BRAID_ALLOW_EXTERNAL = "1";
  try {
    const fetchImpl = async () => new Response("rate limited", { status: 429 });
    const p = jevProvider({ key: "PLANTED-KEY-123456", fetchImpl });
    await assert.rejects(p.decide(spec(), { text: "t", tokens: 1 }), (e) => e.retryable === true && !e.message.includes("PLANTED-KEY"));
    const p4 = jevProvider({ key: "PLANTED-KEY-123456", fetchImpl: async () => new Response("bad", { status: 400 }) });
    await assert.rejects(p4.decide(spec(), { text: "t", tokens: 1 }), (e) => e.retryable === false);
  } finally { delete process.env.BRAID_ALLOW_EXTERNAL; }
});

test("A/A compare: accuracy per pass, its difference and label agreement", () => {
  const r = (id, probs, validated = "pm") => ({ caseId: id, class: "R", level: "A", probs, validated });
  const a = [r("1", { pm: 0.9, user: 0.1 }), r("2", { pm: 0.8, user: 0.2 }), r("3", { pm: 0.3, user: 0.7 }), r("4", { pm: 0.6, user: 0.4 })];
  const b = [r("1", { pm: 0.9, user: 0.1 }), r("2", { pm: 0.4, user: 0.6 }), r("3", { pm: 0.3, user: 0.7 }), r("4", { pm: 0.6, user: 0.4 })];
  const [row] = aaCompare(a, b);
  assert.equal(row.accA, 0.75); assert.equal(row.accB, 0.5); assert.equal(row.accDiff, 0.25);
  assert.equal(row.sameLabel, 0.75);
  assert.equal(row.maxProbDiff, 0.4);
});

test("only Gemini Decisions may be called: a pass refuses TypeSafe Jev before any call", async () => {
  assert.doesNotThrow(() => assertAllowed(geminiDecisionProvider({ key: "x" })));
  assert.doesNotThrow(() => assertAllowed({ name: "fake", external: false }));
  assert.throws(() => assertAllowed(jevProvider({ key: "x" })), /not an allowed external provider/);
  let called = 0;
  const jev = jevProvider({ key: "x", fetchImpl: async () => { called++; return new Response("{}"); } });
  await assert.rejects(runPass({ provider: jev, contexts: [ctx(1)], specOf: spec, pass: "p", seed: 1, ledger: new FeeLedger(path.join(tmp(), "j.json"), 5), pricePerMTok: 0.042 }), /not an allowed/);
  assert.equal(called, 0);
});
test("Gemini: the documented request shape, the documented answer parsed, and a failed call kept in the manifest", async () => {
  process.env.BRAID_ALLOW_EXTERNAL = "1";
  try {
    let body;
    const answer = { answers: { R: { type: "choice", choice: "user", probabilities: { pm: 0.2, user: 0.8 }, confidence: 0.8 } }, usage: { total_input_tokens: 324, total_output_tokens: 0, total_tokens: 324 } };
    const p = geminiDecisionProvider({ key: "PLANTED-KEY-123456", fetchImpl: async (_u, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify(answer)); } });
    const t = await p.decide(spec(), { text: "the input", tokens: 3 });
    assert.deepEqual(body.questions.R, { type: "choice", instructions: "q\nc", criteria: { pm: "", user: "" } });
    assert.equal(body.input, "the input");
    assert.ok(!JSON.stringify(body).includes("PLANTED-KEY"));
    assert.equal(t.label, "user"); assert.equal(t.tokensIn, 324); assert.equal(t.costUSD, 324 * 0.1 / 1e6);
    const blocked = geminiDecisionProvider({ key: "k", fetchImpl: async () => new Response(JSON.stringify({ answers: {}, prompt_feedback: { block_reason: "OTHER" } })) });
    await assert.rejects(blocked.decide(spec(), { text: "x", tokens: 1 }), /blocked: OTHER/);
    const bad = geminiDecisionProvider({ key: "k", fetchImpl: async () => new Response("{\"error\":1}", { status: 400 }) });
    const r = await runPass({ provider: bad, contexts: [ctx(1)], specOf: spec, pass: "p", seed: 1, ledger: new FeeLedger(path.join(tmp(), "b.json"), 5), pricePerMTok: 0.1 });
    assert.equal(r.records.length, 0); assert.equal(r.sent.length, 1); assert.match(r.sent[0].error, /HTTP 400/);
  } finally { delete process.env.BRAID_ALLOW_EXTERNAL; }
});
