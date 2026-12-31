A whole-project `braid clean` now lists Claude's scratchpads, the temporary folder each Claude chat gets, and with `--yes` removes those of braid's finished helpers that nobody touched for 7 days. **What it removes can't be got back.** A dry run first names every folder that would go. Claude's transcripts aren't touched.

- **Where.** The temporary folder Claude Code documents (`%TEMP%\claude`, `claude-<uid>` elsewhere, or the one `CLAUDE_CODE_TMPDIR` names), and in it only folders shaped as seen: 16 hex digits, then the chat's id. When the place isn't sure, or it is a link or another user's, nothing is listed or removed and a line says why.
- **Whose.** T3's database ties a chat to a thread by the chat's id. A helper's chat is tied to exactly one thread: a subagent of this project with the title of a worker, reviewer, researcher, sprinter or checker. Every other chat is only listed.
- **What goes.** The helper and its subagents have stopped, each of its runs ended 7 days ago or earlier, and no file is newer than that. One with a Git repository, with a file a text of the project names, or that can't be read whole is kept and named. If the database, the texts or origin can't be read, all stay.
- **The removal.** The folder is read again right before each one, and from the database the helper's thread with all that work for it, by id. Only the listed files go, links as links. Each is recorded with the pruned artifacts, and a stopped one is finished by the next run.
- **The list.** One line per folder of 100 MB or more, one for the rest, one that counts what isn't a chat's.
- **Time limits.** Looking through old folders and removing them have 30 s each in a dry run and 2 minutes each with `--yes`; sizes share the time the other sizes have. What is left goes to the next run, and a dry run names it as `may remove …: not looked through yet`. The limit also ends the walk it falls in; that folder then waits behind the others, and its size reads `at least`.

**For the recap of the PR into `main`:**

- Deletion is for good. There is no bin and no copy; `braid doctor` only shows what went.
- The board's hourly clean does it too, in every project with `clean-sweep: on`. It has no off switch of its own, and `artifacts-keep:` doesn't affect it.
- A helper whose last run failed or was cancelled counts as finished.
- It frees little in this project: 0.058 GB in 449 folders now, of the 1.6 GB measured in its old helpers' folders. The whole temporary folder held 42.5 GB on 2026-12-29, and most of it belongs to chats that are only listed.

## The listing on a real computer

Two read-only runs of `run/list-scratchpads.mjs` on the final code, 2026-12-31, the first with no size known and the second right after it. Each limited part has 30 s in a dry run, and both kept to it.

| Part | Limit | Run 1 | Run 2 |
| --- | --- | --- | --- |
| looking through old folders | 30 s | 8.2 s | 4.8 s |
| measuring, with sorting and writing the list | 30 s | 30.3 s | 30.2 s |
| reading the project's texts | none | 13.6 s | 11.2 s |
| T3's database (threads and chats, then which helpers run) | none | 3.7 s | 2.9 s |
| all | | 56.7 s | 49.7 s |

What the rule says of the 521 folders of helpers that ended 7 days ago or earlier, the same in both runs, all looked through:

| | Folders | Size |
| --- | --- | --- |
| would go | 449 | 0.058 GB |
| kept, a text names a file in it | 27 | 0.288 GB |
| kept, a Git repository in it | 45 | not in the line |

All folders, with the sizes known after each run (lower bounds):

| Chats | Folders | Run 1 | Run 2 | Not measured after run 2 |
| --- | --- | --- | --- | --- |
| this project's helpers, ended 7 days ago or more | 521 | 1.57 GB | 1.58 GB | 13 |
| this project's helpers, ended later | 235 | 0.37 GB | 1.26 GB | 72 |
| this project's helpers, end not known | 2 | 0 | 0 | 0 |
| other chats | 20,610 | ? | ? | 20,610 |

7,219 other files and folders lie there; 8 chats had 100 MB or more after run 2. This project's helpers are measured first, so the other chats' sizes stay `?` in the first runs, and measuring them all takes many. A size then holds for a week.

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
- The check before a removal reads by id, and refuses wherever the read of all threads does. That read passed when the run began, and what can have changed since is read again: the threads below the same root, those without a root, and every thread changed since. One of its queries has no index to use: T3 keeps none for scheduled tasks by thread, so that table is read whole.
- The folder names `scratchpad` and `tasks` alone cite nothing. `scratchpad/<file>` does, and `scratchpad/*` or `scratchpad/…` keeps every scratchpad of that braid. The artifact prune's rule is unchanged.
- `braid doctor` shows the removals with the pruned artifacts, instead of a record file of their own.

The change adds about 1,340 lines of code and tests against the expected 500, 580 of them tests; this round's read by id and its cases are about 300.

For later items:

- Most folders here belong to chats no helper of this project had, and braid never removes those. Claude Code deletes a scratchpad with its transcript, after `cleanupPeriodDays`; a shorter period there would free more than this rule does.
- About 7,000 folders lie directly in Claude's temporary folder, nearly all with one shape of name, so probably from one tool.
- One deletion with `--yes` has no time limit inside it: the 2 minutes are asked between two folders, so a huge one runs past them.
- The artifact prune and this list each read the project's texts once (11 to 14 s here); one read could serve both.

Needs the user: none

## Impact

- components: `braid clean` without a number, and so the board's hourly clean where it is on; `braid doctor`'s label for deletions. Shared code (`git grep` for each name in `src` and `test`): `measure` is also called by `src/commands/doctor.ts`, and its new options are off there; `citations` and `isCited` have no other caller than clean, and the artifact prune's rule is unchanged without the new arguments (a test); `filesUnder` without `stop` walks as before; `StoredThread` gained `project`, which `src/board/orphans.ts` doesn't use; `readStoredThreads` asks the same queries as before, now shared with the read by id; `sweepCounts` and `sweepNames` in `src/board/sweep.ts` read the new lines.
- data: files in Claude's temporary folder are deleted for good, by the rule above. `~/.braid/sizes.json` gains an entry per chat folder (about 21,000 here), dropped when the folder is gone; one the limit cut short is marked `partial` and measured again next time. `.braid/pruned-artifacts.json` keeps its format; its entries may now be named `scratchpad …`. T3's database is only read.
- tests: every test's `CLAUDE_CODE_TMPDIR` is a scratch folder and `CLAUDE_CONFIG_DIR` is unset (`test/support/git-pin.ts`); the synthetic T3 database has more of T3's columns, indexes and `NOT NULL`s, so the case of a run without a thread in `test/thread-folders.test.ts` now uses an empty id, and a provider thread stands for one with none (that file ran only on CI).
- docs: the files listed above.
- client communication: the README line for users; no skill changed.

## Verified

- The rule, with a dry run first, on scratch repositories, a scratch temporary folder and a synthetic database: `braid gate -- npm run test -- test/clean-scratchpads.test.ts` gave `tests 17, pass 17, fail 0` on Windows. Only this file was run here.
- Each of the 20 kept cases is kept by its rule alone, and four safeguards of the removal fail the test when switched off: log, `Measured:`, 2026-12-31.
- Junctions, a dangling one too, go without their target's files: the test "a link or junction in a scratchpad goes as a link", on Windows.
- The read by id before a removal keeps the folder in 26 cases of a change since the look (a run again, new subagents, a second thread, the database missing, locked or changed, and others), 11 of them through a whole `clean --yes`, and says what the read of all threads says: the test "the read by id before a removal keeps the scratchpad in every case". It fails with any one of the three ways to find a new subagent switched off: log, `Decided:`, 2026-12-31.
- The queries about chats, and those before a removal, use an index on the synthetic database, but for the scheduled tasks: the two tests "… through T3's indexes".
- The time limits end a walk they fall in: the test "the time limits end a walk of a huge folder", and the two runs above.
- What the names `scratchpad` and `tasks` cite: the test "the names scratchpad and tasks alone cite nothing".
- The real listing's figures: `run/list-scratchpads.mjs`, log, `Measured:`, 2026-12-31.
- The type check passes: `braid gate` (`npm run typecheck`) ended with exit code 0. It runs no tests.

## Assumed or not checked

- not checked: how long a real `--yes` run takes. The read by id hasn't run on T3's real database either; only its queries' plans and the declared columns were looked at there. The 2-minute limit holds between two removals.
- assumed: T3 writes a thread's `updated_at` with every change of it. A new subagent with another root than its parent's is found only by that.
- assumed: the other suites, and the links on Linux, pass. CI on the PR is the proof; its result wasn't known when this was written.
- inferred: the two folder levels are the same on Linux and macOS. Claude's documentation doesn't give them; with others nothing is listed as a chat's or removed.
- not checked: a managed Claude setting, or a T3 provider with a Claude configuration folder of its own, that moves the temporary folder. Those chats aren't found, so they aren't listed.
- The listing took its threads from one query by project and counted a thread as going on only by its own runs; clean itself uses `readStoredThreads` and `childGoesOn`.
- not checked: `braid clean` on a real project; the task forbids it.
