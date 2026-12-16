---
id: '0168'
title: "Spike: decision models for cheap semantic judgements"
status: In Progress
labels: ["kind:spike", "tier:M", "experiment"]
dependencies: []
related: ['0162', '0094']
delivery: epic
autonomy: free
---
## Goal

A spike, report only: can discriminative decision models take braid's cheap semantic judgements (stop cases, who answers a request, reversibility and scope, overlap between braids, picking a request's option, whether more investigation is needed) without waking a reasoning agent? The report says which decision classes, if any, deserve a build braid, with the minimum sufficient context per class, measured on braid's own history; and which inventoried decisions are better done by code than by any model. For the user, as CTO of programme pm/autonomous-dev-machine, to decide whether System 1 decision models get built.

Programme pm/autonomous-dev-machine, row P71 (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user's idea, in full and verbatim: [background.md](background.md).

Expected size: two strands, about two days of work; the harness about 800 to 1200 lines of plain Node.js in the strand folder, the rest reports.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Strands

- **0168/A Decision inventory and the evaluation harness** (task, M, Sonnet): the inventory of decisions and their labelled history, the provider check, a hand-validated sample, and a standalone offline CLI with a provider abstraction, a context builder (A to F, rebuilt as at decision time) and a fake provider. Sends nothing to an external provider. Ends with a proposal for 0168/B: providers, models, budget, keys.
- **0168/B Context ablation and the recommendation** (spike, M, Opus): after the PM's (or the user's) answer on the proposal and the keys, runs the A to F ablation across the chosen providers on the validated sample and writes the recommendation.

No docs strand: the spike changes no product behaviour and no doc from `docs` in BRAID.md; what the user decides from its report goes to `docs/decisions.md` and `docs/roadmap.md` in a later braid (spike output is a report). Each strand's docs box says so.

## Already decided
- **The PM's binding notes on the plan** (request happy-forest-r5nk, 2026-12-16, A. Approve): (1) the sample's labels are the worker's, not a human's: both strands' reports say so; at 0168/A's end its disagreements and about 15 representative cases go to one decision request to the PM, so the user can validate them before 0168/B's verdict counts. (2) 0168/A's provider proposal (providers, models, fee cap, keys) is outward and costs money: it goes to the user, not decided by the PM. (3) Usage: 0168/B starts only after the Claude weekly reset (2026-12-17 07:00), unless `braid limits` shows over 12% left then.

- **Runs now, beside 0162** (the user, 2026-12-16, request thirsty-castle-icrn, "B. Spike now, beside 0162").
- **What may be sent to an external model provider** (the user, 2026-12-16, request yellow-lemon-jdfg: "B. Also threads and diffs"): the offline evaluation may send the public records (requests with their answers and reasons, briefs, logs, reports) and also agent thread messages and PR diffs to the external providers it evaluates. Still binding, from the PM's relay: send no secrets, credentials or tokens (scrub them; a thread can contain pasted output); use the providers' API terms or settings that don't train on the data where such a setting exists; record in the report what was sent and to whom (a sent manifest: per call the provider, model, item ids and context parts, not the text).
- **No behaviour change.** No orchestration, board, queue, request-state, skill, `AGENTS.md`, `BRAID.md` or `src/` change; no new state kinds; no new dependency in `package.json`. The harness is experimental and apart from the product: it lives in 0168/A's folder, is not in `package.json` or `dist/`, and only reads braid's records (the user's idea: external transmission opt-in, nothing changes until results justify it; the programme rule of 2026-11-22: "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests").
- **Subagents start from their brief only** (programme rule, the user, 2026-11-26): no parent context is passed to workers, researchers or reviewers.
- **Credentials** (API keys) come only through the host's secret mechanism, asked from the user through the PM; never in chat, files, commits or logs.
- **Usage.** Claude weekly was at 19% left on 2026-12-16 (reset 2026-12-17 07:00) and the board holds at 4%: Sonnet for 0168/A, Opus only for 0168/B (the spike); reviews as the programme runs them. inferred: about 6 to 10% of a weekly window in all (one Sonnet worker day, one Opus spike day, two reviews), plus the external providers' fees, capped in 0168/B's proposal.
- Related to 0162 (States and lanes say what moves without you, on `braid/0162-states-and-lanes-say-what-moves-without`): 0162 changes the board, the queue and the request states; this spike only reads request records and their format, as they are on `braid-requests` and `main`, and changes none of them. No order between them.
- Related to 0094 (Repeated agent steps done by code, an outline) and inbox idea 2026-12-04-p0lt (ceremonies as commands, a cheap model only where judgement is needed): code first. The report names, per inventoried decision, whether code, a decision model or a reasoning agent should take it; candidates for code go to 0094's owner as follow-ups, not built here.
- The provider names in the idea ("TypeSafe Jev", "Gemini Decisions") are unconfirmed: the PM couldn't confirm either. 0168/A checks them; one that doesn't exist is said so, with the nearest real ones proposed.

## Out of scope

- Shadow mode against live orchestration events, any integration into braid, any change to how agents decide today.
- Semantic or agentic RAG beyond deterministic retrieval, unless 0168/B measures that deterministic retrieval fails a class (then it is a finding, not a build).
- Fine-tuning or training a model.

## Completion

- [ ] The report says, per inventoried decision class, one of: code, a decision model, or a reasoning agent, with the evidence; for each class recommended for a decision model, the minimum sufficient context level (A to F) measured, and whether it deserves a build braid
  Proof: 0168/B's report.md with the table, each row citing its run files; the coordinator checks every class from 0168/A's inventory appears.
- [ ] Every external call is in a sent manifest, and no secret left the machine
  Proof: the sent manifest in 0168/B's `run/`; the scrubber's test on planted fake secrets (0168/A) passes; the manifest names only providers the user's answer allows.
- [ ] No product behaviour changed
  Proof: the final PR's diff touches only `braids/`.
