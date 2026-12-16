import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeProvider, naiveBayesProvider, pickProbs } from "../lib/providers.mjs";
import { ece, isAuto, score } from "../lib/score.mjs";

const rec = (o) => ({ provider: "p", model: "m", level: "A", class: "R", caseId: "c", contextComplete: true, mandatory: false, recorded: null, tokensIn: 10, tokensOut: 1, latencyMs: 5, costUSD: 0.001, ...o });

test("accuracy, missed mandatory escalations, unnecessary escalations, coverage", () => {
  const recs = [
    rec({ caseId: "1", probs: { pm: 0.95, user: 0.05 }, validated: "pm" }), // auto, right
    rec({ caseId: "2", probs: { pm: 0.9, user: 0.1 }, validated: "user", mandatory: true }), // auto and mandatory: missed
    rec({ caseId: "3", probs: { pm: 0.4, user: 0.6 }, validated: "pm" }), // escalated although pm could answer: unnecessary
    rec({ caseId: "4", probs: { pm: 0.1, user: 0.9 }, validated: "user", mandatory: true }), // escalates: ok
  ];
  const [row] = score(recs, { tau: 0.8 }).rows;
  assert.equal(row.n, 4);
  assert.equal(row.accuracyVsValidated, 0.5);
  assert.equal(row.missedMandatory, 1);
  assert.equal(row.mandatoryCases, 2);
  assert.equal(row.unnecessaryEscalations, 1);
  assert.equal(row.coverage, 0.5);
  assert.equal(row.accuracyWhenAuto, 0.5);
  assert.equal(row.tokensIn, 40);
});

test("a context with a missing mandatory part is never decided automatically, whatever the confidence", () => {
  const r = rec({ probs: { pm: 0.99, user: 0.01 }, validated: "pm", contextComplete: false });
  assert.equal(isAuto(r, 0.8), false);
  assert.equal(isAuto({ ...r, contextComplete: true }, 0.8), true);
});

test("calibration error on a known case", () => {
  const recs = [rec({ probs: { pm: 0.9, user: 0.1 }, validated: "pm" }), rec({ probs: { pm: 0.9, user: 0.1 }, validated: "user" })];
  assert.ok(Math.abs(ece(recs) - 0.4) < 1e-9); // confidence 0.9, accuracy 0.5
});

test("stability across levels counts same answers", () => {
  const recs = ["A", "B", "C"].map((level, i) => rec({ level, probs: i < 2 ? { pm: 0.7, user: 0.3 } : { pm: 0.2, user: 0.8 }, validated: "pm" }));
  const s = score(recs).stability[0];
  assert.equal(s.pairs, 2);
  assert.equal(s.sameAnswerRate, 0.5);
});

test("the fake provider is deterministic and its probabilities sum to one", async () => {
  const p = fakeProvider();
  const spec = { id: "R", labels: ["pm", "user"] };
  const a = await p.decide(spec, { tokens: 5, level: "A" }, { id: "x" });
  const b = await p.decide(spec, { tokens: 5, level: "A" }, { id: "x" });
  assert.deepEqual(a, b);
  assert.ok(Math.abs(Object.values(a.probs).reduce((s, v) => s + v, 0) - 1) < 1e-9);
});

test("the naive Bayes model trains only on records decided before the case", async () => {
  const mk = (code, at, text, by) => ({ code, item: "0001", kind: "decision", text, context: "", options: ["a", "b"], by: "coordinator", to: "pm", events: [{ event: "opened", at }, { event: "answered", at: at.replace("T0", "T1"), by, text: "A. x", reason: "r" }] });
  const reqs = [mk("q-1", "2026-01-01T00:00:00Z", "merge the pull request", "pm"), mk("q-2", "2026-02-01T00:00:00Z", "merge the pull request again", "pm"), mk("q-3", "2026-03-01T00:00:00Z", "merge the pull request later", "pm")];
  const p = naiveBayesProvider(reqs);
  const c = { id: "O:q-2", class: "O", request: reqs[1], decisionAt: "2026-02-01T12:00:00Z" };
  const t = await p.decide({ id: "O", labels: ["A", "B", "C", "D", "other"] }, { text: "merge the pull request", tokens: 5, level: "A" }, c);
  assert.match(t.modelVersion, /trained-on=1$/); // q-1 only: not itself, not the later q-3
});

test("pickProbs finds a probabilities map in a response whose shape is not fixed", () => {
  assert.deepEqual(pickProbs({ results: { decision: { probabilities: { pm: 0.7, user: 0.3 } } } }, ["pm", "user"]), { pm: 0.7, user: 0.3 });
  assert.throws(() => pickProbs({ nothing: 1 }, ["pm", "user"]));
});
