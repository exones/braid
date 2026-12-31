# 0088/Y report: clean never deletes through a junction that names a volume

## What changed and why

`braid clean` emptied the folder behind a Windows junction that names its target by volume (`\\?\Volume{…}\`): Node's `lstat` calls such a junction a folder, so the delete walked into it.

`src/braids/delete-folder.ts` now goes into a folder only when `lstat`, the entry of the parent's `readdir` and `readlink` all call it no link (`kind`). This holds for every folder of the walk, for every step to one of `first`, and for the folder itself. Such a junction is removed with `rmdir` (`unlink` fails on it with `EPERM`); its target is never opened. On a Windows volume without reparse points (exFAT, FAT32) `readlink` fails with `EISDIR` for a folder, which counts as no link there (the review's finding). When the kind can't be told, the delete stops there, the folder stays, and the run says `braid can't tell whether <path> is a folder or a link, so it stays (<why>)`.

## Validation

Two tests in `test/clean-stopped-submodules.test.ts`: a volume junction in an ignored folder of a checkout with and without submodules, on the way to one of `first`, and in the folder's own place; a folder whose `readlink` fails, and one whose `readlink` fails with `EISDIR`. The first two fail on the old code; all pass now.

## The other deletes (read, not changed: neither uses this function)

- `removeLinks` (`src/braids/remove-worktree.ts`), run only when git's own removal leaves the folder: it takes a volume junction for a folder. It deletes no file (it touches nothing once it lists one), but behind such a junction that holds only links and empty folders it would remove those.
- The orphan folders' `rmSync` (`src/braids/leftovers.ts`): on Node 26.13 it removed a scratch volume junction and left the files behind it whole.

## Docs

- `docs/cli.md`: unchanged; "a Windows junction … goes as a link; what it points to stays" is now true for both kinds.
- `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text: unchanged.

For later items:
- `removeLinks` could go by the `readdir` entry too, so it never removes a link or an empty folder behind a volume junction.

Needs the user: none

## Impact

- components: `braid clean` and the board's sweep: what deletes a checked folder.

## Verified

- A volume junction goes as a link and the files behind it stay, with and without submodules; an unreadable kind keeps the folder: `braid gate -- npm run test -- test/clean-stopped-submodules.test.ts`, tests 31, pass 31, fail 0, skipped 0 (Windows, Node 26.13).
- Both new tests fail on the old `delete-folder.ts`: `node --test --test-name-pattern 0088/Y …`, tests 2, fail 2; the first with `ENOENT` for the file behind the junction.
- What Node says of such a junction: log, the `Found:` entry.
- Worker gate: `braid gate` (`npm run typecheck`, both `tsc` runs) exit 0.

## Assumed or not checked

- not covered, assumed: a folder that is another kind of reparse point (such as a cloud placeholder), which `readdir` also calls a link, now stays when it holds files (`rmdir` refuses it) where it was walked before; not tried.
- assumed: that a volume without reparse points answers `EISDIR` (from the review and libuv's mapping); tested with an injected error, on no such volume.
- not checked: what `git worktree remove --force`, used for a locked folder or submodules braid can't read, does with such a junction.
- not checked: the orphan folders' `rmSync` on Node 24.
- not checked here: the other tests of the delete (`test/clean-steps.test.ts` among them) and Linux; CI runs them.
