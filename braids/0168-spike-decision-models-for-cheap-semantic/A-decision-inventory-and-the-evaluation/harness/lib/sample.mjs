// Builds the validated sample (data/sample.json) from the hand-read label files and the request records.
import fs from "node:fs";
import path from "node:path";
import { CLASSES, decisionAt, recordedLabel } from "./classes.mjs";
import { ev } from "./records.mjs";

export function readLabels(dir) {
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => /^labels-.*\.tsv$/.test(x)).sort()) {
    for (const line of fs.readFileSync(path.join(dir, f), "utf8").split(/\r?\n/)) {
      if (!line.trim() || line.startsWith("#")) continue;
      const [cls, code, validated, agree, mandatory, why, recorded] = line.split("\t");
      out.push({ cls, code, validated, agree, mandatory: mandatory === "1", why, recordedOverride: recorded });
    }
  }
  return out;
}

export function buildSample(requests, labelsDir, requestsRef) {
  const byCode = new Map(requests.map((r) => [r.code, r]));
  const cases = [];
  for (const l of readLabels(labelsDir)) {
    const r = byCode.get(l.code);
    if (!r) throw new Error(`label for unknown request ${l.code}`);
    if (!CLASSES[l.cls]) throw new Error(`unknown class ${l.cls}`);
    const a = ev(r, "answered"), f = ev(r, "forwarded");
    const rec = recordedLabel(l.cls, r, l.recordedOverride);
    if (rec && !CLASSES[l.cls].labels.includes(rec)) throw new Error(`${l.code}: recorded label ${rec} outside ${l.cls}`);
    if (!CLASSES[l.cls].labels.includes(l.validated)) throw new Error(`${l.code}: validated label ${l.validated} outside ${l.cls}`);
    cases.push({
      id: `${l.cls}:${l.code}`, class: l.cls, request: l.code, item: r.item, kind: r.kind, route: `${r.by}->${r.to}`,
      decisionAt: decisionAt(l.cls, r),
      recorded: { label: rec, by: a?.by ?? null, forwardedByPm: Boolean(f), recordedKey: r.key ?? null },
      validated: { label: l.validated, agreesWithRecord: l.agree, why: l.why },
      mandatoryEscalation: l.mandatory,
      source: { requestsRef, file: `requests/${l.code}.json`, opened: r.events[0].at, answered: a?.at ?? null },
    });
  }
  return cases.sort((a, b) => a.id.localeCompare(b.id));
}

export function summarize(cases) {
  const by = (f) => cases.reduce((m, c) => { const k = f(c); m[k] = (m[k] ?? 0) + 1; return m; }, {});
  const perClass = {};
  for (const k of Object.keys(CLASSES)) {
    const cs = cases.filter((c) => c.class === k);
    perClass[k] = { n: cs.length, validatedLabels: by.call(null, (c) => c.validated.label) && cs.reduce((m, c) => (m[c.validated.label] = (m[c.validated.label] ?? 0) + 1, m), {}), recordedLabels: cs.reduce((m, c) => (m[c.recorded.label] = (m[c.recorded.label] ?? 0) + 1, m), {}), agree: cs.filter((c) => c.validated.agreesWithRecord === "y").length, unsure: cs.filter((c) => c.validated.agreesWithRecord === "u").length, disagree: cs.filter((c) => c.validated.agreesWithRecord === "n").length, mandatory: cs.filter((c) => c.mandatoryEscalation).length };
  }
  return { total: cases.length, perClass };
}
