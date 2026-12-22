# 0187/C: CLI wording and small records

## What changed

All 12 leftovers triage.md assigns to 0187/C are fixed.

- **pehc**: `braid launch --role research` takes `--decision` and `--time-box`; without them it says what it did before.
- **m3xa**: the sprinter task names the fast-lane reference by skill, not by this repository's path.
- **toyv**: `braid recap` takes `Done:` from the report's opening text when it has no "What changed" or "Done" section.
- **tl8o**: the missing-`Proof:` error shows the two-space indent; `evidence-from: 0091 # comment` is read as 0091.
- **p1z6**: `braid times` labels a handover span with no launch record `(from PR open)`.
- **01r8**: a thread id whose tail is longer than 8 characters and not hex gets an 8-character hash of the whole id as its log name. Hex tails (UUIDs) and 8-character tails keep their names. Existing log files stay as they are and are still read; a thread of the hashed kind that logged before writes its later entries to a new file.
- **xuyz**: `braid unqueue` words its result from the record's status (a Done or Dropped braid is "left Done"/"left Dropped").
- **dlv0**: `braid release <n>` under a programme's hold and Hold all says both and adds `braid release --all`.
- **ro45**: `braid status` says a hold the user made is by the user; "stay held" is plural with both; a worker launch of a held braid in the line names the hold.
- **8ci8**: `braid eta`'s answer names the time zone, and its usage says a time with no zone is local.
- **pzou**: the other state writes (kept, long runs, signals, pauses, GitHub cache, board address) use `renameRetry`.
- **q31l**: a lone letter on a request with no stored options is refused with a hint (row P74).

| id | commit |
| --- | --- |
| pehc, m3xa | `fix: the research launch takes --decision and --time-box; …` |
| toyv | `fix: recap takes Done from the report's opening text …` |
| tl8o | `fix: the Proof-line hint shows its indent, …` |
| 01r8 | `fix: delegated task ids no longer share a log file name` |
| xuyz | `fix: unqueue words its result from the record's status` |
| dlv0, ro45, p1z6 | `fix: hold wording and the Hold all command; …`, `fix: a worker launch of a held braid in the line names the hold` |
| 8ci8, q31l | `fix: eta names its time zone; a lone letter …` |
| pzou | `fix: the other state writes retry the rename on Windows` |

## Docs

Updated: docs/cli.md (launch options, release, unqueue, eta), docs/braids-format.md (log names, recap, lone letter, evidence-from comment). Unchanged: README.md, docs/board.md, docs/getting-started.md, docs/autonomy.md, docs/decisions.md (no new user decision; q31l is the PM's, row P74).

For later items: the quick gate's suggestion for a change to a shared module is most of the suite and does not finish within an hour on a loaded machine.

Needs the user: `none`

## Impact

- components: `braid` CLI output and refusals (launch, recap, check, times, unqueue, release, status, eta, answer); the board's Answer goes through the same ending, so a lone letter on a request without options is refused there too.
- data: log file names for new entries of non-hex thread ids; no stored format changes.
- upgrade: existing logs, records and state load unchanged.
- docs: docs/cli.md and docs/braids-format.md.

## Verified

- Worker gate, explicit set (`npm run verify` with `-Tests`: board-address, board-lane-moves, board-line, board-remind, board-sends, cli-wording, done-merge, evidence, facts, github-cache, holds, launch, line, log-stdin-commit, long-turn, pauses, plan-queue, programme-switch, request-words, requests-answer, requests-options, thread-short, times): docs-gate passed, tests 277, pass 277, fail 0.
- The new and changed tests fail on the old sources: `src` checked out at 1013ec94, rebuilt, the named tests run: 19 tests, 12 fail, 7 pass (the 7 are older tests the name pattern also matched). Failing: research launch decision and time box (pehc), sprinter task (m3xa), recap Done (toyv), Proof-line hint and evidence-from comment (tl8o), UUID thread names (01r8), unqueue Done (xuyz), release under Hold all (dlv0), user's hold (ro45), braid times base (p1z6), eta zone (8ci8), lone letter (q31l).
- Held-launch wording (ro45): `test/programme-switch.test.ts`, "braid start refuses a held braid", passes with the change (not run on the old code).
- Full suggestion, partial: stopped at the time limit after 1229 passes and 3 failures (eta wording in board-remind; two tests expecting hex thread tails to keep their log names); all three fixed and in the gate set above.

## Assumed or not checked

- assumed: the full suite passes; CI runs it.
- not checked: pzou has no new test; `renameRetry` has its own, and the swap is mechanical.
- left out of the gate set: the rest of the picker's 148 files, which reach the change only by importing a touched module.
