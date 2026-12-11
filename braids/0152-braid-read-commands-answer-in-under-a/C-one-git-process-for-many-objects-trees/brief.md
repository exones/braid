---
id: '0152/C'
title: "One git process for many objects: trees and the inbox"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0152/A']
order: 30
---

## Goal

The commands that read braids from branches and the inbox (`list`, `inbox`, `view`, `check`, `requests`, `autonomy`) read all the objects they need through one `git cat-file --batch` (and a fixed handful of other git calls), not one `git` process per file. `list` drops from about 500 git processes to under 10.

Expected size: about 400 lines in 8 files.

## Start here

- `src/braids/gitio.ts`: `catBatchSync` exists already and is used by `lifecycle.ts`, `requests.ts` and `branches.ts` in places.
- `src/inbox/branch.ts`: line 55 reads every inbox entry with its own `git cat-file blob` (the 500 processes of `list` and `inbox`); the async reader below it already batches.
- `src/braids/branches.ts`: `gitTree` (around line 143) reads each blob with its own `cat-file blob`; `loadLiveBraids` and `braidBranches`.
- `src/braids/gitbranch.ts`, `src/braids/autonomy.ts` (one `ls-tree` and `show` per file), `src/braids/numbers.ts`, `src/trace/record.ts`: other per-object readers.
- 0152/A's trace switch: run each command with it to see which processes remain and why.

## Change

- The synchronous readers above take their texts from one `catBatchSync` per command, or per small fixed group, instead of per file. Listing calls (`ls-tree`, `for-each-ref`) are combined where one call can answer for many refs.
- Lower each changed command's budget in 0152/A's process-budget test to its new count.
- Shared: `src/braids/branches.ts`, `src/braids/gitio.ts`, `src/inbox/branch.ts`, used by nearly every command and by the board's synchronous paths.

## Already decided

- Related to 0151 (strand ids go past Z: AA to ZZ, a fast-lane story): it changes the strand-letter patterns in `src/braids` (`numbers.ts`, `branches.ts`, `store.ts`, `brief.ts` and others). This strand starts only after 0151 has merged into `main` and `main` has been merged into the braid branch.
- Output and behaviour unchanged, checked with 0152/A's output check on both repositories. An object that is missing or fails to read is reported the same way as before (the error text and exit code), checked by a test with a corrupt or missing object.

## Out of scope

- History (`git log`) reads of `status` and `facts`: 0152/D.
- GitHub calls: 0152/E.

## Completion

- [x] `list`, `inbox --no-fetch`, `view`, `check`, `requests` and `autonomy` each start at most a fixed small number of git processes, independent of the number of braids and inbox entries
  Proof: the process-budget test with lowered budgets passes on the small fixture; the benchmark's process counts on this repository and the large fixture are equal or nearly so (a count that grows with the fixture's size fails it).

Moved by the coordinator (2026-12-12): the under-1-s target for these commands is carried by 0152/E (GitHub reads) and a new strand for the working-tree read and the remaining per-command time; this strand delivers the process counts.
- [x] Output unchanged, including for a missing or unreadable object
  Proof: 0152/A's output check on both repositories, no differences; a test with a missing blob passes before and after with the same message.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
