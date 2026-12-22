---
id: '0172'
title: "The board's idle nudge sees running braids and backs off"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The board's "PM looks idle: no braid running, no open request, no hold" nudge stops firing while a programme's braids are busy, and stops repeating after every PM turn. On 2026-12-16 a PM in another project got it about 9 times in 4 hours while two of its braids had workers running, a timed wait was open and its coordinators messaged it every few minutes; each nudge woke the PM with nothing to do. For every PM the board serves.

Expected size: about 80 to 150 lines in 4 to 6 files, with tests.

## Start here

Diagnosis from reading the code (inferred, not run; leftovers 2026-12-16-cwnf, 7a8v, ogig):

- `src/board/programme.ts` around :302: `holds` makes a programme idle unless the PM thread runs, a braid is `busy` (:157: `card.lane !== "Done" && (card.running || card.activity !== null || t3.coordinators?.has(card.id))`) or a checker runs. Plan rows (:257, :262-266) are matched to cards by number in the board's own root only.
- `src/board/signals.ts` :208-209 and :224: every wait (`braid wait`, timed `--until`; `isWait`, `src/board/record.ts:131`) is moved out of the requests the programme sees, so an open wait never keeps a programme busy. :75-125 and :109-114: the stall clock and the "nudged" record are wiped whenever `holds` is false (the PM thread running counts), so each PM turn re-arms the nudge after `BROKE_MS` (10 min, `model.ts:368`); `nudge.ts`.
- `src/board/t3.ts` :400 (thread list per project), :498-506: coordinators are recognised only by a title whose repo name matches the root's name, workers only inside the root's agents folder. In the reported project the titles say `everix` while the checkout folder is `everix4` (two clones of one repository are registered), so none of its running threads is seen.

## Change

- Idle rule: a braid of the programme with an open wait (any `braid wait`, timed or for the PM) counts as not idle until the wait ends or its until time passes.
- Recognising running coordinators and workers: match by braid number and the project's repository identity (the same `<repo>` name `braid title`/`braid start` use), so a checkout folder whose name differs from the repository name, or a second clone, still sees its own threads. Keep the current matching as a fallback.
- Back-off: after a nudge, no new nudge for the same programme until its state actually changed (a braid started or finished, a request opened or closed, a wait opened or ended, the plan's line changed) — a PM turn alone doesn't re-arm it.
- Tests for each, including the reported case (folder name ≠ repo name; an open timed wait; a PM turn between two quiet spells).

## Already decided

- The user chose the fast lane (purple-garden-yirj, 2026-12-16).
- Related to 0171 (Waiting braids go back in the queue line, on `braid/0171-waiting-braids-go-back-in-the-queue-line`, running): it changes slot counting and the lanes, and the board; keep this fix to the idle rule, recognition and back-off, so the two merge apart. If they conflict, this one merges first and 0171 merges main.

## Out of scope

- Lanes, slots and the queue line (0171).
- Duplicate cards from two clones of one repository (leftover 2026-12-16-05ik), the stale local-branch status (1gdq), `braid check --plan` versus `braid status` (eybz): 0170 (Inbox sweep), unless the recognition change fixes one of them as a side effect (say so in report.md).

## Completion

- [x] A programme with an open wait on one of its braids is not idle and gets no idle nudge
  Proof: a new board test with an open timed wait and no running thread: no nudge; it fails before the change and passes after.
- [x] Running coordinators and workers are recognised when the checkout's folder name differs from the repository name in their titles
  Proof: a new test with a root folder `everix4`, repo name `everix` and a coordinator titled `🧠 everix 0071 coordinator`: the braid is busy; fails before, passes after.
- [x] After a nudge, a PM turn alone doesn't re-arm it; a real state change does
  Proof: a new test: nudge, PM thread runs then goes quiet for longer than BROKE_MS with no state change: no second nudge; after a braid starts and stops: a nudge again.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (docs/board.md on the idle nudge), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. programme.ts: an open wait of one of the programme's braids (or of pm/<slug>) keeps it not idle, until it ends or its until time passes.
2. t3.ts: a running worker outside this checkout's agents folder is placed by its title (repo identity + braid number); the folder match stays first.
3. signals.ts/model.ts/programme.ts: the PM alarm carries a state signature (running braids, lanes, open requests, waits, held, plan next); the nudged record outlives a PM turn and is dropped only when the signature changes.
4. Tests for each in test/board-nudge.test.ts; docs/board.md and docs/decisions.md.
