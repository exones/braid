---
id: '0090'
title: "Agents keep a running log and back their claims"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: []
delivery: epic
autonomy: free
related: ['0091']
---

## Goal

Programme pm/autonomous-dev-machine, row P41, from the user (2026-11-30). Skill text only: every braid agent backs a claim about state with evidence, every Completion box says how it will be proved, and the log keeps the breadcrumbs (plans, results, dead ends, causes) instead of a short recap of what worked.

Two problems, one story (the user: "each of them could be braided without strands ... It will be easier for me to review"):

1. **Claims that are assumptions.** The user: "many times I saw agents claim something and then after further investigation ... it appears to be just assumption", for example a test Mongo claimed on disk that ran in memory. "This evidence block has to be quite close to the beginning because it's one of the cornerstones of our development."
2. **Logs lose the breadcrumbs.** "almost no one writes to the files called log ... some path leads to nowhere." 124 of 313 agento logs have 3 lines or fewer; the skills only say "Log decisions and findings with the commit they explain".

The research is done: [background.md](background.md) holds the rule drafts the user saw and liked, the examples and counter-examples, the evidence (everix's SFIL v5 slips, everix initiatives, outside research) and where each line goes. Use it; no new research. Closes inbox ideas 2026-11-18-bvcs (workers say how they verified) and 2026-11-19-ha6j (the report says where the proof is); 2026-11-19-q6jw (an evidence folder with manifests) stays with P12.

Expected size: about 150 to 250 lines in 10 to 12 files.

## Start here

- [background.md](background.md): sections 1 to 4 in full. Its quoted drafts are the wording to start from; its section 4 says where each line goes.
- `.agents/skills/braid-worker/SKILL.md`: "Work" (the log line), "Deliver" (report.md), "Habits" (checkpoint).
- `.agents/skills/braid/assets/brief.md`: the Completion section, the log example under "Work on it", the `report.md` template.
- `.agents/skills/braid/SKILL.md`: "Plan" step 5 (drafting briefs) and step 6 (what the plan request shows), "Accept and hand over".
- `.agents/skills/braid/references/workflow.md` ("Checks and reports"), `.agents/skills/braid/references/stop-cases.md` ("Who records what": the `Decided:` format).
- `.agents/skills/braid-reviewer/SKILL.md`, `.agents/skills/braid-researcher/SKILL.md`, `.agents/skills/braid-pm/SKILL.md` (its live check).
- `src/commands/done.ts` (`openBoxes`): how `braid accept` reads Completion boxes, so the proof line doesn't count as a box.
- `braids/0091-checks-in-code-for-logs-and-evidence/brief.md`: what the follow-up will check by code, using the markers below.

## Change

- **The evidence rule** (background.md section 3, the four quoted paragraphs, as drafted): among the first rules of `braid-worker`'s "Work", before the log rule; in the braid skill's "Plan" step 5, as "done and its proof designed at planning" (background.md "Done and its proof, designed at planning"); and at the top of the brief template's Completion section. Not at the end with the log details.
- **Done and its proof, proportionate.** Every Completion box of a braid and a strand carries a proof line (markers below). For simple code it is one line ("the gate and the non-regression tests pass; new test X fails before the change and passes after"), with no readiness table. The full proof design is only for comparisons and measurements (what is held equal: data and size, starting state, machine and storage, build settings and limits, number of runs with the spread; what is measured and how), claims about a setup or environment, spikes (the question, the candidates, the deciding finding) and behaviour the gate can't show (which run on which setup shows it, and the known bad case it would catch). The coordinator writes the proof lines at planning and the plan request shows them; the worker follows them, and changing one is a plan change logged with `Decided:`.
- **The readiness table** before each run or experiment (not each test run): expected next to live (storage and mounts, limits, versions or digests, indexes, data freshness, build sha), in the log with the `Plan:` entry; both sides of a comparison carry the same fingerprint, or no verdict.
- **The log rule** (background.md section 1, quoted, with the stand-up framing): the labels `Plan:`, `Measured:`, `Tried:`, `Found:`, `Fixed:`, `Decided:` and `checkpoint`; one event per entry, one short paragraph at most; the never-log list. Replaces "Log decisions and findings with the commit they explain" in `braid-worker`; "history goes in your log" points to it. Two or three short examples from background.md may go in, not the whole list.
- **Committing the log** (background.md section 2): written as it happens (`braid log` stages, never commits), committed with the next real commit; committed alone and locally (no push, no CI run) before a command that discards changes (`reset --hard`, `stash`, `checkout --`, a branch switch), at a checkpoint, or about an hour after the last commit; pushed with the next real push or at a natural boundary. Experiment and measurement scripts go in the item's `run/` folder; experiments run in a separate checkout, never the one holding the log.
- **The report's two sections** (markers below), in the `report.md` template and in `braid-worker`'s "Deliver"; a spike's report adds them to the braid-researcher Report shape.
- **By stage** (background.md "By stage"), one or two lines each where the role already is:
  - `braid-reviewer`: re-run at least one Verified claim; treat anything Assumed as open; check the evidence against the box's proof line, not just that it exists; Blocking: a setup or perf claim without a fingerprint, a perf or spike PR whose log lacks the tried paths and numbers.
  - The braid skill, "Accept and hand over": every Verified claim points to a log line, a `run/` file or a check; Assumed items become asks or leftovers.
  - `workflow.md`: the coordinator's own log entries follow the same rule (holds, resumes and relayed messages as one line each; no pasted standing rules, ids or addresses).
  - `braid-researcher`: keeps its measured/read/inferred/assumed labels; a spike's search log and dead ends go in the item's log too, not only in the final message.
  - `braid-pm`: the live check re-runs a Verified claim independently; the PM's own claims follow the evidence rule.
- `stop-cases.md`: the `Decided: <what>, because <why>, instead of <alternative>` format stays; the log rule names it.
- Docs (`docs.update: both`): `docs/braids-format.md` (the proof line, the two report headings, the item's `run/` folder), `docs/decisions.md` (a new decision: evidence and proof at planning, the log rule, and why the markers are exact), and any other doc from `BRAID.md` `docs` that the change makes untrue (README or getting-started if they describe the report or the log).

### The markers (0091 checks these by code)

Exact text, said plainly in the brief template, `braid-worker` and `docs/braids-format.md`:

- **Proof line.** Every box under `## Completion` (a line `- [ ] ` or `- [x] `) is followed directly by a line indented two spaces that starts with `Proof:`, then the proof in plain words. A full proof design continues on further lines indented two spaces (for example `  - held equal: ...`). The proof line is not a checkbox, so `braid accept` and the board keep counting boxes as before; lines of a proof design are never checkboxes either (`openBoxes` counts `- [ ]` at any indent). Example:

  ```markdown
  - [ ] The gate command from BRAID.md passes
    Proof: the gate's output in report.md's Verified section, with the test counts.
  ```

- **Report sections.** `report.md` has a level-two heading `## Verified` and a level-two heading `## Assumed or not checked`, exactly so. Each Verified entry is a bullet `- <claim>: <where the proof is>` (a log entry by its label and date, a file under the item's `run/` folder, a CI check, or a command and its output). `## Assumed or not checked` holds a bullet per claim not measured (`assumed:` or `inferred:` with why), or the single line `none`.

## Already decided

- One story, one worker, one PR into `main`; no strands (the user). It changes `.agents/skills/`, so under AGENTS.md the user merges it, after the PM's live check.
- Keep it lean: reuse background.md's drafts; settle wording in one review round where possible. The user saw and liked the drafts: change wording only to fit the skills' style or length, not the rules.
- Placement: the evidence rule comes first (worker "Work", coordinator "Plan" step 5, top of the template's Completion), the log details after it.
- Proportionate (the user): "If it's simple code and the proof is just non-regression passing, that's fine." No manifests, no evidence folder, no readiness table for ordinary test runs.
- The markers above are fixed for 0091. A wording change to them is a plan change: ask the coordinator.
- Briefs and reports written before this change are not edited to add proof lines or sections; 0091 decides how old items are treated.
- Related to 0091 (Checks in code for logs and evidence, Outline on `main`): 0091 adds `braid check` and `braid accept` checks for the markers this braid defines; 0090 merges first, then the PM launches 0091.
- 0086 and 0089 (held) touch board code, not skills; no overlap expected.

## Out of scope

- Any code change (the checks are 0091), any new `braid` command or flag.
- The evidence folder with manifests (idea 2026-11-19-q6jw, stays with P12).
- `BRAID.md`, `AGENTS.md`, `CLAUDE.md`.
- Editing past briefs, reports or logs.

## Failure modes and regression tests

- A proof line that `braid accept` or the board reads as an unticked box would block every acceptance: the `Proof:` line is a plain indented line, not `- [ ]`. Check with a brief that has boxes and proof lines: `braid check` passes and the Completion counting (`src/commands/done.ts`) sees only the boxes; add a unit test for that if none covers indented non-checkbox lines.
- Skill text that grows long hides the rule: keep each skill's addition short; the evidence rule leads, the log details follow.
- The commit rule must never push a log commit on its own to a PR branch (each push reruns CI).

## Plan

1. `braid-worker`: the evidence rule as the first "Work" bullets (background.md section 3, as drafted), then the log rule replacing "Log decisions and findings…" (section 1, two examples), the commit rule (section 2), the proof line followed, the readiness table; "Deliver" step 0 adds the two report sections with the exact markers; the follow-ups' "history goes in your log" points to the log rule.
2. Brief template: the evidence rule and the proof-line marker at the top of Completion, a `Proof:` line under each template box; the log example as one labelled entry; `report.md` gets `## Verified` and `## Assumed or not checked`.
3. braid skill: "Plan" step 5 gets done and its proof designed at planning, step 6's plan request shows the proof lines; "Accept and hand over" step 4 maps Verified claims and turns Assumed items into asks or leftovers.
4. One or two lines each: reviewer, workflow ("Checks and reports": coordinator log entries), researcher (labels kept, search log in the item's log), PM live check, stop-cases (the log rule names the `Decided:` format).
5. Docs: `docs/braids-format.md` (proof line, report headings, `run/`, the log labels), a `D0090.1` row in `docs/decisions.md` with its history line; README and getting-started checked.
6. A unit test in `test/done.test.ts`: indented `Proof:` lines are not counted by `openBoxes`. Then `braid check`, the gate, report.md with both sections.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

Every box carries its proof line (this brief follows its own rule). This is skill and docs text, so the proof is mostly the diff read against this brief, plus the gate.

- [x] The evidence rule (claims measured or marked `assumed:`/`inferred:`, measured beats inferred, the readiness table before proving, measuring or comparing, a check can be wrong too) is among the first rules of `braid-worker`'s "Work", in the braid skill's "Plan" step 5 with done and its proof designed at planning, and at the top of the brief template's Completion section
  Proof: report.md's Verified section names each file and section with the rule's first words; the reviewer reads them in the diff.
- [x] The proof line and the two report headings are written exactly as "The markers" above, in the brief template, `braid-worker` and `docs/braids-format.md`, with the proportionate rule (one line for simple code; the full design only for comparisons, measurements, setup claims, spikes and what the gate can't show)
  Proof: `rg -n "Proof:|## Verified|## Assumed or not checked"` over those three files, its output in the log under `Measured:`.
- [x] A brief with proof lines passes `braid check`, and Completion counting sees only the `- [ ]`/`- [x]` lines
  Proof: `braid check` on this braid's own brief (which has proof lines) prints `braids OK`; a unit test (new, or an existing one named in the report) shows the indented `Proof:` line is not counted as a box.
- [x] The log rule (stand-up framing, the labels, one event per entry, the never-log list) and the commit rule for the log (with real commits; alone and locally before discarding commands, at a checkpoint or after about an hour; `run/` scripts; experiments in a separate checkout) replace the old log line in `braid-worker`, and the template's log example is one labelled entry
  Proof: the diff of `braid-worker` and the brief template; report.md's Verified section points to both.
- [x] The reviewer, coordinator acceptance, workflow (coordinator log entries), researcher and PM each carry their stage's line from "By stage"
  Proof: report.md's Verified section lists each file with the line's first words.
- [x] This braid's own log follows the log rule while the work runs (labelled entries, nothing routine), and its report.md has both sections
  Proof: the log file and report.md in the PR.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, including `docs/braids-format.md` and a `docs/decisions.md` entry, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output summary (test counts, duration) in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the `## Verified` and `## Assumed or not checked` sections
  Proof: report.md in the PR.
