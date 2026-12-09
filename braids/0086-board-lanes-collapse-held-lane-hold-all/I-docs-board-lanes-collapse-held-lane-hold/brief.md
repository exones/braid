---
id: '0086/I'
title: "Docs: Board lanes collapse, Held lane, Hold all"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0086/A', '0086/B', '0086/C', '0086/D', '0086/E', '0086/F', '0086/G', '0086/H', '0086/J', '0086/K', '0086/L']
order: 90
---

## Goal

Bring the project's docs up to date as a whole for everything braid 0086 changed: the lanes and the Held lane, holds and Hold all, the Long turn and quieter pushes, T3 approvals as requests, finishing a programme, and limits as what is left.

Expected size: about 200 lines in 10 files, plus retaken screenshots.

## Start here

- First: merge `origin/main` into your branch if the braid branch lacks any of its commits, so the docs are written against what the final PR will hold.
- Everything the braid changed, from its first strand: `git log` and the diff of the braid branch against `main`, each strand's `report.md` under `braids/0086-board-lanes-collapse-held-lane-hold-all/`, the braid's log.
- `docs` in `BRAID.md`: the public docs (README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI's help text in src/cli.ts and the commands' usage lines) and the internal ones (docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md). With `docs.update: both`, each strand already updated what it made untrue; this strand reads them as a whole.
- 0086/L's report.md: the docs whose conflicts kept both sides' text, to rewrite as one.

## Change

- Bring the docs from `docs` up to date as a whole: overview and README, getting started, roadmap status (P5 and 0086), the decisions record (one hold record, holds sent and counted by code with 0080/E's stop before the words, Held in its own lane, T3 approvals as requests, closing a programme, thresholds as what is left and how the old form reads), help text.
- Wording after 0086/B (review of #418): "over a threshold" reads backwards where thresholds are the share left; fix it in README.md, docs/autonomy.md, docs/board.md and the board's start line (src/commands/board.ts).
- From the 0086/J review (#423, fancy-robot-5hml, B): docs/board.md's lines that say a push opens the PM thread (pushes have no click link; the thread is behind the Thread button), and the decisions D70, D92 and D93 that say only an open request or a Done braid pushes (Long turns push too; keep their former wording in docs/decisions-history.md). Also the code comments that review listed (https://github.com/exones/braid/pull/423#issuecomment-7267448072).
- Screenshots on the board's test data (`braid board --demo`, never port 7800 or the real `~/.braid`): `docs/images/board.png` and `board-phone.png` with their README alt text (six lanes, Held, the Long turn mark), and `docs/design/board-screenshots/110` to `112` (limits as what is left) and `91-paused-board.png` (paused braids in Held).
- In `report.md`, list each doc checked as updated or unchanged.

## Already decided

- The decisions record says why; the docs say how (current behaviour, not history).
- Tier S (replan 2026-12-06): this strand edits no agent instructions.

## Out of scope

- Product code and skills.

## Completion

- [x] Every doc in BRAID.md `docs` is checked and brought up to date for this braid's changes; report.md lists each as updated or unchanged
  Proof: report.md's list names every doc in `docs`; `rg -n -i "over (its|a|the) threshold"` and `rg -n "opens the PM thread"` over README.md and docs/ find no stale use.
- [x] The screenshots named above show today's board, taken on the demo data
  Proof: the retaken files in the PR, each named in report.md with the demo command used.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
