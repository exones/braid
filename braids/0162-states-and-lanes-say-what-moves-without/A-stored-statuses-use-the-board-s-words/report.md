# 0162/A: Stored statuses use the board's words; backlog and drop

## What changed

- **Stored statuses** are `Backlog`, `Planned`, `Working`, `Done`, `Dropped` (`STATUSES` in `src/braids/brief.ts`). `parseBrief` reads the older `Outline`, `To Do`, `In Progress` through one mapping (`statusWord`), so every reader sees only the five; writers write only them: `braid new` and `strand new` write `Planned` (`--status Backlog` for an outline), `braid edit --status` takes an old word and writes its new one, `import-backlog` maps Backlog.md's words, and any rewrite of a brief (`braid edit`, `braid brief`) puts the new word in. Existing briefs are not rewritten here.
- **Record events** (`src/braids/lifecycle.ts`): `backlog`, `planned` and `dropped` (with `why`) beside `started`/`accepted`. `statusOf`: the item's last move on the record decides first (`dropped` → Dropped, even over a merged PR; `backlog` → Backlog; `planned` lifts a stored Backlog or Dropped); a stored Backlog or Dropped stays while the record has no move of its own, so records with only `started` read as before. The rest of the rule is unchanged, in the new words.
- **New commands** (`src/commands/moves.ts`, wired in `src/cli.ts`, help text, trace event kinds): `braid backlog <id>` (Planned → Backlog), `braid drop <id> --why "<reason>" [--force]` (any open state → Dropped), `braid drop <id> --undo` (Dropped → Backlog). Each fetches the record, reads the item from any branch with the record and PRs, refuses what its state doesn't allow with a reason, and prints the `braid edit` the brief catches up with. The why is one line, ≤ 300 characters, refused when `scrub` (the cleanup requests' public-text filter) would change it. `braid drop` reads the item as `braid start` does (GitHub and T3) and refuses, naming them, while an agent of it runs, a braid's coordinator runs, or a PR of it (a braid's strands' too) is open; `--force` drops anyway.
- **One rule for finished** (`finished()`: Done or Dropped) in every reader that asks whether an item is over, and **one rule for dependencies** (`dependencyBlock()`: only Done releases; a dropped dependency holds its dependants with "depends on dropped <id>: drop it too or change its dependencies"), the coordinator's decision on the review.
- **`braid list`** leaves dropped braids and strands out and counts them; **`braid list --dropped`** lists them with their why; `--open` and `loadOpenBraids` leave them out.
- **`braid edit --status`** keeps the record in step: records `backlog`/`planned` where the record reads otherwise; refuses `Dropped` without `braid drop --why`, and `Working`/`Done` over a Backlog or Dropped record.
- **`braid check`** warns on a brief whose stored status is behind its record's last move (opt-in `record: true` in `checkBraids`, passed only by the command; the board's own check doesn't read the record).
- **Board:** a Dropped item derives like Done (Done lane, no alarms; decision 19) with a Dropped badge; the Outline badge is now Backlog; a strand whose dependency was dropped shows "waiting on dropped <id>: …". Lanes keep their names (0162/D).

## Why

Braid 0162 "Already decided" 8 and 15: the stored words are the board's, and a move made away from the brief's branch is recorded first on `braid-requests` and written down later, so the board never commits to a code branch. The `planned` event exists because a brief has no time to compare with the record: without it a coordinator re-planning a backlogged item would be overruled by the older `backlog` event (log, `Decided:`).

## Validation

- Fix round: `test/stored-statuses.test.ts` +3 tests (the drop guard: a running worker, an open PR, `--force`; the dependency rule through `braid next`, `braid start` and the board card; a wait on a dropped braid, `goalMerged`, `planNotes`); `test/start-clean.test.ts` +1 (clean removes a dropped braid's merged branch); `test/launch.test.ts` +1 (a dropped fast-lane fix frees its slot). The clean and launch tests fail with the old `=== "Done"` comparison and pass with `finished()` (lines reverted, rebuilt, run, restored).
- New `test/stored-statuses.test.ts` (7 tests first round): every one of the eight words parses; writers' output; `statusOf` with each event; backlog/drop/undo on a temporary repository with a bare remote and the record branch, every refusal's text and that a refusal writes nothing; the why's public-text refusals; `list` / `list --dropped` before and after the undo; `check`'s warning and `edit --status` catching up and recording `planned`.
- Existing tests updated where they assert the old words as output (inputs mostly keep the old words, which also exercises the mapping); `test/process-budget.test.ts`: `check` 0 → 3 git processes.
- CLI smoke on a scratch repository: `new`, `drop --why`, `backlog`, `list`, `list --dropped`, `check` (two warnings, exit 0), `drop` without why (usage, exit 1), `drop --undo`.
- Gate after the fix round: `npm run verify -- -Tests <110 files>`: docs gate passed, typecheck and build passed, 1312 tests, 1311 pass, 1 fail (below), 513 s.
- CI at the first head f25922f: verify (ubuntu-latest) and verify (windows-latest) both passed, the full suite.

## Open

- The one gate failure, `test/braids.test.ts` "usage errors exit 1" (`view 0009` prints braid 0009 instead of "no braid 0009"), is this machine's: the fixture `test/fixtures/braids-repo` lies inside the checkout and braid reads this clone's `origin/plan/skills-diet-2`, which holds a braid 0009. Not from this change: it passed in CI on both systems at f25922f.
- The test picker suggested every test (a shared file changed). I ran the tests that name a status word or import a changed module (108 files) plus the new one; the full suite is CI's.
- Plan rows still read a dropped braid as `done` from its lane (`braid check --plan` now notes such a row), and `scripts/make-braid-fixture.mjs` and the demo board still write old words (they read through the mapping).
- Review suggestions, decided: the mixed fleet (an older CLI reads a dropped item whose brief hasn't caught up as Planned, and its `started` then beats the drop) is documented in docs/braids-format.md next to the older-CLI line: update every machine before the first `braid drop`. Clock skew between a drop and its undo (the last move is by `at`, the writer's clock) is a sentence in D0162.1, not guarded. Dropped strands in the card's done count: For later items.

Decisions: in the log (`Decided:` ×5): the type switch, the `planned` event and the record-in-step `edit --status`, Done not droppable and Dropped in the Done lane, the dependency rule (the coordinator's), the drop guard.

For later items: 0162/D: plan rows read a Dropped braid as `dropped` (today `done` via its lane); the demo board and `scripts/make-braid-fixture.mjs` could move to the new words. 0162/F: the skills still say `Outline`, `To Do`, `In Progress` and should name `braid edit --status` (not a hand edit) for status changes, since only it keeps the record in step. 0162/D or E: a braid card's `done`/`total` and `braidLane` count a dropped strand as done work, so a braid with one strand merged and one dropped reads as complete progress; count Dropped apart (or leave it out of `total`).

Needs the user: none

## Impact

- components: the `braid` CLI (`Status` read by the board, `braid status`/`next`/`start`/`accept`/`clean`/`list`/`view`/`check`/`edit`/`new`/`import-backlog`; searched `rg -n '"To Do"|"Outline"|"In Progress"' src`, every `Status` comparison the compiler named, and in the fix round `rg -n '"Done"' src`), the board (Dropped in Done, Backlog/Dropped badges, "waiting on dropped"), new commands `backlog` and `drop`.
- components, readers of finished (`finished()`, each now treating a dropped item as over): `src/commands/clean.ts` (the braid-branch skip "its braid is not Done", the cleanup request's `running` set and its host braid), `src/commands/launch.ts` (fast-lane slots), `src/board/wake.ts` `braidDoneOn`/`braidsDoneOn` and `src/braids/requests.ts` `conditionEnding` (a `braid:<n>` wait is met: "braid <n> was dropped; it will not merge"), `src/commands/pauses.ts` and `src/board/inputs.ts` (programme holds skip finished braids), `src/braids/requests.ts` `unblocksOf`, `src/braids/lifecycle.ts` `goalMerged`, `src/commands/done.ts` (accept's strand list), `src/cli.ts` `check --plan` with `src/braids/plan.ts` `planNotes` (a dropped braid's row is noted "mark the row dropped"), `src/braids/branches.ts` `loadOpenBraids`, `src/commands/braids.ts` (`--open`, `--links`), `src/board/failure.ts`, `src/board/steerer.ts`, `src/board/model.ts` (derive, braidLane, a Done braid's asks, the long-turn flag).
- components, readers of dependencies (`dependencyBlock()`, only Done releases): `src/commands/coordinate.ts` `notReady` (`braid next`, a strand's `braid start`), `src/commands/start.ts` (a story's dependencies), `src/board/model.ts` (a strand's `waitingOn`).
- data: briefs written from now on carry the new words; `braid-requests` gains `backlog`, `planned` and `dropped` lifecycle events (`why` is public text, filtered by `scrub`).
- upgrade: older briefs read unchanged; an older braid CLI refuses a brief in the new words (`status must be one of Outline, To Do, In Progress, Done`) and skips the new events, so every machine that runs agents needs this CLI before such briefs merge (docs/braids-format.md says so).
- docs: docs/braids-format.md (status field, lifecycle events and rule, list/backlog/drop/next/start/new/edit/check), docs/cli.md (commands table, examples, error text), docs/board.md (stored words, To Do and Done rows, rules 1, 7, 9, stalls), docs/decisions.md D0162.1, the CLI help text.
- client communication: none until 0162/F changes the skills.

## Verified

- Every word reads, writers write the new five: test/stored-statuses.test.ts tests 1–2; `node dist/cli.js check` on this repository: `braids OK: 156 braids, 295 strands`, exit 0.
- backlog/drop record events, read at once, refusals: test/stored-statuses.test.ts tests 4–5; CLI smoke above.
- undo and list --dropped: test/stored-statuses.test.ts test 6.
- check names a brief behind its record: test/stored-statuses.test.ts test 7 (dropped event, stored Planned); CLI smoke.
- `check` costs 3 git processes, the board's check none: log `Measured:` 2026-12-15; test/process-budget.test.ts and test/board-async.test.ts pass.
- Readers of finished and of dependencies, the drop guard: test/stored-statuses.test.ts tests 8–10, test/start-clean.test.ts and test/launch.test.ts (the "dropped" tests; both fail without the fix, log `Fixed:` 2026-12-15).
- Worker gate (local, `npm run verify -- -Tests <110 files>` at the fix round): docs gate, typecheck and build passed; 1312 tests, 1311 pass, 513 s.
- The one local failure, `test/braids.test.ts` "usage errors exit 1": `view 0009` finds a braid 0009 because the fixture `test/fixtures/braids-repo` sits inside this checkout and braid reads this clone's `origin/plan/skills-diet-2`, which holds a braid 0009. It is local only: a CI clone has no `origin/plan/*` branches, and the test passed there (next bullet). Log `Found:` 2026-12-15.
- CI, the full suite: verify (ubuntu-latest) and verify (windows-latest) passed at f25922f4, run https://github.com/exones/braid/actions/runs/49600023396 (ubuntu 3m25s, windows 21m45s).

## Assumed or not checked

- not checked: the readers of finished with no test of their own (`pauses.ts`, `inputs.ts`, `unblocksOf`, accept's strand list, `failure.ts`, `steerer.ts`); they call the same `finished()` the tested readers do.
- not checked: two machines with skewed clocks ordering a drop and its undo (documented in D0162.1).
- not checked: the board UI's new badges in a browser (two badge lines in web/src/App.tsx; typecheck and build pass).
