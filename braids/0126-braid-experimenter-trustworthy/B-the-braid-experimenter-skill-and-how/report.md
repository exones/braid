**0126/B: The braid-experimenter skill and how items load it**

## What changed

- New skill `.agents/skills/braid-experimenter/`: `SKILL.md` (15 rules in five groups, the readiness table for both sides, the result shape with the four comparison verdicts and the three equivalence verdicts, and a short Reviewing section), `agents/openai.yaml`, and `references/sources.md` (one line per user rule U1–U6, source S1–S28, M1 and field lesson L1–L19, with links, no quotes) so the citations resolve where the skill is installed.
- `src/commands/launch.ts`: when the item's own labels include `experiment`, the worker and review tasks end with `Also use the braid-experimenter skill (sibling folder): this item measures or compares.` Research launches are unchanged.
- One pointer line each in `braid/SKILL.md`, `braid/assets/brief.md`, `braid-worker/SKILL.md` and `braid-reviewer/SKILL.md`.
- `test/launch.test.ts`: a new test for the label; `test/pester/Install-Skills.Tests.ps1`: the installed list names `braid-experimenter`, and the worker's link and the skill's `references/sources.md` resolve where installed.

Why: measurement and comparison items need rules the general skills shouldn't carry; the label makes the loading mechanical instead of depending on an agent remembering.

## Rules mapped to the skill

0126/A's Proposed rules (A#) and where they are in `SKILL.md`:

| A# | Rule | Skill |
| --- | --- | --- |
| 1 | Like for like | rule 1 |
| 2 | Same reset before every run | rule 2 (with L14's "one retry") |
| 3 | Fresh process, no fixed warm-up | rule 3 |
| 4 | Interleave in random order | rule 4 |
| 5 | Quiet machine, checked and reported | rule 5 (L16, L17 folded in) |
| 6 | Noise first, as an A/A run | rule 7 |
| 7 | Enough runs for the claim | rule 8 |
| 8 | Median and range, never the best run | rule 9 |
| 9 | Verdict from effect against noise | rule 10 |
| 10 | An equivalence check that compares something | rule 11 |
| 11 | Settled reads, read twice | rule 12 (with L12's "compare at a higher level") |
| 12 | Name the memory metric | rule 6 (moved to Setup: log `Decided:` 2026-12-04) |
| 13 | Watch the run | rule 13 |
| 14 | Trust the experiment's own machinery last | rule 14 (L18 folded in) |
| 15 | Record so someone can repeat it | rule 15 |

The user's six rules: U1 like for like → rules 1, 2; U2 quiet machine → rule 5; U3 noise first → rule 7; U4 no empty comparisons → rules 11, 12; U5 can't decide → rule 10 and the Result section; U6 record → rule 15. The proposed result shape is the skill's Result section; A's "Against" caveat on nanosecond code is the paragraph before the rules. None dropped; the renumbering and folds are logged as `Decided:` 2026-12-04.

## Pointer lines (the diff of the four general files)

- `braid/SKILL.md`, Plan step 5: `+   - **An item whose proof is a comparison or measurement gets the `experiment` label**, a spike included: `braid launch` then has its worker and reviewer load [braid-experimenter](../braid-experimenter/SKILL.md).`
- `braid/assets/brief.md`, Fields, `labels` (one changed line): adds `` `experiment` for an item whose proof is a comparison or measurement (its worker and reviewer load braid-experimenter), `` after `ui`.
- `braid-worker/SKILL.md`, Evidence: `+  - **An item labelled `experiment`:** follow [braid-experimenter](../braid-experimenter/SKILL.md) for the run and the verdict.`
- `braid-reviewer/SKILL.md`, after the blocking bar: `+For an item labelled `experiment`, judge the comparison by [braid-experimenter](../braid-experimenter/SKILL.md): a verdict that breaks it (no A/A run, a verdict the noise doesn't allow, an equality check not shown to compare anything) is blocking.` (plus a blank line)

No measurement rule is copied into them.

## Validation

- Live launch on a temporary repository (scratch folder, `HOME`/`APPDATA`/`LOCALAPPDATA` pointed there) with a braid labelled `kind:task,tier:S,experiment`: `node dist/cli.js launch 0001 --role worker --thread mcp:launch:demo`, exit 0, task:

  ```text
  You are the braid worker for 0001. Use the braid-worker skill (sibling folder of the braid skill).
  Brief: `braid view 0001`. Branch: braid/0001-demo-measure at 0903a2c1. Open the PR into main.
  Switch T3's checkout to the branch: `git fetch`, `git switch braid/0001-demo-measure`.
  Your thread id: `parentThreadId` from `orchestrator_capabilities`. Your final message is your report: send nothing with `t3_thread_send`.
  End your run with `PR <url>, head <sha>, checks <state>`.
  Also use the braid-experimenter skill (sibling folder): this item measures or compares.
  ```

- Test selection: `npm run verify -- -List` said "every test: a shared or unclassified file changed" (the new `openai.yaml` and the Pester file). Per BRAID.md no full suite locally: I ran `test/launch.test.ts` (the changed code's test) through the gate, and the two Pester suites the change reaches (`Install-Skills.Tests.ps1`: installs the real skills at HEAD; `Test-DocsGate.Tests.ps1`: skill link containment) through `scripts/Test-Pester.ps1`. Dropped: the rest (no other code imports the changed lines; CI runs the full suite).
- Docs checked: README.md, docs/getting-started.md (both list the skills: now incomplete without braid-experimenter, left to 0126/C, whose brief covers the skills list and row), docs/cli.md (describes `braid launch`; the usage line is unchanged; the label line is 0126/C's), docs/board.md, docs/autonomy.md, the CLI help (unchanged: no usage line changed), docs/development.md, docs/decisions.md and docs/braids-format.md (0126/C), docs/roadmap.md, docs/npm-distribution.md: unchanged here.

## Open

- `npm run verify -- -Tests` with a `.ps1` file hands it to `node --test`, which fails with `ERR_UNKNOWN_FILE_EXTENSION`; Pester suites have to be run through `scripts/Test-Pester.ps1` separately (log `Found:` 2026-12-04).

For later items: 0126/C: README skills row, docs/getting-started.md skills list, docs/braids-format.md `experiment` label, docs/cli.md (`braid launch` adds the line), a decisions entry. Later: `verify -Tests` could route `test/pester/*.Tests.ps1` to Pester.
Needs the user: none

## Impact

- `braid launch` task text (read by every coordinator): unchanged for items without the `experiment` label and for research launches; a labelled item's worker and review task gain one last line.
- The general skills `braid`, `braid-worker`, `braid-reviewer` and the brief template (loaded by every agent): one pointer line each; nothing else changes for non-experiment items.
- `scripts/Install-Skills.ps1` (unchanged) now installs a seventh skill, `braid-experimenter`, in every project that installs the braid skills.

## Verified

- New launch test fails before the change and passes after: `node --test test/launch.test.ts` before: `tests 8, pass 7, fail 1` (`AssertionError: worker task names the skill`); after: `tests 8, pass 8, fail 0`.
- Worker gate: `npm run verify -- -Tests test/launch.test.ts` exit 0: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1735`, `tests 8, pass 8, fail 0`.
- Pester: `scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1`: `Tests Passed: 32, Failed: 0`; `-Path test/pester/Test-DocsGate.Tests.ps1`: `Tests Passed: 19, Failed: 0`.
- Live launch shows the line: the command and output under Validation.
- Rule mapping: the table under "Rules mapped to the skill" and the `Decided:` entries of 2026-12-04.

## Assumed or not checked

- inferred: the review task gets the line in the real CLI as the worker task does (shown by the unit test with a stubbed `gh`, not by a live review launch, which needs a real PR).
- assumed: the source titles and links in `references/sources.md` are as 0126/A's sources.md gives them; I did not re-open the sources (no quotes copied).
