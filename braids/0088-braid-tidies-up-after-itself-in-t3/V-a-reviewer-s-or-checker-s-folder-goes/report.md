`braid clean` now removes the folder of a reviewer or of a PM's checker as soon as it has reported, also while its item still runs. A worker's folder stays until its item is finished. The largest project loses 2.9 GB of disk per checkout, so waiting for the item was expensive.

- **Which threads.** A subagent whose every braid record is a reviewer's (for an item or a programme), or one without a record whose title starts exactly as braid gives a reviewer (`👀 <repo> <id> review: `) or braid-pm a checker (`🧭 <repo> pm check: <number> `). `braid clean <id>` and `braid clean <number>` look only at the item's recorded reviewers; the whole-project run also at the unrecorded ones and the programmes' checkers.
- **When it has reported.** Its last run completed, neither it nor a subagent of it goes on, and T3 handed the result of that run to its parent. A run that ended after the report counts as "hasn't reported" until its own result is handed over, also when its message was queued while the reviewer still ran.
- **What is checked.** The commit is on a branch of origin or at or behind a pull request's head, read from origin once per run; nothing is uncommitted, untracked, unpushed in a submodule, or stashed on a commit the checkout has been on; no other thread, record or item has the folder. Just before the removal T3's database and braid's record are read again. Whatever can't be told keeps the folder, and the line says why.
- **What stays.** The record and the `t3/…` branch, until the item is finished. The board still shows the reviewer.
- **If somebody writes to the reviewer later:** T3 makes its checkout again at the same place, on the thread's recorded branch (the local one, else the published one, else a new one from the project's base), and then runs the message. If it can't, it refuses the message. A checkout that was on a detached commit isn't put back on that commit. Read in T3's code, not tried.
- **Submodules.** A moved pointer to a pushed commit was already no work in clean; the test proves it for a reviewer's checkout and nothing was built for it.

Docs checked:

- `README.md`: updated (cleaning up after merges)
- `docs/cli.md`: updated (what it removes, what it never removes, a new section "A reviewer that has reported")
- the help text in `src/cli.ts`: updated (`clean`)
- `docs/decisions.md` and `docs/decisions-history.md`: updated (D0088.6; D0088.2 and D0088.4 point to it)
- `docs/braids-format.md`: updated (`braid clean`)
- `docs/roadmap.md`: updated (the line on braid 0159)
- `docs/board.md`: unchanged; its clean sweep and cleanup request refer to docs/cli.md for what goes and stays
- `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/npm-distribution.md`: unchanged; they don't name the rule

The change is about 800 lines of code and tests against the expected 450; the kept cases take most of the test file's 450 or so.

After the first review: every guard on the removal has a case that keeps the folder, and so has an item whose PR closed without a merge (both sides, through `braid clean <id>` and the whole-project run); T3's thread folders are normalised once per run instead of once per checkout asked; a queued message no longer counts as answered by the report before it; the `childGoesOn` line that `folderHeld` repeated is gone.

Decisions:

- The user, 2026-12-29 (wooden-chair-ozt6): "A reviewer's or checker's folder goes once it has reported, also while its item still runs, if nothing in it is unsaved or missing on the remote. A worker's folder stays until its item is finished." Recorded as D0088.6.
- The PM, 2026-12-30 (purple-carrot-pp8w), on an item whose PR closed without a merge: "Yes, it goes: the user's later words (wooden-chair-ozt6, 2026-12-29) cover it", limited to reviewers and checkers that have reported; the worker's folder, the branch and every other helper's folder stay. Recorded as an amendment of D0088.4.
- A checker is known by its exact title with a braid number; the repository name in a title isn't compared, because a renamed repository would leave its older reviewers' folders behind.
- "On the remote" is asked of origin itself, not of the local copies of its branches, which may name a branch that is gone.
- A stash made on a commit the checkout has been on, since it has been there, keeps the folder: git doesn't say which worktree a stash came from.

For later items:

- The braid skill's text on `braid clean` says a reviewer's checkout goes after the merge. If the user wants coordinators and PMs to run `braid clean <id>` after each review or check, that text and braid-pm's change (0088/F or the early PR).
- A few checkers have a title without a braid number (`pm check: PR 335 …`). They have no record either, so they keep the old rules. braid-pm could always put a number in the title.
- Archived reviewers from before T3 kept a result row (182 in this project) can't be shown to have reported, so they keep the old rules too.

Needs the user: none

## Impact

- components: `braid clean`, and so the board's hourly clean where a project turned it on (it runs the same command). `StoredThread` in `src/t3/thread-folders.ts` gained `title`; `git grep "StoredThread\|thread-folders" -- src test` finds one other reader in the product, `src/board/orphans.ts`, which doesn't use it. `childGoesOn` and `folderHeld` are unchanged.
- data: a reported reviewer's or checker's folder is removed earlier than before, with the files git ignores in it. T3's database is only read, by one more query (runs and subagents of one thread). `.braid/reviews.json` keeps its format, but has a new state: a record whose folder is gone while its item runs. Its readers (`git grep "loadReviews\|reviewsFile" -- src`): `braid clean` drops such a record once the item is finished, "already gone"; `src/commands/moves.ts` and `src/commands/requests.ts` compare the recorded path with where a thread works and don't open it; the other readers (the board, the queue, launch, the pace and trace code) use the record's id, thread and role, not its folder (`git grep` for `.folder` and `.kept` in them). A folder that is gone was already possible, when somebody removed it by hand.
- network: a `braid clean` that finds a reported reviewer asks origin for its branches and pull request heads, once per run.
- tests: `test/support/t3-store.ts` can write a subagent's result rows; opt-in, so the other suites that use the store give the same databases but for six more columns.
- docs: the files listed above.
- client communication: the README line for users; no skill changed.

## Verified

- The type check passes: `braid gate` (`npm run typecheck`) ended with exit code 0 and no error after `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`. It runs no tests.
- The rules hold on scratch repositories with a synthetic T3 database: `braid gate -- npm run test -- test/clean-reported.test.ts` gave `tests 11, pass 11, fail 0`. Only this file was run here.
- The tests fail when the rules are gone: with every new rule switched off at once in `dist`, 6 of the first 8 failed; with each guard of the review's finding 1 loosened alone (10 runs), and three more rules (3 runs), the file failed every time (log, `Measured:`, 2026-12-30).
- How T3 stores a report: log, `Found:`, 2026-12-30, from read-only queries.
- A result ends after the run it answers: in T3's database the newest delivered result of 3,622 threads ended at least 19 ms after the last run, except for 8 whose last run was asked for after the result, so a run that ended later has no result of its own yet. This was one read of the two tables whole, not a single indexed query as the brief's limits ask.
- CI at the first head, 38f83523: every check passed (`gh pr checks 863`).

## Assumed or not checked

- assumed: the other suites still pass. CI's full suite on the PR is the proof; its result wasn't known when this was written.
- not checked: the kept rules outside finding 1's guards (the parent's folder, the origin and submodule checks and the like) loosened one by one. Each case asserts its own reason, so a loosened rule should change that line.
- One guard is doubled: without `held`, the checkout clean runs in still stays, by `removeWorktree`'s own check ("it is this checkout"). It stays because the running-thread half of it has no double.
- not checked: `braid clean` on a real project, dry or real; the brief forbids it.
- inferred: what T3 does with a message to a thread whose folder is gone, from its installed code.
- inferred: the real titles and result rows of other projects look like this project's; one that looks different keeps its folder.
