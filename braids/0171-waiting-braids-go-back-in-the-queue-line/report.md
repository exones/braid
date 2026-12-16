# 0171: Waiting braids go back in the queue line

## What changed

- **0171/A (#600), the engine:** a braid in a running programme's `queue:` line reads Queued when nothing of it runs, Planned or started alike, numbered by its place, a started one marked started n/m; while its worker, a review or pending checks still run it stays Working with a "back to the line after this step" badge. Slots count Working braids, waits included, never Queued or Held. `braid queue` takes started braids and `P<n>` plan rows with no braid; `braid wait --for pm` writes the line (no wait record); `braid queue --take` names `Go: start` or `Go: continue` on standard error (standard output unchanged); a worker launch on a started braid in the line is refused; old `--for pm` records read Queued "not in the line" and are taken after the line.
- **0171/B (#601), the board:** "Back to the queue" on a started Working card; the started Queued card, the "P<n> · not planned yet" row card and the not-in-the-line card; the coordinator told once when the user puts its braid back; Go (release, resume, the board's Go) puts a held started braid back at its old place, or the front. Mockups approved by the user (mighty-parrot-xong, A).
- **0171/C (#602), the skills:** braid's "Launched by a PM" acts on the two go texts and treats a slot wait as the line; braid-pm counts started braids, sends the go `--take` names, launches a queued row's coordinator to plan, and a hold frees the slot. Changed sections 1630 → 1599 words.
- **0171/D (#603), the docs:** README, getting started, roadmap, cli.md, board.md (new screenshot), decisions.md (D0162.4 and D0145.2 marked changed, D0162.3 and D0162.6 extended); one `hold` help sentence in `src/cli.ts`.
- **0171/E (#606), final review fixes:** the board offers Back to the queue and the held card's Go note only for a braid with a row in a running plan (a sprinter's braid with no row got moves the line can't make); the Go-to-the-line text says finish the current step first; braid-pm says a started braid taken out of the line needs the PM's `Go: continue`.

## Completion

- Ticked: hold frees the slot and Go returns to the line (0171/B's Go tests); `--take` start/continue and old records (0171/A's take and upgrade tests); the skills in fewer words (0171/C's report); the docs and decisions record (0171/D's report).
- Ticked after the live check (request lucky-river-wpfi, the PM's answer A): the PM's checker ran #605 at dc4c733 on a throwaway repo with a local origin and a fake T3 (nothing installed). Box 1: a started braid reads Queued, "Started 1/3", running 1 queued 1. Box 2: Back to the queue from the board and the CLI showed "after this step" while the worker ran, sent one coordinator message, refused a worker launch while in the line, and read Queued once the step ended. Box 5: `braid queue P4` shows "P4 · not planned yet", keeps place 3 once the row names 0005, and `--take` skips it. Also checked: hold and Go back to place 1, no line moves on a sprinter braid, `check --plan`, `--take` start/continue, 88/88 of 0171's tests. Not checked live: real PM and coordinator reactions (fake threads), drag and drop.

## Decisions

- User, at the plan (friendly-cloud-i1l3, friendly-castle-muo9, humble-chair-k5fn): the lanes as the brief's "Already decided" lists them; Go returns a held braid to its old place, or the front.
- User, 0171/B mockups (mighty-parrot-xong, A): as shown; Back to the queue puts the braid at the end of the line.
- Coordinator under the preset: 0171/A and 0171/B kept as one PR each though over the expected size (scope held); `process` for 0171/C decided under the preset, the merge into `main` stays the user's.

## Impact

- components: the `braid` CLI (`queue`, `unqueue`, `wait --for pm`, `launch`, `check --plan`, `release`, `resume`, `hold` help), the board (lanes, programme counts, cards, Back to the queue, Go), the braid and braid-pm skills. Handled in A, B, C.
- data: the plan file's `queue:` may list started braids and `P<n>` rows; nothing new on `braid-requests`; old wait records read, never rewritten. Handled in A; decided at the plan (decision 10), named in the final PR.
- upgrade: a `braid` older than 0171 reads a started braid in the line as Working, refuses it in `check --plan`, and reads a plan with a row item as unreadable (measured, 0171/A `run/older-reader.mjs`). Boards and commands on one machine upgrade together. Owner: the user, at install.
- docs: handled in D.
- client communication: after the merge into `main`, running coordinators and active PMs hear of the skill change (the PM's skill news). Until they reread it, a PM sends the old Start text and a coordinator treats it as a start, as before. Owner: the PM.
- Follow-ups: leftovers 2026-12-16-5k2a (Back to the queue message edge cases) and 2026-12-16-lb9o (Unqueue refused on a not-in-the-line card) and 2026-12-16-270u (hold/release help wording) in the inbox.

## Verified

- Strand gates and CI: each strand's report `## Verified` (A: 917 tests pass; B: 672 pass, 1 skipped; C and D: docs gate, D 19 tests), and `verify (ubuntu-latest)`, `verify (windows-latest)` green on each strand head (#600 c05e8c6, #601 edc301e, #602 e7e8724, #603 eaae5ea, #606 c56fa90).
- The braid branch: `braid ci 0171` exit 0, green at eaae5ea. `main` (a09abba7) is already in the braid branch; `gate.braid` is `none`, so CI on the final PR is the braid's gate.
- Reviews: one independent review per strand head, the last ones #600 7777558789, #601 7780312892, #602 7781396310, #603 7782341171, #606 7783809712; the final review of #605 at d9e094a8 (7783284182) found one blocking finding, fixed by 0171/E; nothing blocking at the merged heads.
- The older reader's behaviour: measured in 0171/A (`run/older-reader.mjs`, the log's `Measured:` entry).

## Assumed or not checked

- assumed: the coordinator message reaches a real T3 thread (0171/B tested with a fake T3); the live check covers it.
- assumed: the board's clicks and drags in a real browser (0171/B screenshots show cards, not interaction).
- inferred: coordinators read `Go: start` / `Go: continue` as the PM's go; no live PM has run with the new skill text yet.
