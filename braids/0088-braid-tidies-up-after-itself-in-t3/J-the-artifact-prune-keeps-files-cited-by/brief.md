---
id: '0088/J'
title: "The artifact prune keeps files cited by a pattern and never loses its record"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0088/H']
order: 20
---

## Goal

Before anyone turns on the deletion of old run artifacts (`braid clean --own-artifacts`, 0088/H), its two known gaps are closed: a file cited only through a pattern stays, and the record of what was deleted is never overwritten. Leftover 2026-12-22-oddc.

Expected size: about 150 lines in 5 files, tests included.

## Start here

- The review that found them, suggestions 1 to 4: https://github.com/exones/braid/pull/660#issuecomment-7972562203
- `src/braids/citations.ts` (`citations`, `isCited`), `src/braids/artifacts.ts` (`removeListed`), `src/braids/pruned-record.ts` (`recordPruned`), `test/artifacts-prune.test.ts`, `docs/cli.md` "Run artifacts".

## Change

- A citation of a folder with a pattern or odd text after it keeps the files it may mean, also in another braid's text: `shots/…` (the one-character ellipsis), `shots/(12 files)`, `run/[1-3].log`, `gate-?.log`. The review's cheap fix: also take each cited path cut at its first `…`, `[`, `(` or `?`. A shorter form only keeps more.
- Citing a sibling entry (`0005-notes.txt`) no longer keeps all of `0005/`, if that stays simple; otherwise say in `docs/cli.md` that it does.
- The record: a file already gone counts as removed, not as failed; and two runs at once, or a second run after a partial delete, never lose what an earlier run recorded.
- `docs/cli.md` "Run artifacts" tells the user to read the dry `braid clean` list before running `--own-artifacts`, and that no agent runs that command.

## Already decided

- The PM, 2026-12-23 (steady-rabbit-97bs, in the user's free mode): the deletion stays off; `braid clean --own-artifacts` is the user's own step, no agent runs it in any project; this strand is in `main` before or with the final PR.
- Anything that can't be read or isn't certain stays, with one line saying why.

## Out of scope

- Any change that makes the prune delete more than today; clean's checks on threads and checkouts (0088/K).

## Completion

- [ ] Each pattern form above keeps its files when only another braid's text cites it, and a file no text cites still goes
  Proof: tests in `test/artifacts-prune.test.ts`; each fails without its rule.
- [ ] The record keeps every deletion across two runs at once and across a partial delete followed by a second run
  Proof: tests for both; a file gone before its turn is recorded as removed.
- [ ] A fresh read-only dry run on agento, compared with 35 entries and 371 MB on 2026-12-23, in report.md
  Proof: both outputs under report.md's Verified, any difference explained.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/cli.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts; while the PM's load rule holds, only the test files the change reaches, and CI on the pushed head as the full run.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
