# 0162/B report: the queue is one ordered list in the plan file

## What changed

- **The queue is `queue:` in the plan file** (`src/braids/plan.ts`). It is a list of `<braid number> [<ISO time it was queued>]` items, read as `plan.queue` (`{ braid, since }`). A plan without `queue:` reads as an empty line. `parsePlan` refuses an item that is no braid number, one listed twice, or one in no row; `braid check --plan` also refuses one whose braid is known in the working tree and isn't Planned. `setQueue` rewrites only the `queue:` key and its items, or adds the key as the last line of the front matter. It keeps the line endings and a byte order mark.
- **The `pm/<slug>` writer** (`src/braids/planqueue.ts`, `editQueue`) goes through `writeBranch`, so it gets the fetch, the one commit, the push with 0164's `GIT_LFS_SKIP_PUSH`, and the redo on a moved tip. Its commit subject is `docs(pm): <slug> <change>`. The PM keeps `pm/<slug>` checked out in its own worktree. `writeBranch` refuses to move such a branch, so it has a new option `checkedOut: "remote"`: the commit is made on the remote tip and pushed, and only `origin/pm/<slug>` moves. The PM's branch and worktree are left alone, and a `note:` says to pull there. Offline that write is refused. The plan readers (`src/board/plans.ts`) now read `origin/pm/<slug>` when it is ahead of the local branch (one `merge-base --is-ancestor`, only when the two tips differ), so the board sees a queue change at once.
- **Commands** (`src/commands/queue.ts`):
  - `braid queue <n> [--at k]` puts a braid in the line. It is refused for a strand id, a braid in no running programme's rows ("no programme runs <n>: start it with braid launch or the board's Start"), a braid not Planned (read through `live`, as `braid backlog` reads it), or one already in the line.
  - `braid unqueue <n>` takes a braid out of the line.
  - `braid queue` lists each line: place, braid, title, since. A last line counts the braids waiting mid-way for the PM's go.
  - `braid queue --order a,b,c` reorders a line; it must name each braid of the line once.
  - `braid queue --take [--programme]` prints the first braid on stdout and removes it.
  - `braid launch` takes a braid that is still in a line out of it (`unqueueOnStart`).
- **`braid wait`** (`src/commands/waitfor.ts`) writes three kinds of wait:
  - `--for pm` writes 0145's queued record, through the old code, now `pmWaitCommand`.
  - `--for <braid>` calls `braid ask <id> --to <braid> --done-when braid:<braid>`.
  - `--until <time>` calls `braid ask <id> --to self --done-when time:<iso>`.
  - `--lift [--by]` ends the PM wait. `braid wait` alone lists every open wait.
  - The words are optional, and `--thread` (or the host's thread id) is required.
- **`braid ci <n>`** is the CI wait (`src/commands/wait.ts`, usage renamed).
- **Old forms still work and name the new one** on stderr:
  - `braid queue <n> "<what>" --for pm` and `braid queue <n> --lift` (`oldQueueForm`).
  - `braid ask --to <braid>` and `braid ask --to self` (`oldAskWait`).
  - `braid wait <n>` without `--for`, `--until` or `--lift`: the CI wait, with a note naming `braid ci`.
- **Full thread ids** (leftover 2026-12-14-qbnw): the `braid wait` table, `braid status`'s paused/held line (`statusLine`), `braid resume`'s lines and the board's pause box now print the whole thread id. An 8-character id couldn't reach the thread.
- **CLI help** for `queue`, `unqueue`, `wait` and `ci`.

## Why

These are 0162's decisions 7, 9, 11, 16 and 17 (answers fancy-otter-4xu5 and round-pebble-f9l5). The remote-only write is logged as `Decided:` and recorded as D0162.3.

## Validation

- New `test/plan-queue.test.ts` (7 tests) runs on a temporary repository with a bare remote and `pm/demo` checked out in a PM worktree. It checks each command's resulting `queue:`, the commit subject, and that the commit's diff changes only `pm/demo.md` and only queue lines. It also checks that the PM's branch and worktree don't move, that the readers take `origin/pm/demo` and then `pm/demo` after the PM pulls, and the empty take. The concurrent case uses a pre-push hook that makes the PM push a digest change during the queue's push: both changes are kept, the queue commit lands on top, and the digest line is the PM's. The file also covers the refusals with their texts, the old `braid queue` forms with their notes, and `braid wait --for <braid>` / `--until` records (the same fields `braid ask` writes). It copies a printed thread id into `--thread`, parses plans with and without `queue:` along with the bad lines, and runs `braid check --plan` refusing a queued Working braid.
- `test/queue.test.ts` (0145's tests) runs against `braid wait --for pm` / `--lift` / `braid wait`.
- `test/board-wake.test.ts` has a new wake test: a `--for <braid>` wait and an `--until` wait are woken by the running board's waker, with the same texts as the `braid ask` waits.
- `test/wait.test.ts` covers `braid ci`, and `braid wait` still running the CI wait with its note.
- Updated pins of 8-character thread ids in `test/pauses.test.ts` and `test/pm-requests.test.ts`.

## Docs

- Updated:
  - `docs/cli.md`: the queue, unqueue, wait and ci rows.
  - `docs/braids-format.md`: the plan file's `queue:` and the queued record's writer.
  - `docs/board.md`: the PM's go is written and lifted by `braid wait`.
  - `docs/autonomy.md` and `docs/development.md`: `braid ci`.
  - `docs/getting-started.md`: `braid ci` under `ci: all`.
  - `docs/decisions.md`: D0162.3.
  - The CLI help in `src/cli.ts`.
- Unchanged:
  - `README.md`: it names none of these commands.
  - `docs/roadmap.md` and `docs/decisions-history.md`: their mentions are history.
  - `docs/npm-distribution.md`.
  - `docs/getting-started.md` line 27: the installer's `braid wait 9999` check still exits 2.
- The plan fields' "one source" is the braid-pm skill's `references/plan-format.md`, which this strand doesn't edit (skills are the user's). See "For later items".

## Open

- The gate's picker suggested every test (`src/cli.ts` is shared), so the gate ran an explicit set of 69 files, listed below. CI runs the full suite.
- An older braid CLI or board reads a plan with a `queue:` key as unreadable ("unknown key: queue"). As with 0162/A's status words, every machine that runs a board or a PM needs the new CLI before a queue is written.

For later items:
- 0162/F (skills):
  - braid-pm's `references/plan-format.md` gets `queue:`.
  - braid-pm says to pull `pm/<slug>` before every plan edit (a queue write lands on `origin/pm/<slug>` while its worktree has the branch).
  - The runner takes with `braid queue --take --programme <slug>`.
  - Coordinators use `braid wait <n> --for pm|<braid>|--until` and `braid ci <n>` in place of `braid queue … --for pm`, `braid ask --to <braid>|self` and `braid wait <n>`.
- 0162/E: `editQueue` is synchronous. The board's drag and drop wants an async variant (`writeBranchUnlockedAsync` under `lockedBranchAsync`) with the same `op`.
- 0162/D: the Queued lane reads `plan.queue` (`readPlans`). The waits badge can reuse `waitsOn` in `src/commands/queue.ts` ("the PM's go / braid 0158 / until 14:00Z").
- `scripts/Install-Skills.ps1` could check `braid ci 9999` once installed CLIs all have it. `braid wait 9999` still exits 2, with a note on stderr it discards.
- `braid launch`'s stderr still says `lifted the queue of <n>` for the PM wait. That wording could become "lifted the wait" with 0162/F.

Needs the user: none

## Impact

- components:
  - The `braid` CLI: `queue`, `unqueue`, `wait`, `ci`, the old forms' notes, `check --plan`, `launch` taking a braid out of a line.
  - The board: `readPlans` picks `origin/pm/<slug>` when it is ahead.
  - The pause box and `braid status` print whole thread ids.
  - The record branches: braid now commits to `pm/<slug>`, only its `queue:` lines.
  - `writeBranch` gained `checkedOut: "remote"`. Its five callers (`branch.ts`, `lifecycle.ts`, `pauses.ts`, `requests.ts`, `planqueue.ts`; `rg "writeBranch(Unlocked)?(Async)?\("`) keep the default, which refuses as before.
  - `readPlans`/`readPlansSync` have 12 callers (`rg "readPlans(Sync)?\("`). All read the same `PlanRead` with a new `plan.queue` field, and the local ref still wins unless the remote contains it.
  - `statusLine`/`pauseBox` are read by `board.ts`, `coordinate.ts`, `pauses.ts`, `t3.ts` and `words.ts`, which now carry the whole thread id.
- data:
  - The plan file's new `queue:` key, and braid-made commits on `pm/<slug>` (`docs(pm): <slug> queue …`).
  - The request records written by `braid wait` are byte-for-byte the kinds `braid queue --for pm` and `braid ask` wrote.
- upgrade:
  - A plan without `queue:` reads as before.
  - An older CLI or board refuses a plan that has `queue:`.
  - Every old command form still works.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/getting-started.md`, `docs/decisions.md` (D0162.3) and the CLI help.
- client communication: running coordinators and the PM learn the new verbs through 0162/F's skill change. Until then, their old commands keep working and print the new names.

## Verified

- Each queue change is one pushed commit to `pm/<slug>` changing only queue lines; the PM's worktree is left alone: `test/plan-queue.test.ts` "queue, --at, --order, unqueue, --take and a start each leave the expected line …" (diff lines checked against `^[-+](queue:|  - \d{4}( \S+)?)$`; `git log -1` subject per change; PM `HEAD` and `git status --porcelain` unchanged).
- A concurrent push is redone, not lost: `test/plan-queue.test.ts` "a push the remote refused because the PM pushed meanwhile …". The hook's digest change is on the remote, and `git log -2` reads queue then digest.
- Refusals: `test/plan-queue.test.ts` "refusals change nothing …" covers a strand, no programme, not Planned and already in the line, plus unqueue and order refusals, with the remote tip unchanged.
- The wait records and the wake: `test/plan-queue.test.ts` "braid wait --for <braid> and --until write …", `test/queue.test.ts` (0145's tests on `braid wait --for pm`), and `test/board-wake.test.ts` "braid wait --for <braid> and --until (0162/B) are woken …".
- `braid ci` and the old `braid wait`: `test/wait.test.ts` "the CLI exits 2 on an error … names braid ci".
- Full thread ids: `test/pauses.test.ts` (status line, due line), `test/pm-requests.test.ts` (held line), the `braid wait` table in `test/queue.test.ts`, and a printed id copied into `--thread` in `test/plan-queue.test.ts`.
- A plan without `queue:` still reads: `test/programmes.test.ts`, `test/programme-close.test.ts` and `test/sprinters.test.ts` pass (today's plan fixtures), plus the parse test in `test/plan-queue.test.ts`.
- The worker gate: `npm run verify -- -Tests <69 files>` exited 0 in 8 minutes: `ℹ tests 832 ℹ pass 832 ℹ fail 0` (docs-gate passed, typecheck passed). The set is every test file matching the changed areas (`readPlans|plans\.js|parsePlan|check --plan|plan OK|writeBranch|gitbranch|queue|statusLine|pauseBox|resumeCommand|launch\.js|waitCommand|commands/wait|helpText|cli\.md|"ask"|askCommand|by coordinator|thread\.slice`) plus `startup-modules` and `quiet-warnings` (module loading and stderr of CLI runs). Added beyond the picker's "every test": none. Dropped: every file with no reader of the changed code.

## Assumed or not checked

- inferred: the board's async plan read (`readPlans`) picks `origin/pm/<slug>` like the synchronous one the tests exercise. Both call the same `chooseRefs`, and only the `merge-base` runner differs (`gitAsync` vs `gitSync`).
- not checked: a real PM worktree on another machine pulling after a queue write. The test pulls in the same repository.
