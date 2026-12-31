A whole-project `braid clean` now lists Claude's scratchpads, the temporary folder each Claude chat gets, and with `--yes` removes those of braid's finished helpers that nobody touched for 7 days. **What it removes can't be got back.** A dry run first names every folder that would go. Claude's transcripts aren't touched.

- **Where.** The temporary folder Claude Code documents (`%TEMP%\claude`, `claude-<uid>` elsewhere, or the one `CLAUDE_CODE_TMPDIR` names), and in it only folders shaped as seen: 16 hex digits, then the chat's id. When the place isn't sure, or it is a link or another user's, nothing is listed or removed and a line says why.
- **Whose.** T3's database ties a chat to a thread by the chat's id. A helper's chat is tied to exactly one thread: a subagent of this project with the title of a worker, reviewer, researcher, sprinter or checker. Every other chat is only listed.
- **What goes.** The helper and its subagents have stopped, each of its runs ended 7 days ago or earlier, and no file is newer than that. One with a Git repository, with a file a text of the project names, or that can't be read whole is kept and named. If the database, the texts or origin can't be read, all stay.
- **The removal.** The database and the folder are read again right before each one. Only the listed files go, links as links. Each is recorded with the pruned artifacts, and a stopped one is finished by the next run.
- **The list.** One line per folder of 100 MB or more, one for the rest, one that counts what isn't a chat's.
- **Time limits.** Looking through old folders and removing them have 30 s each in a dry run and 2 minutes each with `--yes`; sizes share the time the other sizes have. What is left goes to the next run, and a dry run names it as `may remove …: not looked through yet`. A walk already started finishes, as before.
- **The board's hourly clean**, where a project turned it on, runs the same command, so it removes these too.

**One box is open: the time of the listing.** Both runs on the real folder took about 118 s, against 30 s for each of the two limited parts. I fixed the cause I found after each run, but the task allows two runs, so the final code's time there isn't known. One more run of `run/list-scratchpads.mjs` would settle it.

## The listing on a real computer

Read-only, 2026-12-31, 30 s to look through old folders and 30 s to measure. Sizes cover only what was measured so far, so they are lower bounds.

| Chats | Folders | Measured after run 1 | After run 2 | Not measured after run 2 |
| --- | --- | --- | --- | --- |
| this project's helpers, ended 7 days ago or more | 521 | 1.14 GB | 1.19 GB | 349 |
| this project's helpers, ended later | 228 | 0.02 GB | 0.05 GB | 169 |
| this project's helpers, end not known | 4 | 0 | 0 | 3 |
| other chats | 20,489 | 2.09 GB | 3.14 GB | 14,891 |

- Run 1: 118.0 s (database 0.9 s, texts 19.3 s). Of 520 old folders it looked through 157: 135 would go (0.025 GB), 14 are kept for a cited file (0.17 GB), 8 for a Git repository.
- Run 2: 117.8 s (database 0.7 s, texts 8.9 s). It looked through 15: 11 would go, 1 is cited, 3 hold a repository.
- 7,193 other files and folders lie there; 10 chats had 100 MB or more.

Measuring every folder will take many runs: about 20,000 folders, and each run measures for 30 s, or 2 minutes with `--yes`. A size then holds for a week.

## Docs checked

- `docs/cli.md`: updated (the command's row, a new section "Claude's scratchpads", speed and progress, `braid doctor`)
- the help text in `src/cli.ts`: updated (`clean`)
- `docs/decisions.md`, `docs/decisions-history.md`: updated (D0088.8)
- `docs/board.md`: updated (what the hourly clean deletes and counts)
- `README.md`, `docs/getting-started.md`: updated (what `braid clean` removes)
- `docs/braids-format.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged; they don't say what else the whole-project run deletes, or point to the CLI reference

## Decisions

- The user, 2026-12-29 (wooden-chair-ozt6): "A", the rule quoted in the brief. Recorded as D0088.8.
- A whole scratchpad stays when a text names one file in it, as the brief says; the artifact prune keeps only the file.
- The last run may have failed or been cancelled: the brief asks that the agent has stopped, not that it reported.
- The braid's state doesn't matter, also as the brief has it.
- `braid doctor` shows the removals with the pruned artifacts, instead of a record file of their own.

The change is about 970 lines of code and tests against the expected 500, 400 of them the test file.

For later items:

- Most folders here belong to chats no helper of this project had, and braid never removes those. Claude Code deletes a scratchpad with its transcript, after `cleanupPeriodDays`; a shorter period there would free more than this rule does.
- About 7,000 folders lie directly in Claude's temporary folder, nearly all with one shape of name, so probably from one tool.
- The artifact prune and this list each read the project's texts once (4 to 19 s each); one read could serve both.

Needs the user: none

## Impact

- components: `braid clean` without a number, and so the board's hourly clean where it is on; `braid doctor`'s label for deletions. Shared code (`git grep` for each name in `src` and `test`): `measure` is also called by `src/commands/doctor.ts`, and its new options are off there; `citations` has no other caller than clean, and its pattern is unchanged without the new argument; `filesUnder` without `stop` walks as before; `StoredThread` gained `project`, which `src/board/orphans.ts` doesn't use; `sweepCounts` and `sweepNames` in `src/board/sweep.ts` read the new lines.
- data: files in Claude's temporary folder are deleted for good, by the rule above. `~/.braid/sizes.json` gains an entry per chat folder (about 21,000 here), dropped when the folder is gone. `.braid/pruned-artifacts.json` keeps its format; its entries may now be named `scratchpad …`. T3's database is only read.
- tests: every test's `CLAUDE_CODE_TMPDIR` is a scratch folder and `CLAUDE_CONFIG_DIR` is unset (`test/support/git-pin.ts`); the synthetic T3 database has two more columns and T3's indexes.
- docs: the files listed above.
- client communication: the README line for users; no skill changed.

## Verified

- The rule, with a dry run first, on scratch repositories, a scratch temporary folder and a synthetic database: `braid gate -- npm run test -- test/clean-scratchpads.test.ts` gave `tests 13, pass 13, fail 0` on Windows. Only this file was run here.
- Each of the 20 kept cases is kept by its rule alone, and four safeguards of the removal fail the test when switched off: log, `Measured:`, 2026-12-31.
- Junctions, a dangling one too, go without their target's files: the test "a link or junction in a scratchpad goes as a link", on Windows.
- Every query about chats and runs uses an index, on the synthetic database: the test "the questions about chats go through T3's indexes".
- The real listing's figures: `run/list-scratchpads.mjs`, log, `Measured:`, 2026-12-31.
- The type check passes: `braid gate` (`npm run typecheck`) ended with exit code 0. It runs no tests.

## Assumed or not checked

- not checked: the final code's time on the real folder (above). On 20,000 made-up empty folders everything but the walks took 1.1 s.
- not checked: how long a real `--yes` run takes. Each removal reads T3's thread tables again, as clean does for a worktree; the 2-minute limit bounds it.
- assumed: the other suites, and the links on Linux, pass. CI on the PR is the proof; its result wasn't known when this was written.
- inferred: the two folder levels are the same on Linux and macOS. Claude's documentation doesn't give them; with others nothing is listed as a chat's or removed.
- not checked: a managed Claude setting, or a T3 provider with a Claude configuration folder of its own, that moves the temporary folder. Those chats aren't found, so they aren't listed.
- The listing took its threads from one query by project and counted a thread as going on only by its own runs; clean itself uses `readStoredThreads` and `childGoesOn`.
- not checked: `braid clean` on a real project; the task forbids it.
