// The decision context builder: levels A to F, each rebuilt as at the decision's time.
// Every part carries its provenance and date; a part dated after the decision is a leak and stops the build.
import { CLASSES } from "./classes.mjs";
import { ev } from "./records.mjs";

export const LEVELS = ["A", "B", "C", "D", "E", "F"];
export const tokensOf = (t) => Math.ceil(t.length / 4); // an estimate: 4 characters a token; no tokenizer without a dependency

export class LeakageError extends Error {}

const section = (md, name) => {
  const m = new RegExp(`^## ${name}[ \\t]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, "m").exec(md.replace(/\r\n?/g, "\n"));
  return m ? m[1].trim() : null;
};
const frontmatter = (md, key) => new RegExp(`^${key}:\\s*['"]?([^'"\\n]+)['"]?\\s*$`, "m").exec(md)?.[1]?.trim() ?? null;
const clip = (t, n) => (t.length > n ? t.slice(0, n) + " …[clipped]" : t);

function requestText(r) {
  const opts = r.options?.length ? "\nOptions:\n" + r.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join("\n") : "";
  return `Request ${r.code} (${r.kind}) from ${r.by} to ${r.to}, item ${r.item}.\nTitle: ${r.text}\nContext: ${r.context || "(none)"}${opts}`;
}

/** one case: { id, class, request, decisionAt }; env: { git, requests } */
export function buildContext(c, level, env) {
  const ts = c.decisionAt;
  const cls = CLASSES[c.class];
  const parts = [];
  const missing = [];
  const add = (id, title, text, provenance, date, extra = {}) => parts.push({ id, title, text, provenance, date, tokens: tokensOf(text), ...extra });
  const miss = (part, status, why, mandatory) => missing.push({ part, status, why, mandatory });
  const upTo = LEVELS.indexOf(level);
  const g = env.git;

  // A: the decision specification and the request only (never its events)
  add("spec", "Decision specification", `Question: ${cls.question}\nAnswers: ${cls.labels.join(", ")}\nCriteria: ${cls.criteria}`, "harness/lib/classes.mjs", ts);
  add("request", "Request", requestText(c.request), `braid-requests:requests/${c.request.code}.json`, c.request.events[0].at);

  const itemInfo = g.itemParts(c.request.item);
  if (upTo >= 1) { // B: task objectives
    if (itemInfo) {
      const b = g.briefAt(c.request.item, ts);
      const goal = b && section(b.text, "Goal");
      if (goal) add("objective", "Task objectives (brief Goal)", clip(goal, 2400), `${b.path}@${b.sha.slice(0, 8)}`, b.date);
      else miss("objective", "unavailable", `no brief of ${c.request.item} existed before the decision`, true);
    } else {
      const plan = env.planAt?.(ts);
      const goal = plan && frontmatter(plan.text, "goal");
      if (goal) add("objective", "Programme goal", `Programme ${frontmatter(plan.text, "programme")}: ${goal}`, `pm plan@${plan.sha.slice(0, 8)}`, plan.date);
      else miss("objective", "unavailable", "the programme's plan file could not be read", true);
    }
  }
  if (upTo >= 2) { // C: autonomy policy and stop cases
    const repo = g.commitBefore(g.mainRef, ts);
    const bb = itemInfo ? g.braidBriefAt(c.request.item, ts) : null;
    const preset = (bb && frontmatter(bb.text, "autonomy")) || "steady";
    const stop = repo && g.show(repo.sha, ".agents/skills/braid/references/stop-cases.md");
    if (stop) add("stop-cases", "Stop cases", clip(stop, 4500), `stop-cases.md@${repo.sha.slice(0, 8)}`, repo.date);
    else miss("stop-cases", "unavailable", "stop-cases.md did not exist before the decision", true);
    const presets = repo && g.show(repo.sha, "src/braids/presets.ts");
    const block = presets && new RegExp(`const ${preset} = \`([\\s\\S]*?)\`;`).exec(presets)?.[1];
    if (block) add("preset", `Autonomy preset ${preset}`, block.trim(), `presets.ts@${repo.sha.slice(0, 8)}`, repo.date, { policyVersion: repo.sha });
    else miss("preset", presets ? "unknown" : "unavailable", `preset ${preset} not found in the shipped presets of that time`, true);
    const lines = bb && section(bb.text, "Autonomy");
    if (lines) add("autonomy-lines", "This braid's autonomy lines", lines, `${bb.path}@${bb.sha.slice(0, 8)}`, bb.date);
    else miss("autonomy-lines", itemInfo ? "unknown" : "irrelevant", itemInfo ? "the braid's brief has no ## Autonomy section before the decision" : "a programme-level request has no braid lines", false);
  }
  if (upTo >= 3) { // D: programme state
    const plan = env.planAt?.(ts);
    if (plan) {
      const text = programmeState(plan.text, c.request.item);
      add("programme-state", "Programme state (plan file)", text, `pm plan@${plan.sha.slice(0, 8)}`, plan.date);
    } else miss("programme-state", "unavailable", "the programme's plan file did not exist before the decision", true);
  }
  if (upTo >= 4) { // E: historical decisions
    const earlier = env.requests
      .filter((r) => r.code !== c.request.code && r.events[0].at < ts)
      .map((r) => ({ r, a: ev(r, "answered") }))
      .filter(({ a }) => a && a.at < ts); // only answers that already existed
    const same = earlier.filter(({ r }) => r.item.split("/")[0] === c.request.item.split("/")[0]).slice(-4);
    const kind = earlier.filter(({ r }) => r.kind === c.request.kind && !same.some((s) => s.r.code === r.code)).slice(-6);
    const rows = [...same, ...kind].map(({ r, a }) => {
      const f = ev(r, "forwarded");
      return `- ${r.code} (${r.kind}, ${r.item}): ${clip(r.text, 160)} -> ${a.by}: ${clip(a.text || "", 140)}${a.reason ? ` [reason: ${clip(a.reason, 160)}]` : ""}${f && f.at < ts ? " (forwarded to the user)" : ""}`;
    });
    if (rows.length) add("history-requests", "Earlier requests and answers", rows.join("\n"), `braid-requests: ${rows.length} records before ${ts.slice(0, 16)}`, [...same, ...kind].map(({ a }) => a.at).sort().at(-1));
    else miss("history-requests", "unknown", "no earlier answered request is on record", false);
    const dec = g.decidedAt(c.request.item, ts).slice(-6);
    if (dec.length) add("history-decided", "Earlier Decided: entries of this braid", dec.map((d) => `- ${d.at.slice(0, 16)} ${clip(d.text, 300)}`).join("\n"), `${dec.length} entries from ${[...new Set(dec.map((d) => d.path))].length} log file(s)`, dec.at(-1).at);
    else miss("history-decided", itemInfo ? "unknown" : "irrelevant", "no Decided: entry of this braid before the decision", false);
  }
  if (upTo >= 5) { // F: repository evidence
    const text = `${c.request.text}\n${c.request.context}`;
    const shas = [...new Set((text.match(/\b[0-9a-f]{7,40}\b/g) ?? []).filter((s) => /[0-9]/.test(s) && /[a-f]/.test(s)))];
    const files = [...new Set(text.match(/\b(?:src|docs|test|scripts|\.agents|web)\/[\w./-]+\.\w+/g) ?? [])].slice(0, 3);
    let found = 0;
    for (const sha of shas.slice(0, 3)) {
      const d = g.exists(sha) ? g.commitDate(sha) : null;
      if (!d) continue;
      if (new Date(d) >= new Date(ts)) continue; // a commit made after the decision is not evidence of it
      const stat = g.g(["show", "--stat", "--format=%s", "--no-color", sha]) ?? "";
      add(`repo-commit-${sha.slice(0, 8)}`, `Commit ${sha.slice(0, 8)} (files changed)`, clip(stat, 1800), `git ${sha.slice(0, 8)}`, d);
      found++;
    }
    const repo = g.commitBefore(g.mainRef, ts);
    for (const f of files) {
      const t = repo && g.show(repo.sha, f);
      if (t) { add(`repo-file-${f}`, `File ${f}`, clip(t.split("\n").slice(0, 60).join("\n"), 2400), `${f}@${repo.sha.slice(0, 8)}`, repo.date); found++; }
    }
    if (!found) miss("repo-evidence", shas.length || files.length ? "unavailable" : "irrelevant", shas.length || files.length ? "named commits or files are not in the repository before the decision" : "the request names no commit or file", false);
  }

  const leaks = parts.filter((p) => p.date && new Date(p.date) > new Date(ts));
  if (leaks.length) throw new LeakageError(`context of ${c.id} at ${level} holds ${leaks.map((p) => p.id).join(", ")} dated after the decision (${ts})`);

  const text = parts.map((p) => `## ${p.title}\n${p.text}`).join("\n\n");
  const gaps = missing.filter((m) => m.mandatory);
  return {
    caseId: c.id, level, decisionAt: ts, text, tokens: tokensOf(text),
    parts: parts.map(({ text: _t, ...p }) => p), missing, complete: gaps.length === 0,
    policyVersion: parts.find((p) => p.policyVersion)?.policyVersion ?? null,
    _parts: parts,
  };
}

/** header of the plan file, then the rows, then lines that name the item: bounded, the plan file is large */
export function programmeState(plan, item) {
  const lines = plan.replace(/\r\n?/g, "\n").split("\n");
  const head = lines.slice(0, lines.findIndex((l) => l.startsWith("rows:")) + 1 || 14);
  const rows = lines.filter((l) => /^\s+- P\d+ \|/.test(l));
  const braid = String(item).split("/")[0];
  const named = /^\d{4}$/.test(braid) ? lines.filter((l) => l.includes(braid) && !/^\s+- P\d+ \|/.test(l)).slice(0, 12) : [];
  return clip([...head, ...rows, ...(named.length ? ["", `Lines naming ${braid}:`, ...named] : [])].join("\n"), 7000);
}
