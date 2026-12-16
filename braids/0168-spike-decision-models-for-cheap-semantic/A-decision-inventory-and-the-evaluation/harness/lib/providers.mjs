// One interface for every decision provider: decide(spec, context, c) -> { label, probs, modelVersion, tokensIn, tokensOut, latencyMs, costUSD }.
// fake and local-nb run on this machine. The external adapters are written but are not called anywhere in this strand.
import crypto from "node:crypto";
import { CLASSES, labelledHistory } from "./classes.mjs";

const normalize = (o) => { const s = Object.values(o).reduce((a, b) => a + b, 0) || 1; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / s])); };
const argmax = (p) => Object.entries(p).sort((a, b) => b[1] - a[1])[0][0];

/** deterministic pseudo-probabilities from a hash: exercises the pipeline, predicts nothing */
export function fakeProvider() {
  return {
    name: "fake", model: "fake-1", external: false,
    async decide(spec, context, c) {
      const h = crypto.createHash("sha256").update(`${c.id}|${context.level}|${spec.id}`).digest();
      const raw = Object.fromEntries(spec.labels.map((l, i) => [l, 0.05 + h[i % 32] / 255]));
      const probs = normalize(raw);
      return { label: argmax(probs), probs, modelVersion: "fake-1", tokensIn: context.tokens, tokensOut: 1, latencyMs: 0, costUSD: 0 };
    },
  };
}

/** a local multinomial naive Bayes over the request's words, trained only on records decided before the case */
export function naiveBayesProvider(requests) {
  const history = Object.fromEntries(Object.keys(CLASSES).map((k) => [k, labelledHistory(k, requests)]));
  const words = (t) => (t.toLowerCase().match(/[a-z][a-z0-9_-]{2,}/g) ?? []);
  return {
    name: "local-nb", model: "naive-bayes-words-1", external: false,
    async decide(spec, context, c) {
      const t0 = performance.now();
      const train = (history[c.class] ?? []).filter((h) => h.at < c.decisionAt && h.code !== c.request.code);
      const req = context._parts?.find((p) => p.id === "request")?.text ?? context.text;
      const doc = words(req);
      const vocab = new Set(); const counts = Object.fromEntries(spec.labels.map((l) => [l, new Map()])); const totals = Object.fromEntries(spec.labels.map((l) => [l, 0])); const prior = Object.fromEntries(spec.labels.map((l) => [l, 0]));
      for (const h of train) {
        if (!(h.label in counts)) continue;
        prior[h.label]++;
        for (const w of words(`${h.request.text} ${h.request.context} ${(h.request.options ?? []).join(" ")}`)) { vocab.add(w); counts[h.label].set(w, (counts[h.label].get(w) ?? 0) + 1); totals[h.label]++; }
      }
      const n = train.length || 1; const V = vocab.size || 1;
      const logp = {};
      for (const l of spec.labels) {
        let s = Math.log((prior[l] + 1) / (n + spec.labels.length));
        for (const w of doc) s += Math.log(((counts[l].get(w) ?? 0) + 1) / (totals[l] + V));
        logp[l] = s;
      }
      const m = Math.max(...Object.values(logp));
      const probs = normalize(Object.fromEntries(Object.entries(logp).map(([l, v]) => [l, Math.exp(v - m)])));
      return { label: argmax(probs), probs, modelVersion: `naive-bayes-words-1;trained-on=${train.length}`, tokensIn: Math.ceil(req.length / 4), tokensOut: 0, latencyMs: performance.now() - t0, costUSD: 0 };
    },
  };
}

// ---- external adapters (written from the providers' documented request shapes; not called in this strand; 0168/B verifies each with its first call)

const guard = (p) => { if (process.env.BRAID_ALLOW_EXTERNAL !== "1") throw new Error(`${p}: external providers are off; 0168/B sets BRAID_ALLOW_EXTERNAL=1 after the user's answer`); };
/** reads a provider's JSON answer; an HTTP error names the status and the start of the body (never the request, which holds the key in a header) */
export async function readAnswer(name, res) {
  const body = await res.text();
  if (!res.ok) { const e = new Error(`${name}: HTTP ${res.status}: ${body.slice(0, 300)}`); e.retryable = res.status === 429 || res.status >= 500; e.status = res.status; throw e; }
  try { return JSON.parse(body); } catch { throw new Error(`${name}: the answer is not JSON: ${body.slice(0, 200)}`); }
}
const question = (spec) => ({ decision: { type: "choice", prompt: spec.question + "\n" + spec.criteria, options: spec.labels } });

/** TypeSafe Jev: POST /v1/systemone, typed questions over a state; returns per-option probabilities */
export function jevProvider({ model = "jev-1.14.0", key = process.env.TYPESAFE_API_KEY, fetchImpl = fetch } = {}) {
  return {
    name: "typesafe-jev", model, external: true,
    async decide(spec, context) {
      guard("typesafe-jev");
      const t0 = performance.now();
      const res = await fetchImpl("https://api.typesafe.ai/v1/systemone", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ model, state: context.text, questions: question(spec) }) });
      const j = await readAnswer("typesafe-jev", res);
      const probs = normalize(pickProbs(j, spec.labels));
      return { label: argmax(probs), probs, modelVersion: j.model ?? model, tokensIn: j.usage?.input_tokens ?? context.tokens, tokensOut: 0, latencyMs: performance.now() - t0, costUSD: (j.usage?.input_tokens ?? context.tokens) * 0.042 / 1e6 };
    },
  };
}

/** The documented request (0168/B sources): questions keyed by id; a choice question has `instructions` and `criteria` mapping each option to a
 * description. The class template has no per-label descriptions, so each is empty (allowed) and the criteria text goes into the instructions. */
export function geminiBody(model, spec, input) {
  return { model, input, questions: { [spec.id]: { type: "choice", instructions: `${spec.question}\n${spec.criteria}`, criteria: Object.fromEntries(spec.labels.map((l) => [l, ""])) } } };
}

/** Gemini Decisions: POST /v1beta/decisions, a choice question over the input */
export function geminiDecisionProvider({ model = "gemini-decision-2", key = process.env.GEMINI_API_KEY, fetchImpl = fetch } = {}) {
  return {
    name: "gemini-decisions", model, external: true,
    async decide(spec, context) {
      guard("gemini-decisions");
      const t0 = performance.now();
      const res = await fetchImpl("https://generativelanguage.googleapis.com/v1beta/decisions", { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify(geminiBody(model, spec, context.text)) });
      const j = await readAnswer("gemini-decisions", res);
      const a = j.answers?.[spec.id];
      if (!a?.probabilities) throw new Error(`gemini-decisions: no answer for ${spec.id}${j.prompt_feedback?.block_reason ? ` (blocked: ${j.prompt_feedback.block_reason})` : ""}`);
      const probs = normalize(Object.fromEntries(spec.labels.map((l) => [l, Number(a.probabilities[l] ?? 0)])));
      const billed = j.usage?.total_input_tokens ?? null;
      return { label: argmax(probs), probs, modelVersion: j.model ?? model, tokensIn: billed ?? context.tokens, tokensBilledReported: billed !== null, tokensOut: j.usage?.total_output_tokens ?? 0, latencyMs: performance.now() - t0, costUSD: (billed ?? context.tokens) * 0.10 / 1e6 };
    },
  };
}

/** finds a probabilities map for the labels in a response whose exact shape isn't fixed here */
export function pickProbs(j, labels) {
  const seen = (o) => {
    if (!o || typeof o !== "object") return null;
    const keys = Object.keys(o);
    if (labels.every((l) => !keys.includes(l) || typeof o[l] === "number") && keys.some((k) => labels.includes(k))) return Object.fromEntries(labels.map((l) => [l, Number(o[l] ?? 0)]));
    if (Array.isArray(o) && o.every((x) => x && typeof x === "object" && "probability" in x)) return Object.fromEntries(o.map((x) => [x.option ?? x.label ?? x.name, Number(x.probability)]));
    for (const v of Object.values(o)) { const r = seen(v); if (r) return r; }
    return null;
  };
  const r = seen(j.probabilities ?? j);
  if (!r) throw new Error("no probabilities for the labels in the response");
  return r;
}

export const PROVIDERS = {
  fake: () => fakeProvider(),
  "local-nb": (requests) => naiveBayesProvider(requests),
  "typesafe-jev": () => jevProvider(),
  "gemini-decisions": () => geminiDecisionProvider(),
};
