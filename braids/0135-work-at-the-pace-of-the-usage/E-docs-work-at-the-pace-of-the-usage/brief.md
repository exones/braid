---
id: '0135/E'
title: "Docs: Work at the pace of the usage"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0135/A', '0135/B', '0135/C', '0135/D']
order: 50
---

## Goal

The docs say, as a whole, what braid 0135 changed: what the pace is and how it is measured, what stops over pace (new braids) and what never does (the braids in Working), the one order over Working and Queued, the three modes and how to turn the gate on, how to read `braid pace` and the decision log, and how the pace relates to the pause at the limit.

Expected size: about 200 lines in 8 files.

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/brief.md` and every strand's `report.md`, from 0135/A on.
- BRAID.md `docs` (public and internal lists).

## Change

- Read everything the braid changed, from its first strand, and bring the docs in BRAID.md `docs` up to date as a whole: README and getting started (one paragraph on the pace), `docs/cli.md` (`braid pace`, `braid queue --take` over pace; "never from an empty project list" about the thresholds' seed is unclear, say it plainly), `docs/board.md` (the pace bar and panel, the order over Working and Queued, a line that waits for the pace, queued vs held), `docs/autonomy.md` if a preset text names the fixed limit, `docs/decisions.md` (the braid's decisions with their reasons, among them why launches never wait and what was left for later: moving the lowest braid back by itself, a worker cap), `docs/roadmap.md` (status; 0115's place), `docs/braids-format.md` (`pace.json`), the help text.
- `braids/0115-the-board-paces-work-to-the-weekly-usage/brief.md`: record 0115 as superseded by 0135 (the user, 2026-12-05): a first line under its Goal naming 0135 and what of 0115 stays out (narrower changes when over pace; per-braid spend is 0132/E's), and its status as the braid format allows for an outline that will not be run (check `docs/braids-format.md`; if it has no such status, keep `Outline` with that line and say so in report.md); the roadmap row of 0115 says the same.

- From the spike (0135/F cases 8, 13, 17, 19): the `aim`, `pace-stale` and `floor` settings (Q1); the `monthly` kind takes the `session` threshold; antigravity's windows without a reset have no pace.
- Nothing in the docs or the help text still promises a launch that waits for a slot, reservations, `braid pace room`, `braid pace rank` or a ranked list of programmes (the user, 2026-12-24).
- From the user's two points (2026-12-22, salty-rabbit-02vn): the machine-wide threshold (`~/.braid/limits.json`, `braid limits set`), what became of `BRAID.md`'s `session` and `weekly` (read once as the seed, then ignored with a note) in the CLI docs and wherever `BRAID.md`'s `limits:` is described; the braid's "What happens when" table of 2026-12-24, as built, in the board docs. braid's own `BRAID.md` is not edited: the final PR's notes tell the user its `weekly` key is now only the seed.

## Already decided

- The decisions are the braid's "Already decided"; this strand records them, it changes no behaviour.

## Out of scope

- Code and skill changes.

## Completion

- [ ] Docs from BRAID.md `docs` are brought up to date as a whole for what 0135 changed
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] 0115 reads as superseded by 0135 in its brief and in the roadmap
  Proof: the diff of 0115's brief and `docs/roadmap.md`; `braid check` passes.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
