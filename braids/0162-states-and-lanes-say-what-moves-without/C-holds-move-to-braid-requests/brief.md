---
id: '0162/C'
title: "Holds move to braid-requests"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: []
order: 15
---

## Goal

Holds move off the machine into git (braid 0162, "Already decided" 7, 10, 14): hold records live on `braid-requests`, per repository, so a braid with no programme can be held too; a programme hold is a hold record tagged with the programme; `braid hold <n> "<words>"` and `braid release <n>` (with `braid pause --hold` and `braid resume` still working); a Queued braid can be held and release returns it where it was. Limit pauses stay in `.braid/pauses.json`. An old `.braid/pauses.json` hold keeps reading.

Expected size: about 700 lines in 12 files.

## Start here

- `braids/0162-…/brief.md`.
- `src/braids/holds.ts` (`holdsOf`, the one reader) and `src/braids/pauses.ts` (the file, `editPauses`, the hold-over-limit nesting).
- `docs/board.md`, "Paused", "Hold and Go", "Hold all"; `docs/cli.md`, "Pauses".
- `src/braids/requests.ts` and `gitbranch.ts`: how a record on `braid-requests` is written and read.
- `src/board/holding.ts`, `holdall.ts`, `pause.ts`: the board's hold sends and counts, which read holds through `holdsOf`.

## Change

- A hold record on `braid-requests` (who, words, waits-for, since, the programme tag, the limit pause it covers when there is one), written through the record's one writer; `holdsOf` reads it first, then old holds in `.braid/pauses.json`, so a hold made before the upgrade still holds until released.
- `braid hold <n> "<words>" [--waits-for …] [--by user|pm|coordinator] --thread <id>` and `braid release <n>`; `braid pause --hold` and `braid resume` write the same records. Hold text is public: refused when it holds a local path, as requests are.
- Holds on Queued braids: allowed; release leaves the braid in the line, so it reads Queued again.
- The board's Hold, Go (renamed Release), Hold all and the programme hold read and write the new record.
- Shared: `holdsOf`, read by the board, reminders, wakes, the PM's routing, `braid start` and `braid accept`.

## Already decided

- Holds on `braid-requests`, a programme hold tagged with its programme, public text, the old file read during the upgrade (answer fancy-otter-4xu5, 4). Limit pauses stay local (proposal 14, as approved).

## Out of scope

- Limit pauses' storage and the board's pause and resume of agents.

## Completion

- [ ] A hold made by `braid hold`, `braid pause --hold`, the board's Hold or Hold all is one record on `braid-requests`, read from another checkout of the same repository after a fetch; `braid release`, `resume` and the board's Release close it
  Proof: tests with two checkouts of one temporary repository: hold in one, read in the other.
- [ ] A braid with no programme, a Queued braid and a programme can each be held and released, and each returns where it was
  Proof: one test per case, checking the state before the hold and after the release.
- [ ] An old `.braid/pauses.json` hold still holds, and a hold over a limit pause releases back to the limit pause
  Proof: upgrade fixtures in today's format.
- [ ] Hold text with a local path is refused
  Proof: a test with a Windows and a POSIX path.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
