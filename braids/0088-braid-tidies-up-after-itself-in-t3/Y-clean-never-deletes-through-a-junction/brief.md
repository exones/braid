---
id: '0088/Y'
title: "clean never deletes through a junction that names a volume"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
---

## Goal

`braid clean` never deletes a file outside the folder it removes, also when the folder holds a Windows junction that names its target by volume (`\\?\Volume{guid}\…`). Today it follows such a junction and empties the folder behind it, without a word.

Expected size: about 60 lines in 4 files, most of them tests.

## Start here

- `src/braids/delete-folder.ts`, `remove`: it asks `lstat` whether the path is a folder. For a volume junction Node's `lstat` says folder and not link, so the walk goes into it. The entry `readdir(…, { withFileTypes: true })` gives says link. A junction with a drive letter is safe today.
- The PM's live check of PR #876 at fb2f62d7 ran it twice on Windows: a reported reviewer's checkout with an ignored `node_modules`, in it `mklink /J pkg` to a folder outside by its volume name, then `braid clean 0001/A --yes`. The outside folder was empty afterwards. It happens in checkouts with and without submodules.

## Change

- Before the delete goes into a folder it is certain that it is one: neither `lstat`, the parent's `readdir` entry nor `readlink` calls it a link. A link goes as a link; its target is never opened. This also holds for `first` (`removeFirst`), for every folder on the way, and for the folder itself.
- What can't be told for certain is not entered and stays, and the run says why the folder stays.
- Names that aren't text stay as they are handled today (bytes, outside Windows).

## Already decided

- The PM, 2026-12-31 (noisy-window-pb1g, "B"): fixed before the merge, because what is lost can't be got back and nobody notices it.
- Nothing else goes in: no leftover, no suggestion, no wording round.
- Read by the coordinator, not run: the scratchpads and the artifact prune go by `readdir`'s entries (`filesUnder`, `pruneEmpty` in `src/braids/artifacts.ts`), so they don't enter such a junction. `removeLinks` in `src/braids/remove-worktree.ts` and the orphan folders' `rmSync` in `src/braids/leftovers.ts` don't use this function: look once whether they can delete a file behind such a junction and report it; change them only if they share the function.

## Out of scope

- Other deletes, and anything the live check only remarked on.

## Completion

- [x] A junction that names its target by volume goes as a link, and the files behind it stay, in a checkout with and without submodules
  Proof: a test on Windows that makes such a junction in an ignored folder, runs the removal, and finds the outside file whole and the checkout gone; it fails on the code before the fix. It is skipped with a reason where the system doesn't allow such a junction, and CI's Windows log shows whether it ran.
- [x] What can't be told for certain is not entered and keeps the folder, with the reason
  Proof: a test with an entry whose kind can't be read.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI's full suite is the proof of the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `delete-folder.ts`: one `kind()` that goes into a folder only when `lstat`, the parent's listing and `readlink` all call it no link; a junction goes by `rmdir` (`unlink` gives `EPERM`), what can't be told throws. Used by the walk, `removeFirst` and the folder itself.
- Tests in `test/clean-stopped-submodules.test.ts`: a volume junction (Windows) and an injected `readlink` failure.
