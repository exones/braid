# 0172: The board's idle nudge sees running braids and backs off

## What changed

- A PM is not idle while one of its programme's braids (or the programme itself) has an open wait, timed or on another braid. Since 0171 (merged into this branch) `braid wait --for pm` puts the braid in the programme's line instead, which does not count: the PM has it to start. A PM's-go record written before 0171 still counts until its until time passes.
- A running worker outside this checkout's worktree folder is now recognised by its thread title (repository name and braid number). The folder match still comes first.
- After a nudge, a PM turn alone no longer re-arms it. It is re-armed when the programme changes: a braid starts, stops or finishes, a request or wait opens or ends, a hold, or the plan's `next` line. A PM turn also brings back neither the stall nor its push; a PM turn that fails or is interrupted re-arms. While T3 or GitHub is unread the programme's clock neither starts nor stops.

Why: a PM got the nudge about 9 times in 4 hours while its braids were busy.

Differs from the brief: coordinators were already recognised from a folder named unlike the repository, because titles are matched by the `origin` repository name. Only running workers were missed. So the coordinator part of the new test passes before and after, and the worker part fails before.

The brief asked that a wait for the PM count too; after 0171 only an old PM's-go record does.

## Validation

See Verified. Docs: `docs/board.md` (nudges, the waits badge's "Still stalls", N running, working and stalled, agents of an item) and `docs/decisions.md` (D0172.1, and D0162.4 narrowed) updated. Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/autonomy.md, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md, the CLI help.

For later items: none

Needs the user: none

## Verified

- An open wait holds the nudge off, a PM turn doesn't re-arm it and a state change does, and a running worker outside the folder is seen: tests in `test/board-nudge.test.ts`. On the old `src/` the first three failed (`node --test test/board-nudge.test.ts`: 21 tests, 18 pass, 3 fail); on the new code they pass.
- The full worker gate exited 0 before the merge of main (1410 tests, 1410 pass). After the merge, the quick gate on the board, programme, queue, sprinter and related test files (`Verify.ps1 -Tests`, the picker suggested every test because shared files changed) exits 0: 661 tests, 661 pass, 0 fail, 0 skipped.

## Assumed or not checked

- assumed: the reported project's `origin` names the repository `everix`; its checkout was not read. If it doesn't, its coordinators still go unseen.
- inferred: the reported nudges stop with these changes; not replayed against that project or a live board.

## Impact

- components: the board's idle nudge and stall for programmes; running workers outside the worktree folder now also show as their item's agents (and so get its hold and pause texts).
- data: `.braid/broke.json` gains `<key> stalled state` for a nudged PM, which keeps its `nudged` key past the stall's end, and `<key> stalled quiet` once a PM turn ended it.
- upgrade: an existing `broke.json` works as is; an older board ignores the new key.
- docs: `docs/board.md`, `docs/decisions.md` D0172.1 and D0162.4.
