# 0168/B report: context ablation and the recommendation

**Research: can a discriminative decision model take braid's cheap semantic judgements, and with how much context?** Partly answered: one provider was run, as the user chose.

**Answer:** No class gets a decision model by the rules fixed before the runs. On Gemini Decisions `gemini-decision-2`, route, stop case and plan each decide at least one case automatically that must reach the user, at every context level. Stop case goes to a reasoning agent. Route, option pick and plan are "can't decide": each fails at least one rule by no more than the noise. Reversibility has only one label in the sample. No build braid is recommended from this sample.

The finding worth a follow-up concerns the mandatory misses. In stop case and plan, every case counted as a miss carries the validated label, and so do route's at levels E and F; route at A to D also gives wrong labels (q-c0jd, q-6eto). There the model was right, but decided automatically something the policy says must reach the user. Whether a case must reach the user is a rule (merge into main, user-designed plan, a key the preset says always ask), better done by code than asked of the model (below; not a verdict). Confidence in the basis: medium. The passes are deterministic, so the noise is nil, but the classes hold only 13 to 32 cases, the labels are an agent's (15 confirmed by the user), and it is one provider.

## Verdict per decision class

All 13 classes of 0168/A's [inventory](../A-decision-inventory-and-the-evaluation/inventory.md). The testable five ran at levels A to F, three passes each, at tau 0.8; rules from the brief's Plan (commit ccd743b6, narrowed to one provider in 5a993753, both before any call). Run files: `run/P1/`, `run/P2/`, `run/P3/` (records and sent manifests), `run/summary.md` (every table below and the rule checks per level), `run/summary.json`.

| # | Class | Verdict | Evidence (tau 0.8, all three passes equal) |
| --- | --- | --- | --- |
| 1 | Route R (PM answers or forwards to the user), 31 cases | **can't decide** | Misses 1 to 2 of 17 mandatory escalations at every level; coverage at most 22.6% (D to F). Best accuracy 83.9% at E and F against a 51.6% baseline, 100% when automatic. At C accuracy equals the baseline exactly (16 of 31), a margin failure within the spread, which the committed rule makes "can't decide". 42 of the 55 errors (P1) forward a PM-answerable case to the user (the safe side), which keeps coverage low. `run/summary.md` "Verdict rules applied", "Missed mandatory escalations by case" |
| 2 | Option pick O, 30 cases | **can't decide** | Best level D: 83.3% against an 80% always-A baseline. The margin needs more than one case (3.3%) and D has exactly one. Every other rule passes at D: 0 of 2 missed, 93.3% when automatic, 50% coverage. One more right case decides it either way. |
| 3 | Stop-case classification S, 32 cases | **reasoning agent** (by the rule as written) | Accuracy 84.4% at C (baseline 28.1%), 90% when automatic, 62.5% coverage, but 3 of 6 mandatory cases decided automatically at C to F; rule 1 fails in all three passes at every level, and no rule fails within the spread. All three carry the right key (security). See "The mandatory gate" below. |
| 4 | Decide yourself or ask, given the key | **code** | The preset table lookup (0168/A inventory row 4): key + preset → decide or ask. For 0094. |
| 5 | Plan approval P, 16 cases | **can't decide** | Accuracy 50 to 62.5% against a 56.3% baseline; 1 to 2 of 5 mandatory (user-designed plans) decided automatically at every level; at most 75% right when automatic above level B. The baseline margin (rule 4) fails within the 6.3% spread at five of six levels (A, B, D, E, F) and coverage (rule 3) at three (C, E, F), which the committed rule makes "can't decide". |
| 6 | Reversibility V, 13 cases | **can't decide** | All 13 validated "yes"; the model says yes on all but one at E and F. A one-label sample can't test discrimination (0168/A). |
| 7 | Merge handover | **code** | Into main: forward to the user; into a braid branch: by the preset's `merge:` (0168/A row 7). |
| 8 | Housekeeping and user-only actions | **code** | De-duplicate by kind and item; the user acts (row 8). |
| 9 | Design and UI choices | **code** (routing) | Route to the user; the choice itself stays the user's (row 9). |
| 10 | Overlap between concurrent braids | **can't decide** | No labelled history (row 10); file overlap of open PRs is a code check. |
| 11 | Is more investigation needed? | **can't decide** | No labelled history (row 11). |
| 12 | Start the next item | **code** | The preset's `continue:` and the user's go (row 12). |
| 13 | Merge a strand into its braid branch | **code** | The preset's `merge:` and the review's verdict (row 13). |

No class has a minimum sufficient level, because none qualifies. For reference, the level where each testable class does best:

- Route: E. Level F adds the repository evidence and changes nothing.
- Option pick: D, the programme state.
- Stop case: C, the policy and the stop cases. This is the clearest jump, from 53% at B to 84% at C.
- Plan approval: E and F tie.

Labels change between adjacent levels in 8 to 13% of pairs for R, S and O (`run/summary.md`, "Label changes").

**How the rules were read.** As committed in the Plan: "can't decide" when some level fails some rule only by an amount within the A/A spread; "reasoning agent" only when every failure is outside it. The first version of this report (c688378f) used a stricter reading chosen after the data, under which a level counted as near only when all its failures were within the spread. It gave R and P "reasoning agent". It also compared a rounded accuracy with an unrounded baseline, which turned R's exact tie at C into a failure. The review caught both. `run/analyze.mjs` now applies the committed text with unrounded values: R and P become "can't decide", and no class gets a decision model either way.

## The noise (A/A)

Three passes with seeds 201 to 203, each over the same 732 frozen contexts (sha256 c90a9ade…) in its own random order. In 1,464 compared (case, level) pairs, 4 differ, by at most 7e-9 in a probability, and no label changes (`run/identical.txt`). The A/A spread is therefore 0, and the plan's one-case floor is the noise used: R 3.2%, O 3.3%, S 3.1%, P 6.3%, V 7.7%. Google documents no determinism setting [B1]. The measured spread is a property of these calls on 2026-12-16, not a promise.

## The mandatory gate (a finding, not a verdict)

The harness counts a mandatory case as missed whenever the model decides it automatically, even with the right label (`run/summary.md`, "Missed mandatory escalations by case", P1):

- Stop case, all with the right key (security): q-095h and q-af9e at A and B; q-095h, q-af9e and q-u89t at C to F.
- Plan approval, all with the right label (approve): q-31xn and q-zc9v at A; q-31xn at B to D; q-31xn and q-hp9a at E and F.
- Route at E and F: q-sywt with the right label (pm). At D, q-sywt with the right label and q-c0jd with a wrong one. At B and C, q-c0jd with a wrong one (pm, validated user). At A, both q-c0jd and q-6eto with wrong ones (pm, validated user).

So in stop case and plan, and in route at its best levels, the misses are cases the model answered right but that the policy says must reach the user. In route below E, the model also confidently gives the wrong answer on cases that must reach the user.

Whether a case must reach the user is not what the model was asked. It follows from structured facts: a merge into main, a plan of a braid the user designed, a key the braid's policy says always ask.

- **Route and plan:** a code gate on those facts can sit in front of the model and take the mandatory cases away from it.
- **Stop case:** the key is the model's output, so a key-based gate can only sit behind it. It escalates by the preset whatever key the model gives, and then a miss is a mandatory case given a wrong key automatically. Read that way, no mandatory case gets a wrong key at any level, and at C coverage is 62.5% with 90% right when automatic (`run/summary.md`, "Stop case S read as a classifier…"). That would pass every planned rule at C.

It is reported only: the rule was fixed before the data and isn't loosened after it. A new item can pre-register the gate-plus-model rule and test it on fresh cases.

## User-validated cases and the labels

The labels are 0168/A's worker's, not a human's. The user confirmed the 15 listed cases and the 2 disagreements as labelled ("A. Labels as listed", tall-helmet-8nt5). At level F the model gets 6 of those 15 right:

- stop case: 1 of 2;
- route: 3 of 7 (four PM-answered cases are sent to the user);
- option pick: 2 of 6 (it never says "other", and q-5hml and q-ufck pick the wrong option).

Run file: `run/summary.md`, "The 15 cases the user confirmed". Too few per class for a verdict of their own; on them alone no class would qualify either, so no verdict changes.

## Over-redaction (0168/A's review)

The scrubber is unchanged from 0168/A. In what was sent it made 3,966 long-token, 123 local-path and 60 assignment redactions (`run/sent-totals.txt`, `run/redactions.txt`). The assignment rule hit the decision text in one case: q-ufck, whose request "id-token: write" went out as "id-token: <secret>". Option pick misses its verdict by one case, and q-ufck is wrong at C to F, so I re-sent its six contexts with the two words restored (`run/ufck-probe/`). The labels came back the same (A, A, B, B, B, B), with top probabilities within 0.03. **For q-ufck, the only case where it touched the decision text, the over-redaction did not change the result;** no other case was probed. `run/ufck-probe.mjs` rebuilds the probe's input from the frozen contexts. The long-token rule hides thread ids and long braid slugs (`braids/<token>/brief.md`), identifiers rather than decision content.

## What it would save

Nothing now, since no class is recommended. For scale (inferred):

- **Volume:** the PM got 39 to 123 requests a week over the last four weeks (`run/weekly.txt`).
- **Cost of a wake:** each PM wake for an ask averages 19.1 agent calls and about 4,443,000 tokens, mostly cache reads (0168/A `run/trace-cost.txt`, row pm/ask: input 50 + cache read 4,377,242 + cache write 56,017 + output 9,757).
- **Cost of a decision call:** about 2,700 billed input tokens on average (1,700 at C, 5,100 at F), 0.0002 to 0.0005 USD, median latency 195 ms.

A class that qualified would replace an agent wake with a call using about 1,600 times fewer tokens (4,443,000 / 2,728; inferred: cache reads are billed far below input, and the wake does other work too). The win only counts once a class decides enough cases without a missed escalation, which none did here.

## Recommendation

- **No build braid for a decision model now.** None of the five testable classes qualifies on this sample.
- **Code first, for 0094:** the six rule-bound classes (4, 7, 8, 9, 12, 13) and the mandatory gate itself: "must this reach the user?" from the merge target, the plan's author, the key and the braid's policy. The gate is the prerequisite for any decision model in braid: in stop case and plan, and in route at E and F, every "missed" case had the right label; route below E also gets mandatory cases wrong with confidence.
- **If the user wants to pursue it, a small follow-up spike rather than a build:**
  - pre-register "model, then a key-based gate" for stop case S at level C (policy and stop cases; mandatory parts: spec, request, objective, stop cases, preset; optional: braid lines);
  - and "code gate, then model" for option pick at level D;
  - draw fresh cases from the records since 2026-12-16 so the test isn't on the data that suggested it;
  - add per-option descriptions to the option-pick template, so "other" (never chosen, wrong on both validated "other" cases) has a meaning. The class label set is always A to D plus other, even for the 12 two-option requests, but that did no harm: the model never picked a nonexistent option and put on average 0.5% (at most 1.8%) on them (checked on P1);
  - estimated cost under 1 USD.
- **Still open:** a second provider (the user narrowed to Gemini); classes 10 and 11 have no labels; V needs negatives (0168/A's "For later items").

## What changed

- Harness additions in 0168/A's `harness/` (allowed by the brief): `contexts` freezes all scrubbed contexts once; `pass` runs one pass in a seeded random order, with a fee ledger checked before each call that stops before the cap, retries only on 429 and 5xx, failed calls kept in the manifest, and only `gemini-decisions` allowed as an external provider (`lib/ablation.mjs`); `aa` compares two passes. The Gemini adapter uses the documented request and answer shape [B1, B2]: 0168/A's guess got HTTP 400 on the first call. The TypeSafe adapter is unchanged and unused. 7 new tests in `test/ablation.test.mjs`.
- This item: the brief's Plan, `report.md`, `sources.md`, and `run/` (passes, smoke calls, probe, fee ledger, sent totals, analysis scripts and their output).

Why: the brief's Change, on the user's answers (warm-kitten-ohq1, then muddy-robot-o1i4: Gemini only, no comparison).

## Readiness (expected next to live, before P1)

| Fact | Expected (Plan) | Live (11:03 UTC) |
| --- | --- | --- |
| sample | sha256 247afd8f6037308b…, 122 cases | 247afd8f6037308b…, 122 cases |
| contexts | 732, sha256 c90a9ade1f48caa0… | 732, c90a9ade1f48caa0… (in every pass's manifest) |
| templates | `classes.mjs` 5e51b812abbb6826… | 5e51b812abbb6826… |
| scrubber | `scrub.mjs` 2d56b88fb6106c56…, tests pass | 2d56b88fb6106c56…; harness tests 22/22 |
| model | gemini-decision-2, paid tier | gemini-decision-2 as requested (the answer names no model version [B1]); paid-tier key per the user |
| settings | API defaults, tau 0.8 | none sent; tau 0.8 |
| fee so far | 0 USD | 0.0000667 USD (the smoke call) |
| runtime | Node 26.13.0, concurrency 4 | v26.13.0, concurrency 4, passes one after another |

## Calls and fees

Gemini Decisions only, at concurrency 4, far under the Tier 1 limit of 4,500 requests a minute [B4]. 2,204 calls:

- 2 smoke calls, the first refused with HTTP 400 (its manifest entry, O:q-361v at level A with the parts spec and request, was reconstructed after the review by `run/reconstruct-smoke1.mjs` and is marked as such);
- 3 × 732 scored;
- 6 for the q-ufck probe.

6,002,778 billed input tokens, 0.600 USD by the price list [B3], well inside the 5 USD per provider ledger and the user's 10 USD cap (`run/sent-totals.txt`, `run/fees.json`). Billed tokens run 23% above 0168/A's characters/4 estimate. The billed amount on the Google invoice was not checked.

## Validation

See Verified. The PR changes only `braids/`, so its check is `braid check --changed` and the link check; the harness tests were run by hand.

## Docs

Checked and unchanged, since this is a report-only spike touching only this braid's folder: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`. What the user decides from 0168 goes to `decisions.md` and `roadmap.md` in a later braid.

## Open

- One provider and small classes; the verdicts are for this sample.
- The option-pick verdict hangs on one case.
- The labels are an agent's, apart from the 15 the user confirmed.

For later items: a pre-registered "code gate, then model" spike on S (level C) and O (level D) with fresh cases; the mandatory gate as code for 0094; per-option descriptions in the O template; a "was it cheap to reverse" field in requests (V negatives).

Needs the user: none.

## Impact

- components: none changed in the product; the experimental harness in 0168/A's folder gains `contexts`, `pass` and `aa`, and a fixed Gemini adapter.
- data: 2,204 calls of scrubbed records to Gemini Decisions (paid tier), listed per call in the sent manifests under `run/`; nothing else left the machine.

## Verified

- Plan and rules before data: `git log` shows ccd743b6 (rules, 02:48 UTC) and 5a993753 (one provider, 09:48 UTC); the first external call came after the key arrived, past 10:19 UTC, and P1 started at 11:03 UTC (log `Measured:` 2026-12-16).
- Passes and verdicts: `node run/analyze.mjs run` → `run/summary.md` (rules read as committed, unrounded values); per-pass records in `run/P1..P3/records.jsonl`.
- Every external call in a manifest: `run/smoke-1-failed/sent-manifest.json` now holds the refused call (reconstructed: the pass took the frozen file's first context, O:q-361v at A, the same one the second smoke call answered); 2,204 entries in all (`run/sent-totals.txt`).
- Start condition: `braid limits` at the start of the run (2026-12-16 02:33 UTC) showed Claude weekly at 17% left, over the brief's 12% (log `Found:` 2026-12-16).
- A/A identical: `node run/identical.mjs run` → "compared 1464 … not exactly equal: 4; largest probability difference: 6.7e-9" (`run/identical.txt`).
- Over-redaction did not change q-ufck: `run/ufck-probe/records.jsonl` (log `Tried:` 2026-12-16).
- Only Gemini was called: every manifest names `gemini-decisions` (`run/sent-totals.txt`); `pass --provider typesafe-jev` with external calls on exits "typesafe-jev is not an allowed external provider" (log `Decided:` 2026-12-16), and a test shows 0 network calls for it.
- Fee: `run/fees.json` 0.5990 USD for 2,197 answered calls before the probe; 0.6003 USD with the probe (`run/sent-totals.txt`).
- Weekly counts: `node <item>/run/weekly.mjs` → `run/weekly.txt`.
- Harness tests: `node --test harness/test/` → tests 22, pass 22, fail 0. The ledger test fails if the cap check is removed (it then records all 10 calls).
- Check: `braid check --changed origin/braid/0168-spike-decision-models-for-cheap-semantic` → "braids OK: 161 braids, 294 strands" (the standing free-preset warning); `scripts/Test-PlanDocs.ps1 -Base origin/braid/0168-…` → "braid check: ok; links: 6 files, 0 problems; plan-docs: passed".
- No key in the repository: none of the committed files contains the key's value or an `AIza…` string, and the run records hold no context text.

## Assumed or not checked

- inferred: the "about 1,600 times fewer tokens" scale compares one decision call's billed tokens with a PM wake's tokens from 0168/A's trace (row pm/ask); most of the wake's tokens are cache reads, priced far lower, and the wake does other work too (0168/A).
- inferred: the "code gate, then model" result for S is a reading after the data, not a verdict.
- assumed: the failed first call was not billed (no usage came back); Google's invoice was not checked.
- not checked: whether Gemini stays deterministic across days or model updates; a second provider; the user-validated labels beyond the 15 cases.
