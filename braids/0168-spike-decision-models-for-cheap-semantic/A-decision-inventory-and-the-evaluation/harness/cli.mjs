#!/usr/bin/env node
// braid decision-model evaluation harness (0168/A). Offline: it reads braid's records and repository history and sends nothing
// to an external provider. Usage: node harness/cli.mjs <build-sample|context|run|score> [options]  (see usage below)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLASSES } from "./lib/classes.mjs";
import { buildContext, LEVELS } from "./lib/context.mjs";
import { makeGit } from "./lib/gitctx.mjs";
import { PROVIDERS } from "./lib/providers.mjs";
import { git, loadRequests } from "./lib/records.mjs";
import { buildSample, summarize } from "./lib/sample.mjs";
import { scrub, localNames } from "./lib/scrub.mjs";
import { score } from "./lib/score.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const USAGE = `usage:
  node harness/cli.mjs build-sample [--requests-ref origin/braid-requests | --requests-dir <dir>]   rebuild data/sample.json from data/labels-*.tsv
  node harness/cli.mjs context <caseId> <level A-F> [--requests-ref ..]                               print one scrubbed context and its parts
  node harness/cli.mjs run --provider fake|local-nb|typesafe-jev|gemini-decisions --levels A,B,C,D,E,F --out <dir> [--class R,O] [--limit n]
  node harness/cli.mjs score <run.jsonl> [--tau 0.8] [--out <file.json>]
external providers refuse to run unless BRAID_ALLOW_EXTERNAL=1 and --allow-external are both set (0168/B, after the user's answer).`;

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) { const k = argv[i].slice(2); o[k] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true; } else o._.push(argv[i]);
  }
  return o;
}

function environment(o) {
  const cwd = o.repo ?? process.cwd();
  const ref = o["requests-ref"] ?? "origin/braid-requests";
  const requests = loadRequests(o["requests-dir"] ? { dir: o["requests-dir"] } : { ref, cwd });
  const g = makeGit({ cwd, mainRef: o["main-ref"] ?? "origin/main", pmRef: o["pm-ref"] ?? "origin/pm/autonomous-dev-machine" });
  const planAt = (ts) => {
    const c = g.commitBefore(g.pmRef, ts);
    const text = c && g.show(c.sha, "pm/autonomous-dev-machine.md");
    return text ? { sha: c.sha, date: c.date, text } : null;
  };
  return { cwd, ref, requests, git: g, planAt };
}

const loadSample = (env, o) => {
  const sample = JSON.parse(fs.readFileSync(o.sample ?? path.join(here, "data", "sample.json"), "utf8"));
  const byCode = new Map(env.requests.map((r) => [r.code, r]));
  return sample.cases.map((c) => ({ ...c, request: byCode.get(c.request) ?? (() => { throw new Error(`request ${c.request} not found in the records`); })() }));
};

const specOf = (cls) => ({ id: cls, question: CLASSES[cls].question, criteria: CLASSES[cls].criteria, labels: CLASSES[cls].labels });

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const o = args(rest);
  if (cmd === "build-sample") {
    const env = environment(o);
    const head = o["requests-dir"] ? "dir" : git(["rev-parse", env.ref], { cwd: env.cwd }).trim();
    const cases = buildSample(env.requests, path.join(here, "data"), head);
    fs.writeFileSync(path.join(here, "data", "sample.json"), JSON.stringify({ requestsRef: head, built: new Date().toISOString(), summary: summarize(cases), cases }, null, 1) + "\n");
    console.log(JSON.stringify(summarize(cases), null, 1));
  } else if (cmd === "context") {
    const env = environment(o);
    const c = loadSample(env, o).find((x) => x.id === o._[0] || x.request.code === o._[0]);
    if (!c) throw new Error(`no case ${o._[0]}`);
    const ctx = buildContext(c, (o._[1] ?? "A").toUpperCase(), env);
    const s = scrub(ctx.text, { names: localNames(env.requests.length ? [] : []) });
    const { _parts, text, ...meta } = ctx;
    console.log(JSON.stringify(meta, null, 1));
    console.log("---- scrubbed text ----\n" + s.text);
  } else if (cmd === "run") {
    const env = environment(o);
    const levels = String(o.levels ?? "A,B,C,D,E,F").split(",").map((x) => x.trim().toUpperCase());
    if (!levels.every((l) => LEVELS.includes(l))) throw new Error("levels are A to F");
    const provider = PROVIDERS[o.provider ?? "fake"]?.(env.requests);
    if (!provider) throw new Error(`unknown provider ${o.provider}`);
    if (provider.external && !(o["allow-external"] && process.env.BRAID_ALLOW_EXTERNAL === "1")) throw new Error(`${provider.name} is external: it needs --allow-external and BRAID_ALLOW_EXTERNAL=1, which 0168/B sets after the user's answer`);
    let cases = loadSample(env, o);
    if (o.class) cases = cases.filter((c) => String(o.class).split(",").includes(c.class));
    if (o.limit) cases = cases.slice(0, Number(o.limit));
    fs.mkdirSync(o.out, { recursive: true });
    const names = localNames();
    const lines = [], sent = [];
    for (const c of cases) for (const level of levels) {
      const ctx = buildContext(c, level, env);
      const clean = scrub(ctx.text, { names });
      const send = { ...ctx, text: clean.text, _parts: ctx._parts.map((p) => ({ ...p, text: scrub(p.text, { names }).text })) };
      const t = await provider.decide(specOf(c.class), send, c);
      sent.push({ provider: provider.name, model: provider.model, external: provider.external, caseId: c.id, level, parts: ctx.parts.map((p) => p.id), tokens: send.tokens, redactions: clean.redactions });
      lines.push(JSON.stringify({
        caseId: c.id, class: c.class, request: c.request.code, level, provider: provider.name, model: provider.model, modelVersion: t.modelVersion,
        context: { tokens: ctx.tokens, parts: ctx.parts.map(({ id, provenance, date, tokens }) => ({ id, provenance, date, tokens })), missing: ctx.missing },
        contextComplete: ctx.complete, policyVersion: ctx.policyVersion, probs: t.probs, label: t.label,
        tokensIn: t.tokensIn, tokensOut: t.tokensOut, latencyMs: t.latencyMs, costUSD: t.costUSD,
        validated: c.validated.label, recorded: c.recorded.label, mandatory: c.mandatoryEscalation,
      }));
    }
    fs.writeFileSync(path.join(o.out, "records.jsonl"), lines.join("\n") + "\n");
    fs.writeFileSync(path.join(o.out, "sent-manifest.json"), JSON.stringify({ provider: provider.name, model: provider.model, external: provider.external, calls: sent.length, externalCalls: provider.external ? sent.length : 0, note: "per call: provider, model, case, level and the context parts; no text", sent }, null, 1) + "\n");
    console.log(`${lines.length} records, ${provider.external ? sent.length : 0} external calls -> ${o.out}`);
  } else if (cmd === "score") {
    const recs = fs.readFileSync(o._[0], "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const out = score(recs, { tau: Number(o.tau ?? 0.8) });
    if (o.out) fs.writeFileSync(o.out, JSON.stringify(out, null, 1) + "\n");
    console.table(out.rows.map(({ provider, level, class: cl, n, accuracyVsValidated, missedMandatory, mandatoryCases, unnecessaryEscalationRate, ece, coverage, accuracyWhenAuto, tokensIn, costUSD }) => ({ provider, level, class: cl, n, accuracyVsValidated, missedMandatory: `${missedMandatory}/${mandatoryCases}`, unnecessaryEscalationRate, ece, coverage, accuracyWhenAuto, tokensIn, costUSD })));
    console.table(out.stability);
  } else console.log(USAGE);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
