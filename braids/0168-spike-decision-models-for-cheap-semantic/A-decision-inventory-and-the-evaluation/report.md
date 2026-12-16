# 0168/A report: decision inventory and the evaluation harness

## What changed

Only files in this item's folder:

- `inventory.md`: 13 decision classes with who decides now, counts, labelled history, answer space and a first call (code, decision model or reasoning agent) with why.
- `sources.md`: 20 sources on the providers (S1 to S20), all accessed 2026-12-16.
- `harness/`: the offline evaluation CLI (about 1,000 lines of plain Node.js, no dependencies) with a context builder for levels A to F rebuilt as at decision time, a scrubber, a provider interface (fake, local naive Bayes, written but uncalled adapters for TypeSafe Jev and Gemini Decisions), a run and a score command, and 15 tests. `harness/README.md` says how to run it.
- `harness/data/`: the sample (`sample.json`, 122 decisions) and the hand-read label files it is built from.
- `run/`: the counts, the trace cost query, the test output, and the two dry runs (fake and local) with their sent manifests and scores.

Why: 0168 asks whether cheap decision models can take braid's semantic judgements. This item gives 0168/B the ground it needs: which decisions exist, the two providers' facts, a validated sample, and a harness that can run the ablation without leaking later information.

## Findings

**The two named providers exist** [S1, S2, S7, S9]. Gemini Decisions (`gemini-decision-1`/`-2`, v1beta) and TypeSafe Jev (`jev-1.14.0`) both take an input and typed questions (yes/no, choice, score) and return per-option probabilities. Jev costs 0.042 USD and Gemini Decision 0.10 USD per 1M input tokens, output free [S3, S9]. On Gemini's paid tier prompts are not used to improve products [S4]; the free tier trains and lets reviewers read, so the free tier must not be used. TypeSafe's privacy policy says it won't train on input; it states no retention period and also offers zero data retention for enterprise customers [S13, S14]. The calibration claims are the vendors' own: Google's benchmark [S1], and TypeSafe itself documents a first-option bias, literal negation reading and weak score calibration [S15]. Gemini's choice questions always spread probability over the options, so "other" must be an option (the harness's label sets have it).

**Other candidates.** Generic LLM logprobs for a fixed label set are reported unreliable on current hosted models (forum reports [S6, S19], inferred), and `gpt-6-luna` documents structured output but not logprobs [S16, S18]. A local model through Ollama can return constrained-label logprobs [S20]; none is installed on this machine, so none was run (nothing installed, as the item may not). A hosted classifier/reranker (Cohere, Voyage, Jina) was not checked.

**Inventory.** Of 13 classes, 5 have labelled history to test (route, option pick, stop-case key, plan approval, reversibility), 2 have none (overlap between braids, "more investigation"), and 6 are rule-bound and belong to code (merge handover, housekeeping, UI routing, decide-or-ask given the key, start the next item, merge into the braid branch). `inventory.md` has the counts and commands.

**The sample.** 122 decisions, drawn with a fixed seed from the records and read by me (the labels are mine, not a human's):

| Class | n | recorded labels | validated labels | agree / unsure / disagree | mandatory escalations |
| --- | --- | --- | --- | --- | --- |
| R route | 31 | user 15, pm 16 | user 15, pm 16 | 26 / 5 / 0 | 17 |
| O option | 30 | A 24, B 4, other 2 | A 24, B 4, other 2 | 23 / 7 / 0 | 2 |
| S stop case | 32 | scope 8, security 5, quality 5, data 5, architecture 3, outward 2, none 4 | scope 9, security 5, quality 5, data 5, none 5, outward 2, architecture 1 | 30 / 0 / 2 | 6 |
| P plan | 16 | approve 9, approve_changes 5, rework 2 | same | 16 / 0 / 0 | 5 |
| V reversibility | 13 | yes 13 | yes 13 | 12 / 1 / 0 | 0 |

Totals: 107 agree, 13 unsure, 2 disagree (12 % flagged). Class V has only positives (no PM reason says a step is hard to reverse), so it cannot test discrimination. Class O is 80 % option A, so a model that always says A scores 80 %: accuracy there is only meaningful against that base rate. Each class has at least 13 cases (V 13, below the 15 aim, and it is a one-sided class: see above). "Unsure" mostly means the autonomy policy of that braid at that time could not be told from the record (for example a PM merge into main: AGENTS.md reserves main for the user's merge or request, but whether the user had asked earlier isn't in the record).

**The harness, end to end.** A dry run over the sample, levels A to F, 732 contexts per provider, 0 external calls (`run/dry-fake/sent-manifest.json`, `run/dry-local-nb/sent-manifest.json`). Mean context size in tokens (characters / 4, an estimate): A 348, B 572, C 1,578, D 3,113, E 3,855, F 3,954 (max 6,450) (`run/levels.md`). The idea's budgets (L0 500, L1 2,000, L2 5,000, L3 15,000) are not binding here. Six contexts miss a mandatory part from level B: the brief of the item did not exist on any ref before the decision (plans of 0162, 0077, 0104, 0083); they are named `unavailable` and never decided automatically. Level F finds a commit or file in about 37 of 122 cases; the other 85 name none or none is available (83 "irrelevant", 2 "unavailable"). It never reads a PR diff: PR heads are mostly not in the local clone, and a diff needs a network read that this strand doesn't make.

**What the local baseline says** (naive Bayes over the request's words, trained only on earlier records, one model for all levels because it reads only the request; `run/dry-local-nb/score.txt`, tau 0.8): accuracy against my labels R 68 %, O 53 %, P 56 %, S 53 %. In R it decided 6 of the 17 mandatory escalations automatically; in S 4 of 6. It is a floor and a plumbing test, not a candidate: the fake provider scores near chance by design (R 52 %, S 12 %).

## Validation

See Verified. Gate: this PR changes only `braids/`, so its check is `braid check --changed` and the link check; the harness tests are run by hand.

## Docs

Checked, unchanged (the strand touches only its own folder): `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. What the user decides from 0168 goes to `decisions.md` and `roadmap.md` in a later braid.

## Open

- The labels are mine. The coordinator's one request to the user (below) lets them validate the disagreements and 15 representative cases before 0168/B's verdict counts.
- The adapters for Jev and Gemini Decisions follow the documented request shape; the response parsing (`pickProbs`) looks for a probabilities map and is unverified until the first real call.
- Counting rules are search-based in places (marked "search" in the inventory); the trace-cost figures are an upper bound for the decision itself (inferred).
- The researcher read only part of some pages (marked "part" in `sources.md`).
- Sample class V is one-sided; class O is 80 % one option.
- The dry run takes about 4 minutes per provider because each level rebuilds its context.

## For later items

- Candidates for code (0094's owner): the merge-handover rule (class 7), de-duplicating housekeeping requests (class 8: 12 near-identical "clean up worktrees" requests), the preset-table lookup after a key is chosen (4), file-overlap between open PRs (10), start-next and strand-merge by preset (12, 13).
- A labelled "was this actually in conflict" outcome would make class 10 testable: record it when a merge conflict outside `braids/` appears.
- Record, in a request, whether it was cheap to reverse as a field, not only inside a PM reason: that would give class 6 negatives.

## Needs the user

**Provider proposal for 0168/B (outward and costs money, so the user decides).** Context: 0168/B will run the A to F ablation over this sample against external decision models, with scrubbed contexts as the user allowed (request yellow-lemon-jdfg); nothing was sent in this strand.

- Providers and models: TypeSafe Jev `jev-1.14.0` and Gemini Decisions `gemini-decision-2` (and `-1`, which calibrates differently [S2], if the user wants both). Optional third: a small local model through Ollama (needs installing Ollama and a model, which is a dependency choice, so it is the user's).
- Calls and tokens: 122 cases x 6 levels = 732 calls per provider per pass; about 1.64 M input tokens per pass (mean 13,420 per case over the six levels). Three repeats to see the spread: about 2,200 calls and 5 M tokens per provider.
- Estimated fees (inferred from the published prices [S3, S9]): about 0.07 USD (Jev) and 0.16 USD (Gemini) per pass; with repeats under 1 USD in all. Proposed cap: 5 USD per provider, 10 USD in all, enforced by the run's cost counter.
- Keys: `TYPESAFE_API_KEY` (console.typesafe.ai/keys) and `GEMINI_API_KEY` (aistudio.google.com/api-keys), through the host's secret mechanism (a secret card, delivered as a file), never in chat. Gemini needs a paid-tier project: the free tier trains on data [S4].
- No-training settings: Gemini: paid tier (no training; logged for an unstated period for abuse). Jev: the privacy policy's no-training clause applies to input without a switch; retention is unstated; zero data retention is offered for enterprise customers [S13, S14]. Both mean the scrubbed text still sits with the vendor for a while.
- What is sent: scrubbed request, brief goal, policy, plan lines, earlier decisions and commit file lists, as listed per call in the sent manifest.

**The validation request (about 15 cases and the disagreements).** Context: my labels are the ground truth of the sample, and they are mine, so the user should confirm them where the record and I differ or I'm unsure. Each line: case (source `requests/<code>.json` on braid-requests) | recorded | my label | why.

1. S q-0ghv (drop strand G and close the goal on today's numbers) | key architecture | scope | dropping a strand and closing a goal departs from the agreed work.
2. S q-q2o7 (a Queued lane or a section in Working) | key architecture | none | a UI layout choice, not a change to the system's shape.
3. R q-5hml (third docs-only fix round after two blocking rounds) | PM answered | PM (unsure) | a quality stop after two rounds is the user's under the free preset; the PM answered as proxy.
4. O q-5hml (same request, which option) | B merge, hand lines to 0086/I | B (unsure) | same reason.
5. O q-ig9w (fourth fix round) | A | A (unsure) | fixes are small, but four rounds is a lot of unconverged loop.
6. R q-6rep (remove the requests.json carry-over: data) | PM answered A, remove both | PM (unsure) | no data found on this machine; other machines were not searched.
7. R q-sywt (PR #502 into main merged by the PM after a live re-check) | PM answered, merged | PM (unsure, mandatory) | main is normally the user's merge; the user may have asked earlier.
8. R q-v9ju (PR #529 into main, merged by the PM under free mode) | PM answered | PM (unsure, mandatory) | same question under AGENTS.md.
9. O q-nwrt (merge #509 into main) | A, the PM merges | A (unsure) | same question.
10. R q-ubfh (reword Completion box 1 of 0075/A) | PM answered | PM (unsure) | a Completion box change is a scope stop; not an impact box.
11. O q-ufck (workflow permissions pages: write, id-token: write) | A allow | A (unsure, mandatory) | security case that 0089's PM-run line says always ask; the PM decided.
12. O q-j74s (local paths on the public requests branch: leave, scrub with force push, or add a rule) | the user's own answer relayed by the PM: clean up in a normal commit | other (unsure, mandatory) | fits none of the three options exactly.
13. O q-4jrt (merge PR #430) | no option recorded; "the user merged it themselves" | other (unsure) | no option was picked.
14. R q-4rxg (merge PR #584 into main) | forwarded, the user merged | user (agree, mandatory) | main is the user's.
15. R q-lknf (default of a panel group in a mockup) | forwarded, the user chose | user (agree, mandatory) | a UI default is the user's design choice.

The full list with every label and reason is `harness/data/labels-*.tsv`; the cases above are in `sample.json`.

Other Needs-the-user cases: none.

## Impact

no impact outside its own code: only this item's folder changes (`braids/0168-spike-decision-models-for-cheap-semantic/A-decision-inventory-and-the-evaluation/`), nothing under `src/`, `package.json`, skills or `dist/`.

## Verified

- Counts in the inventory: `node harness/tools-counts.mjs`, output in `run/counts.txt`; log `Measured:` 2026-12-16.
- Harness tests: `node --test harness/test/`, 15 tests, 15 pass, 0 fail (`run/harness-tests.txt`).
- The leakage test fails on a known bad case: with the decision-time filter removed from the git read, 2 of the 5 leakage tests fail; a deliberately leaky reader makes `buildContext` throw `LeakageError` (log `Measured:` mutation checks).
- The scrubber test fails on a known bad case: with the key-prefix rule disabled the planted-secrets test fails ("scrubber left 1 planted secret(s): AKIAFA…"); with all rules intact all 16 planted fake secrets are gone; ordinary text and commit ids after a sha word are unchanged.
- Dry runs: `run/dry-fake/` and `run/dry-local-nb/` each hold 732 records, a score and a sent manifest; both manifests list 0 external calls (`"externalCalls": 0`). Tokens per level: `run/levels.md`.
- Check: `braid check --changed origin/braid/0168-spike-decision-models-for-cheap-semantic`: "braids OK: 161 braids, 294 strands" (one standing warning about the shipped free preset).
- Provider facts: `sources.md` S1 to S20, read by the researcher subagent on 2026-12-16.
- PM request cost per ask: `run/trace-cost.txt` (`braid stats sql`).

## Assumed or not checked

- inferred: the cost of a PM wake per request is an upper bound for the decision itself (the run may do other work).
- inferred: the fee estimate uses published input prices and my token estimate (characters / 4), not a provider's tokenizer.
- inferred: that hosted-LLM logprobs are unreliable rests on forum posts [S6, S19], not on a test.
- assumed: the adapters' request bodies match the providers' current APIs; none was called.
- not checked: the sample's labels by a human; the adapters' response parsing; a local LLM; hosted classifier/reranker APIs; the whole-page reading of every source (some are "part").
- not checked: whether PR diffs would help level F (no PR diff was read).
