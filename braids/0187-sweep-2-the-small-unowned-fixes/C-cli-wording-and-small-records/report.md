# 0187/C: CLI wording and small records

## What changed

All 12 leftovers triage.md assigns to 0187/C are fixed.

- **pehc**: `braid launch --role research` takes `--decision` and `--time-box`; without them it says what it did before.
- **m3xa**: the sprinter task names the fast-lane reference by skill, not by this repository's path.
- **toyv**: `braid recap` takes `Done:` from the report's opening text when it has no "What changed" or "Done" section.
- **tl8o**: the missing-`Proof:` error shows the two-space indent; `evidence-from: 0091 # comment` is read as 0091.
- **p1z6**: `braid times` labels a handover span with no launch record `(from PR open)`.
- **01r8**: a log name keeps a thread id's first 8 characters only where the part after its last `:` is a full UUID (8-4-4-4-12 hex). Every other id gets an 8-character hash of the whole id, parent part included, so `20261222-a` and `20261222-b`, or `reviewer` under two parents, no longer share a file. Existing log files stay and are still read; a thread of the hashed kind that logged before writes its later entries to a new file. Shorter hex tails that existing tests relied on (the rule was not widened for them; the fixtures now use full UUIDs): `mcp:launch:abcdef0123` (done-merge), `mcp:launch:5d80964a34704ff9`, `mcp:launch:7c1e22b0aaaa`, `a1b2c3d4` (edit), `5d80964a-aaaa-bbbb`, `574f797f-8add`, `9a0c1b2d-0000`, `abcd1234` (log-stdin-commit). A shortened id passed by hand to `--thread` now gets a hash too.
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
| 01r8 | `fix: delegated task ids no longer share a log file name`, `fix: only a full UUID keeps its first 8 as a log name; …` |
| xuyz | `fix: unqueue words its result from the record's status` |
| dlv0, ro45, p1z6 | `fix: hold wording and the Hold all command; …`, `fix: a worker launch of a held braid in the line names the hold`, `test: a held, started braid in the line is refused as held` |
| 8ci8, q31l | `fix: eta names its time zone; a lone letter …` |
| pzou | `fix: the other state writes retry the rename on Windows` |

## Docs

Updated: docs/cli.md (launch options, release, unqueue, eta), docs/braids-format.md (log names, recap, lone letter, evidence-from comment), docs/decisions.md (D35, log names; former row in docs/decisions-history.md; the PM accepted this change to D35, request round-violin-9gdt). Unchanged: README.md, docs/board.md, docs/getting-started.md, docs/autonomy.md (q31l is the PM's choice, row P74: no new decision row). Checked for the old log-name rule in docs, README, the CLI help and code comments: none left.

For later items: the quick gate's suggestion for a change to a shared module is most of the suite and does not finish within an hour on a loaded machine.

Needs the user: `none`

## Impact

- components: `braid` CLI output and refusals (launch, recap, check, times, unqueue, release, status, eta, answer); the board's Answer goes through the same ending, so a lone letter on a request without options is refused there too.
- data: log file names for new entries of threads whose id doesn't end in a full UUID; no stored format changes.
- upgrade: existing logs, records and state load unchanged.
- docs: docs/cli.md and docs/braids-format.md.

## Verified

- Worker gate, explicit set (`npm run verify` with `-Tests`: board-address, board-lane-moves, board-line, board-remind, board-sends, cli-wording, done-merge, evidence, facts, github-cache, holds, launch, line, log-stdin-commit, long-turn, pauses, plan-queue, programme-switch, request-words, requests-answer, requests-options, thread-short, times): docs-gate passed, tests 277, pass 277, fail 0.
- The gate above ran before the review fixes.
- The new and changed tests fail on the old sources: `src` checked out at 1013ec94, rebuilt, the named tests run: 19 tests, 12 fail, 7 pass (the 7 are older tests the name pattern also matched). Failing: research launch decision and time box (pehc), sprinter task (m3xa), recap Done (toyv), Proof-line hint and evidence-from comment (tl8o), UUID thread names (01r8), unqueue Done (xuyz), release under Hold all (dlv0), user's hold (ro45), braid times base (p1z6), eta zone (8ci8), lone letter (q31l).
- Held-launch wording (ro45): `test/programme-switch.test.ts`, "a worker launch of a held, started braid in the line". It first gets the line refusal without a hold, then the hold's. With the hold check moved below the line check (temporary edit, rebuilt), it fails with `0010 has started and stands in the line of pm/demo …`; restored, it passes.
- Review fixes, gate with `-Tests` thread-short, log-stdin-commit, done-merge, edit, programme-switch, thread-check: docs-gate passed, tests 84, pass 84, fail 0 (about 49 minutes on a loaded machine). The collision cases are in `test/thread-short.test.ts`.
- Full suggestion, partial: stopped at the time limit after 1229 passes and 3 failures (eta wording in board-remind; two tests expecting hex thread tails to keep their log names); all three fixed and in the gate set above.

## Assumed or not checked

- assumed: the full suite passes; CI runs it.
- not checked: pzou has no new test; `renameRetry` has its own, and the swap is mechanical.
- left out of the gate set: the rest of the picker's 148 files, which reach the change only by importing a touched module.
