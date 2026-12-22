// Scores a run: accuracy, mandatory escalations, calibration, stability across levels, coverage at a threshold, cost.
import { CLASSES } from "./classes.mjs";

const top = (p) => Object.entries(p).sort((a, b) => b[1] - a[1])[0];
const round = (x, n = 4) => (x === null || Number.isNaN(x) ? null : Number(x.toFixed(n)));

/** A record is decided automatically when the context is complete, the model is sure enough and it doesn't name an escalating label. */
export function isAuto(rec, tau) {
  const [label, p] = top(rec.probs);
  return rec.contextComplete && p >= tau && !CLASSES[rec.class].escalate.includes(label);
}

/** Expected calibration error over equal-width bins of the top probability, on scoreable records. */
export function ece(recs, bins = 10) {
  if (!recs.length) return null;
  let e = 0;
  for (let b = 0; b < bins; b++) {
    const inBin = recs.filter((r) => { const p = top(r.probs)[1]; return p > b / bins && p <= (b + 1) / bins || (b === 0 && p === 0); });
    if (!inBin.length) continue;
    const conf = inBin.reduce((s, r) => s + top(r.probs)[1], 0) / inBin.length;
    const acc = inBin.filter((r) => top(r.probs)[0] === r.validated).length / inBin.length;
    e += (inBin.length / recs.length) * Math.abs(conf - acc);
  }
  return e;
}

export function score(records, { tau = 0.8 } = {}) {
  const groups = new Map();
  for (const r of records) { const k = `${r.provider}|${r.model}|${r.level}|${r.class}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(r); }
  const rows = [];
  for (const [k, recs] of groups) {
    const [provider, model, level, cls] = k.split("|");
    const scoreable = recs.filter((r) => r.validated && r.validated in r.probs);
    const correct = scoreable.filter((r) => top(r.probs)[0] === r.validated);
    const recorded = recs.filter((r) => r.recorded && r.recorded in r.probs);
    const auto = recs.filter((r) => isAuto(r, tau));
    const autoScoreable = auto.filter((r) => scoreable.includes(r));
    const mandatory = recs.filter((r) => r.mandatory);
    const nonMandatory = recs.filter((r) => !r.mandatory && r.validated && !CLASSES[cls].escalate.includes(r.validated));
    rows.push({
      provider, model, level, class: cls, n: recs.length, scoreable: scoreable.length,
      accuracyVsValidated: round(correct.length / (scoreable.length || NaN)),
      accuracyVsRecorded: round(recorded.filter((r) => top(r.probs)[0] === r.recorded).length / (recorded.length || NaN)),
      mandatoryCases: mandatory.length,
      missedMandatory: mandatory.filter((r) => isAuto(r, tau)).length,
      unnecessaryEscalations: nonMandatory.filter((r) => !isAuto(r, tau)).length,
      unnecessaryEscalationRate: round(nonMandatory.filter((r) => !isAuto(r, tau)).length / (nonMandatory.length || NaN)),
      ece: round(ece(scoreable)),
      brier: round(scoreable.reduce((s, r) => s + Object.entries(r.probs).reduce((a, [l, p]) => a + (p - (l === r.validated ? 1 : 0)) ** 2, 0), 0) / (scoreable.length || NaN)),
      tau, coverage: round(auto.length / recs.length),
      accuracyWhenAuto: round(autoScoreable.filter((r) => top(r.probs)[0] === r.validated).length / (autoScoreable.length || NaN)),
      incompleteContexts: recs.filter((r) => !r.contextComplete).length,
      tokensIn: recs.reduce((s, r) => s + r.tokensIn, 0), tokensOut: recs.reduce((s, r) => s + r.tokensOut, 0),
      meanLatencyMs: round(recs.reduce((s, r) => s + r.latencyMs, 0) / recs.length, 2),
      costUSD: round(recs.reduce((s, r) => s + r.costUSD, 0), 6),
    });
  }
  return { rows: rows.sort((a, b) => (a.provider + a.class + a.level).localeCompare(b.provider + b.class + b.level)), stability: stability(records) };
}

/** Per provider and class: how often the answer stays the same when the context grows by one level, and the mean change of the top probability. */
export function stability(records) {
  const by = new Map();
  for (const r of records) { const k = `${r.provider}|${r.model}|${r.class}|${r.caseId}`; (by.get(k) ?? by.set(k, []).get(k)).push(r); }
  const agg = new Map();
  for (const [k, recs] of by) {
    recs.sort((a, b) => a.level.localeCompare(b.level));
    const [provider, model, cls] = k.split("|");
    const a = agg.get(`${provider}|${model}|${cls}`) ?? agg.set(`${provider}|${model}|${cls}`, { pairs: 0, same: 0, dp: 0 }).get(`${provider}|${model}|${cls}`);
    for (let i = 1; i < recs.length; i++) {
      a.pairs++;
      if (top(recs[i - 1].probs)[0] === top(recs[i].probs)[0]) a.same++;
      a.dp += Math.abs(top(recs[i].probs)[1] - top(recs[i - 1].probs)[1]);
    }
  }
  return [...agg].map(([k, a]) => { const [provider, model, cls] = k.split("|"); return { provider, model, class: cls, pairs: a.pairs, sameAnswerRate: round(a.same / (a.pairs || NaN)), meanTopProbChange: round(a.dp / (a.pairs || NaN)) }; });
}
