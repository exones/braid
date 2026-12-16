# 0172: The board's idle nudge sees running braids and backs off

## What changed

- A PM is not idle while one of its programme's braids (or the programme itself) has an open wait, timed or for the PM's go. A PM's-go wait stops counting once its until time passes.
- A running worker outside this checkout's worktree folder is now recognised by its thread title (repository name and braid number). The folder match still comes first.
- After a nudge, a PM turn alone no longer re-arms it. It is re-armed when the programme changes: a braid starts, stops or finishes, a request or wait opens or ends, a hold, or the plan's `next` line. The stall still shows on the board meanwhile.

Why: a PM got the nudge about 9 times in 4 hours while its braids were busy.

Differs from the brief: coordinators were already recognised from a folder named unlike the repository, because titles are matched by the `origin` repository name. Only running workers were missed. So the coordinator part of the new test passes before and after, and the worker part fails before.

One consequence to know: an open-ended `braid wait --for pm` now silences the PM nudge until it is lifted, as the brief asked, although the PM is the one expected to act.

## Validation

See Verified. Docs: `docs/board.md` (nudges, working and stalled, agents of an item) and `docs/decisions.md` (D0172.1) updated. Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/autonomy.md, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md, the CLI help.

For later items: none

Needs the user: none

## Verified

- An open wait holds the nudge off, a PM turn doesn't re-arm it and a state change does, and a running worker outside the folder is seen: three new tests in `test/board-nudge.test.ts`. On the old `src/` all three failed (`node --test test/board-nudge.test.ts`: 21 tests, 18 pass, 3 fail); on the new code they pass.
- The worker gate (`braid gate`) exits 0: 1408 tests, 1408 pass, 0 fail, 0 skipped.

## Assumed or not checked

- assumed: the reported project's `origin` names the repository `everix`; its checkout was not read. If it doesn't, its coordinators still go unseen.
- inferred: the reported nudges stop with these changes; not replayed against that project or a live board.

## Impact

- components: the board's idle nudge and stall for programmes; running workers outside the worktree folder now also show as their item's agents (and so get its hold and pause texts).
- data: `.braid/broke.json` gains `<key> stalled state` for a nudged PM, which keeps its `nudged` key past the stall's end.
- upgrade: an existing `broke.json` works as is; an older board ignores the new key.
- docs: `docs/board.md`, `docs/decisions.md` D0172.1.
