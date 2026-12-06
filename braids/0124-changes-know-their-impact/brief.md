---
id: '0124'
title: "Changes know their impact"
status: In Progress
labels: ["kind:goal", "ask:process"]
related: ["0134", "0139", "0141"]
dependencies: []
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine. From another programme's day of work (2026-12-04) and the user's review of it: a change can reach far beyond its own code, and today nothing makes a braid look. Two real cases behind it: a storage change silently broke a separate cleanup job that read the same data, and docs, install and upgrade work was only found at the end, or not at all.

The user: impact is assessed per strand (or per story), and the sum of the strands' impacts decides which closing work the braid has. If strands A, B and C each change something users install, the install strand covers all three. Reuse what exists; add no new entities without need; no form that every small fix has to fill in.

What changes:

1. **Each strand (or story) names its impact.** Its report gets an `## Impact` section naming only the areas it affects, each with what exactly ("docs: the new `--x` flag and the changed default of `y`"), or the single line "no impact outside its own code". No list of "no"s: a small fix costs one line.
2. **Shared changes get a search, not a box.** When a strand changes something others use (stored data, a file format, a contract, a command or script others call), the worker searches for every other reader and writer and lists what it found with evidence. The reviewer repeats that search independently.
3. **Data changes are handled with care.** Code that writes, updates or migrates data, or changes a data format: first a report-only analysis of every way it could damage data, then tests on a test database proving nothing reachable changes and that a dry run equals the real run; a run on real data only with the user's go.
4. **The braid adds the impacts up, in the Completion boxes.** Impact is assessed when planning, not only after the fact: the plan sent for approval has an "Impact estimate" section (per strand, the areas it is expected to affect), and that estimate decides which closing strands exist (docs, install, upgrade, a client notice). After each strand merges, that strand's new impacts become Completion boxes or extend a closing strand, and the coordinator logs why. The closing strands work from these boxes, not from scratch. No new section in the brief: the boxes are the total.
5. **Impact boxes are routine, not a scope change.** Adding a box because of a strand's impact needs no question: the coordinator decides (in a PM-run braid, the PM, not the user). Data, security and anything outward (client communication) still go to the user under the existing rules.
6. **The reviewer checks the total.** On the final PR (or a story's PR), every named impact is handled in the braid or listed as a follow-up with an owner.
7. **The areas belong to the project.** The skills keep a short default list (affected components, data, install, upgrade, docs, client communication). Each project's AGENTS.md names its own areas and what each means there: where the docs and any external wiki live, what install and upgrade cover, who owns client communication. A docs page (the getting-started guide or its own page) says what a project's AGENTS.md should contain for braid to work well, as a checklist a user can hold their AGENTS.md against; braid's own AGENTS.md follows it as the first example.
8. **Checked in code where cheap.** `braid check` reports a strand or story report without an `## Impact` section.

Before it runs: a hand trial on three real braids in another programme (started 2026-12-04, the same rules given by hand, with an "Impact estimate" in each plan before approval). Its report (what impact tracking caught, what it cost, what was noise) refines this outline.

## Working at the end

A braid with three strands is planned. Strand A changes a stored file format: its worker finds two other readers (a scheduled cleanup job and an export script), lists them with the search that found them, and fixes both; the reviewer repeats the search. Its report names "upgrade: files written by the previous release still read" and "docs: the new format". The coordinator adds both as Completion boxes. Strand B names only "no impact outside its own code". The closing docs strand covers the format change from A's box, and the final review confirms every box is done. Nobody asked the user about the boxes. A user holding their project's AGENTS.md against the docs page's checklist sees which areas it doesn't define yet.

## Plan

- 0124/A (braid check asks every report for its Impact), task, M: `braid check` reports a `report.md` without an `## Impact` section, from braid 0124 on.
- 0124/B (Skills: impact per strand, summed in the braid's boxes), task, L: the rules 1 to 7 above in the braid, braid-worker, braid-reviewer and braid-pm skills, the brief template and the stop cases.
- 0124/C (Docs: Changes know their impact), task, L, after A and B: the docs strand, plus the AGENTS.md checklist page and braid's own AGENTS.md as its first example.

## Already decided

- By the user, 2026-12-04 (relayed by the PM, binding): impact is assessed per strand or story, naming only the affected areas, or the one line "no impact outside its own code"; summed into the braid's Completion boxes, which shape the closing strands; the plan sent for approval has an "Impact estimate" section; impact boxes are routine, decided by the coordinator or, in a PM-run braid, the PM, not the user; data, security and outward items still go to the user; reuse existing entities, no new ones without need, no form every small fix has to fill in; the areas are defined per project in AGENTS.md, with a docs checklist of what a project's AGENTS.md should contain, braid's own AGENTS.md as the first example.
- Coordinator, at planning: goal with two work strands and the docs strand, not a story. The check (code, tier M) and the skills (agent instructions, tier L) are separate areas with different review depth; the checklist page goes into the docs strand, which reads everything A and B changed anyway, so it costs no extra strand. The docs strand is tier L because it edits `AGENTS.md`.
- Coordinator, at planning: the checklist is its own page (`docs/agents-md.md`), linked from the getting-started guide, which is already long and points at it today ("Braid 0124 ... will later add a fuller checklist"); a page a user holds their file against is easier to find on its own.
- Coordinator, at planning: the report's existing `## Impact` section (brief template, braid-worker step 0, braid-reviewer's depth check) is the entity to extend, not a new one. Its form becomes: one bullet per affected area, `- <area>: <what exactly>`, a shared piece changed naming its users outside the item; or the single line `no impact outside its own code`. The plan's "Impact estimate" lives in the plan request (the board's context and the chat message), not as a brief section: its result is the braid's Completion boxes and closing strands.
- Coordinator, at planning: a project's areas are an `## Impact areas` section of its `AGENTS.md` (each area and what it means there); without one, the skills' default list applies (affected components, data, install, upgrade, docs, client communication). 0124/B fixes the heading in the skills, 0124/C documents it and adds braid's own.
- Coordinator, at planning: the check's cutoff is braid 0124, or `evidence-from` in `BRAID.md` when that names a later braid, so a project with its own numbering is not checked before its own cutoff; no new `BRAID.md` key.
- Hand trial (another programme, from 2026-12-04, three braids there): the same rules were given by hand, each plan with an "Impact estimate"; no trial report exists yet (the PM, 2026-12-06), so its findings are `assumed: not yet reported`; a report that arrives while the braid runs goes into the log and may adjust strands not yet started. Seen in its briefs and logs (inferred, not measured against what the strands actually touched): the estimate added real boxes at planning (non-regression baselines, an install change, an advance notice to the client, an upgrade guard), the reviewer's search went into the review focus, and the user moved the trial's six yes-or-no questions from every strand to one per braid; that correction is why this goal names only the affected areas, never a list of "no"s.
- Related to 0141 (Metrics page opens ten times faster, on `braid/0141-metrics-page-opens-ten-times-faster`): touches metrics code only; no shared files; no order.
- Related to 0134 (Sprinters belong to their programme) and 0139 (Skills diet 2: the CLI enforces, the skill names it, on `plan/skills-diet-2`): both edit the skills after this braid; 0124 merges into `main` first, and they start from it. 0139 shortens skill text: it keeps the impact rules' meaning, not necessarily their words.

## Out of scope

- A new entity, brief section, `BRAID.md` key or command for impact; a form every small fix has to fill in.
- Changing the shipped autonomy presets' text (`src/braids/presets.ts`): the stop cases say what counts as scope.
- Applying the rules to braids planned before 0124 (their reports are not checked).
- Notifying running coordinators and PMs of the skill change: the PM does that after the merge into `main`.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [x] A strand's or story's report names its impact by area, or the one line "no impact outside its own code", and `braid check` reports a report without `## Impact` from braid 0124 on
  Proof: 0124/A's tests and 0124/B's brief template and braid-worker text; every report.md of this braid has an `## Impact` section and `braid check` prints `braids OK` on the final branch.
- [x] The plan request carries an "Impact estimate" per strand, its result is Completion boxes or closing strands, and each merged strand's new impacts become boxes or extend a closing strand by the coordinator's (or PM's) decision, logged, without asking the user; data, security and outward stay with the user
  Proof: 0124/B's diff of the braid and braid-pm skills and the stop cases, and this braid's own plan request and log, which follow it.
- [x] A shared change gets a search for every other reader and writer, listed with its evidence, which the reviewer repeats; a data change gets the report-only analysis, test-database proof and the user's go before real data
  Proof: 0124/B's diff of braid-worker and braid-reviewer.
- [x] The reviewer of a final PR or a story's PR checks that every named impact is handled in the braid or listed as a follow-up with an owner
  Proof: 0124/B's diff of braid-reviewer; this braid's final review applies it.
- [x] The docs page holds a checklist of what a project's AGENTS.md should contain, including `## Impact areas`, and braid's own AGENTS.md follows it
  Proof: 0124/C's page and AGENTS.md diff, with its report listing each checklist line against AGENTS.md.
- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0124/C's report lists each doc checked as updated or unchanged.
