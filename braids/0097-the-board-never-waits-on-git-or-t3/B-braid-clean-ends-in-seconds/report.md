`braid clean <n>` reads T3 over the stored sign-in and ends in seconds where it took more than a minute; a removal that stopped part-way is finished by the next run.

## What changed

- **T3 over the sign-in.** `readItem` goes through `readSnapshot`, and the `thread show` calls for the item's records and their parents through `signedShowRunner` (`t3_thread_read`). Without the sign-in the `t3` command line is used as before. A read that hit its limit starts no further T3 call, and every checkout it can't rule on is kept. Only `thread_not_found` means "no such thread".
- **With 0097/J (merged in).** The signed read lists the project once and reads by id every recorded thread that works or that the list doesn't name, other braids' old records included. What T3 doesn't answer is unread, never "nothing running".
- **A removal that stopped part-way** (folder without `.git`, its record still names it) is finished: folder, record and local branch go when what is left is committed or ignored. It stays when it holds uncommitted or untracked files (named in the terminal), submodules, or a lock other than T3's creation lock. Clean no longer runs `git worktree prune`; it drops only the record of the folder that is gone. Every `git status` lists all untracked files, and a link counts as work whatever it points at (`lstat`; a failed one keeps the entry), so a new folder holding only a link to nothing or to an empty file stays. A half-deleted folder git can't open a folder of (`could not open directory`, which git gives with exit 0) is kept as unreadable; that `status` runs with `LC_ALL=C`.
- **The public cleanup request** carries only reasons somebody gave a public text. Any other reason is published as "braid can't remove it", so a new one is private until it gets a text. git's error line, a lock's words and file, folder, submodule, branch and tag names stay in the terminal. The folder's own name and item are still listed, as before.
- **A worktree whose folder and the folder above it are gone** (a drive or share that isn't there) keeps its git record and branch. So does one you deleted together with its parent; `git worktree prune` drops it then.
- **A thread list page that gets no answer** is asked once more, at 15 s a call instead of 30 (`signedInThreads`). After 0097/J a signed-in machine asks for that list only when the signed read of the project failed first; the list pages every project and had no retry, so one dropped connection or slow page lost it. Which of the possible causes a field report hit isn't known.
- **"Its checkout is kept"** for a thread T3 gave no answer for is now said only when the folder is there; otherwise "the record".
- **The limit reaches the thread list.** `ListThreads` takes the read's signal and hands it to the client, so after the 60 s limit no further page and no second try is sent. Before, the list went on page by page and kept the command alive.
- **An answer without a thread** to `t3_thread_read` is no answer, not "no such thread", so it drops no record.
- **Review's small suggestions, both taken:** a relative `gitdir` in a worktree record is resolved, and a half-deleted folder's lock is read from its record.

## What stays

- **Without a thread list, a clean by id still asks other braids' old records one by one.** That rule belongs to 0097/K (a clean by id asks T3 only about its own threads); the PM agreed, and the first Completion box says what this strand delivers. With a list, a record is also asked about when its row doesn't say which tasks are pending.
- The line "T3 could not be read, so its checkout is kept" is unchanged here: 0088/K changes it on its branch and covers both a record that names no folder and a folder that is already gone. A folder that is still there when the line is printed is marked kept and not removed later in the run.

## Stopped part-way: the PM's questions

No git step and no delete in clean has a time limit, and progress is printed before a removal only (0097/G, braid clean says what it is doing and stops a stuck step). Where the field case hung wasn't measured. Not covered by the resume: a `git worktree remove` that failed on a held file (git has dropped the record), a stopped delete that left `.git`, and a record already pruned.

## Trial merge with 0088's branch

`git merge-tree --write-tree --name-only HEAD origin/braid/0088-braid-tidies-up-after-itself-in-t3`, run again on the final source and tests. Conflicts:

| File | How both rules go together |
| --- | --- |
| `src/commands/clean.ts`, imports | Keep both lists (`folderAway`, `nameless`, `publicWhy`, `STORE_SAYS`; `read.js` and `thread-folders.js`). |
| `src/commands/clean.ts`, `need` | 0088's `size` with this PR's `publicWhy(why)`: `{ path, why: publicWhy(why), line, item, size }`. |
| `src/commands/clean.ts`, `cleanCommand` head | Keep 0097/J's `wholeT3` and 0088's `CleanExtras`; `let w = first === undefined ? wholeT3(…) : …`. |
| `test/clean-leftovers.test.ts`, imports | Keep both (`scratch`; `useStore`). |
| `docs/cli.md` | 0088's "Which thread has a folder" paragraphs replace "Idle threads and an unreadable T3"; the cleanup request paragraph takes both additions. |
| `docs/decisions.md`, `src/board/t3.ts`, `src/braids/gitio.ts` | From the braid branch's other strands, not from this one. |

0088/N (clean sees new files whatever git is set to) fixes the same gap for whole worktrees with a pattern of its own (`UNOPENED`); the two patterns become one when both are in `main`. This PR changes neither its `git()` nor `submodules()`.

The same trial merge against `origin/braid/0088/N-clean-sees-new-files-whatever-git-is-set` conflicts in the files above and in `src/braids/remove-worktree.ts`: one hunk in `submoduleUnsafe`, where this PR adds the `kept` helper (keep it, together with 0088/N's lines around it; any reason 0088/N adds there is published as "braid can't remove it" until it goes through `kept` or `nameless`).

0088/N is to fix the link check in the same lines of `realChanges`; it had not pushed that when this was run.

Two things the merge won't flag: `remove-worktree.ts` merges by itself, but 0088 keeps `git worktree prune` after a removal in `removeWorktree`, which must stay removed (it drops half-deleted records); check the merged file. And 0088's orphan-folder reasons (`src/braids/leftovers.ts`) will be published as "braid can't remove it" until those that name nothing are passed through `nameless`.

## Docs

Updated: `docs/cli.md` (`braid clean <number>`, the thread list retry, the half-deleted row, the new "folder and the folder above it are gone" row, what the cleanup request publishes). Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

## Decisions

- User decision (lazy-forest-nsjl, 2026-12-22): "A. Yes, delete ignored files too, as a normal clean does". The half-deleted delete includes ignored files.
- The coordinator's, third round: item-only reads by id move to their own strand after 0088/K.
- User decision (ancient-banana-g9md): "accept the narrowed box; the rest is 0097/K" (the first Completion box).
- The retry sits in `src/t3/live.ts`, not in `src/board/t3-mcp.ts`, which 0097/D owns in its round; so only clean's and the one-braid read's whole list gets it.

For later items: **A record's parent thread that T3 doesn't answer for.** `braid clean` decides whether a recorded child's folder is its parent's checkout with `parentsCheckout` (`src/commands/clean.ts`). When T3 gives no answer for the parent thread it returns null, so the folder is judged as the child's own and can be removed; the parent's id is noted as unanswered, and nothing reads it. The same on `main`. The rule elsewhere is that an unanswered thread keeps the folder. Also: on a whole worktree, `assume-unchanged` or `skip-worktree` can hide a modification from `git status`, and `git worktree remove --force` deletes it (as before this PR). A dry run says "would remove" for a worktree under a lock other than T3's, and `--yes` then keeps it. The same one retry could serve the other list readers in `src/board/t3-mcp.ts`.
Needs the user: none

## Impact

- components: `braid clean` (whole project and by id) and the one-braid read (`readItem`), which takes the sign-in when there is one; `signedShowRunner` is new, `readSnapshot` has an optional `fallbackReviews`. `removeWorktree`/`worktreeKept` no longer prune (`rg "worktreeKept|removeWorktree" src`: clean and its check workers); `publicWhy` (callers: `clean.ts`, the check worker) is private by default. `signedInThreads` (callers: `clean.ts`, through it `readItem`) retries.
- data: the cleanup request on `braid-requests` gets different reason texts, so an open one is rewritten once. No format changes.
- docs: `docs/cli.md`.
- client communication: none beyond the docs.

## Verified

- CI on d78f26cbd, the final code ([run 51416177547](https://github.com/exones/braid/actions/runs/51416177547)): `verify (ubuntu-latest)` 2077 tests, 2075 pass, 0 fail, 2 skipped; `verify (windows-latest)` 2077 tests, 2076 pass, 0 fail, 1 skipped. In both logs the new tests ran and passed, none of them skipped: the thread list after the T3 limit, the answer without a `thread`, the link to a folder, the two link tests and the unopenable folder.
- 0097/B's gate before the merge of 0097/J and 0097/I: `npm run verify` on 3d9927c68: 1639 tests, 1639 pass, 0 fail. On 760230a00: `clean-leftovers` and `clean-request`, 41 pass, 0 fail.
- This round, new tests seen failing without their fix, on the working tree committed as fc7c0f0a0 (the retry moved to `src/t3/live.ts` before that commit): the whole locked worktree, the public-text rule, the gone parent folder, the relative `gitdir`, the page asked twice and the "record is kept" line failed without the source changes; the locked worktree with its folder gone failed with the `locked` guard removed. With the fix, the page and record tests passed, and the five in `clean-leftovers` passed.
- `braid gate -- npm run verify -- -Tests clean-item, clean-guards, t3-cli-signed-read, clean-unreadable, banned-words` on 2dc5d67bd: 46 tests, 44 pass, 2 fail. Both failures were this strand's own tests in `clean-item`: the fake project list named no records, so the signed read of 0097/J asked for each; and a 20 s time assert failed on a loaded machine (it passed alone). Both tests are changed in the next commit; 0097/J's tests are unchanged.
- The first of those two, run alone after the change: passed.
- `npm run typecheck` on the final source and tests (the fourth round's code): exit 0.
- `braid gate -- npm run verify -- -Tests clean-leftovers, clean-request` on 7b6957a9a, running when local tests were stopped and finished before the 13:20 limit: 46 tests, 46 pass, 0 fail.
- Timing, a big other project (log entries of 2026-12-22, made before the merges), a dry run of a finished item, signed in, CPU load 100 %, 188 records, each run once, nothing removed: installed braid 78 s with "T3 didn't answer within 60 s"; this branch 11 s, 6.0 s of it T3 over the sign-in.

## Assumed or not checked

- not checked: a Windows junction (not a symlink) to a folder inside a new folder.
- not run: the local worker gate on the final code (local tests were stopped by the user on 2026-12-23); CI is the full run.
- not seen: the tests of the fourth round, the link tests and the unopenable-folder test failing without their fix.
- not measured: the timing above after the merge of 0097/J, which reads more recorded threads by id.
- not checked: `LC_ALL=C` against a translated git; none was available.
- assumed: `t3_thread_read` gives the fields `thread show` does for a recorded thread; not compared on live data.
- assumed: a page lost while braid is blocked in git answers on the second try; tested against a stub server only.
- not checked: `--yes` in a real project.
