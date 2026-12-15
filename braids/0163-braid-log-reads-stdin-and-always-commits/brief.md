---
id: '0163'
title: "braid log reads a lone - from stdin and can commit its entry"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Two `braid log` bugs reported by another project's coordinator (leftovers 2026-12-13-1549 and 2026-12-14-apxz):

- **1549.** `braid log <id> --thread <t> -` takes the lone `-` as the entry text and writes an empty `-` bullet without a warning, while `--file -` and `braid accept --log -` read stdin. It happened 21 times in one item's log over two days before anyone noticed.
- **apxz.** `braid log <id> --thread <t> --file -` prints `Logged <id>: <file>` and leaves the entry only staged. That is the documented behaviour (`src/commands/logs.ts`: "stages its file with git add and never commits"; the worker skill commits it with the next commit), but a coordinator logging `Decided:` lines on its braid branch has no next commit, so its entries sat staged until someone committed them by hand. The output never says it only staged.

## Already decided

- A lone `-` as the text positional reads stdin, exactly as `--file -` does (empty stdin is refused as empty text is today).
- `braid log` keeps staging by default (workers commit it with their work). Its output says so: `Logged <id>: <file> (staged, not committed)`.
- New `--commit`: commit the log file alone (`docs(braids): log <id>`) and push the current branch, for a coordinator on its braid branch. It refuses, changing nothing, when other changes are staged, and says which. A failed push says the commit is local and how to push.
- Skills are not changed here (they wait for 0162/F); the report proposes the skill line (the coordinator logs with `--commit`) under "For later items".
- Help text (`src/cli.ts` and the usage line) and `docs/cli.md` describe both.
- Tier S fast lane: one PR into main, the user merges.

## Completion

- [x] `braid log <id> --thread <t> -` with text on stdin writes that text; with empty stdin it refuses
  Proof: tests, and the output in a throwaway repository.
- [x] Without `--commit` the output says the entry is staged and not committed; with `--commit` the log file is committed alone and pushed, and other staged changes make it refuse with their names
  Proof: tests on a temporary repository with a remote.
- [x] Help text and docs/cli.md describe the lone `-` and `--commit`
  Proof: the diff.
- [x] The worker gate from BRAID.md passes
  Proof: its summary line in report.md.
- [x] report.md written with `## Verified` and `## Assumed or not checked`
  Proof: report.md in the PR.
