---
id: '0124'
title: "Changes know their impact"
status: Outline
labels: ["kind:goal"]
dependencies: []
delivery: epic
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

## Open questions

- What the hand trial shows: what impact tracking caught, what it cost, what was noise.
- Story or two strands (skills and check; the docs page).
- Whether the docs page is a section of the getting-started guide or its own page.
