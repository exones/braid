The four rules are in the skills, each in full in one place: reviews and proof go as far as the harm. No CLI code changed: `braid accept` already takes a newer head.

| Rule | In full in | Pointers |
| --- | --- | --- |
| 1 the blocking bar follows the harm | `braid-reviewer`, "Blocking bar" | the report's shape, `braid-pm`, `braid-worker` (review bots) |
| 2 not blocking means finished | `braid`, "Accept and hand over" step 1 | `workflow.md` "Gaps and the inbox", `braid-pm` "Checking the result live" |
| 3 a re-check only for changed code that fixed something blocking | `braid`, the same step | `autonomy.md` condition 7, `workflow.md` "Acceptance" and "Tiers", `fast-lane.md` |
| 4 proof follows the harm | brief template, "Completion" | `braid-worker` "Work", `braid` "Plan" step 5 |

So that the skills don't grow, passages next to the changes were shortened without changing their meaning; the planning step and the brief template now point to `braid-worker`'s evidence rules instead of repeating them.

The four examples:

- A wrong sum in a rare case blocks: "or when it is bad and hard to notice or undo: lost work or data, a wrong number, …".
- A cut-off label doesn't: "so are wording and a display fault that doesn't stop the user."
- A sentence corrected after the review needs no re-check: "Changes only to texts, docs, briefs, reports or logs, and a merge of `main` without conflicts, get none". Where agent instructions are the product (this repository), their files count as code.
- A fix of a blocking bug does: "a new head gets one when code changed since the reviewed head to fix a blocking finding or a red check".

Searches: `rg -n -i "blocking|re-check|new head|suggestion|leftover" .agents/skills docs README.md`

| Hits | Judged |
| --- | --- |
| `braid-reviewer`: Start, "Blocking bar", "Re-check", report shape | bar and report shape changed; re-check steps only shortened |
| `braid-reviewer`: private data, unverified suspicions, experiment bar | fits: the bar's other entries stay |
| `braid` step 1, step 5, "Fixes" | changed |
| `braid`: "Capture", "Sweep", plan hand-over, "Run an item", "Merge on request" | fits; "Merge on request" is about the head the user approved, not a review |
| `workflow.md`: "Gaps and the inbox", "Acceptance", "Tiers" | changed |
| `autonomy.md` condition 7, `fast-lane.md` CI, `braid-pm` item 8 and live check | changed; condition 3 and `braid-pm`'s clean checker ("re-check" of a live check) fit |
| `braid-worker`: review bots' comments | changed; the test picker's "suggests" is not about this |
| `braid-experimenter` "Blocking", `stop-cases.md` two fix rounds, `limits.md`, brief template's merge entry | fits or not about this |
| docs: `getting-started.md` (who merges), `braids-format.md` (`braid accept`), `decisions.md` D57, D0113.1, D0122.1 | first two updated; D0226.2 and D0226.3 say what they replace |
| docs: inbox, board, sweep, test picker hits in `README.md`, `board.md`, `cli.md`, `development.md`, `roadmap.md`, `design/` | not about this |

Docs checked: `docs/decisions.md` updated (D0226.1 to D0226.4), `docs/getting-started.md` updated, `docs/braids-format.md` updated; `README.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` unchanged.

Decisions: `braid-worker` now fixes a review bot's comment only if it blocks by the reviewer's bar (or the PR goes back anyway); fixing every comment would contradict rules 2 and 3.
For later items: the CLI's help and `docs/cli.md` still say "reviewed head" for `--head` (`src/cli.ts`, accept), though it may now be a newer head; nothing checks the difference. Rule 3 as settled names no re-check for code changed for another reason after a review (a change the user asks for): the user may want that covered.
Needs the user: `process`: the four rules change the braid skills; review and merge the PR.

## Impact

- components: the skills `braid` (with its references and brief template), `braid-reviewer`, `braid-worker` and `braid-pm`; no CLI code.
- docs: `docs/decisions.md`, `docs/getting-started.md`, `docs/braids-format.md`.
- client communication: running coordinators and PMs hear of the skill change after the merge into `main`.

## Verified

- `braid accept` takes a head newer than the reviewed one when only a text changed: a throwaway test on the `done-fixtures` world (story PR, a `NOTES.md` commit pushed after the review, `--merge` with the older review's link), without a preset and with `--preset` under `free`; the old head was refused. `braid gate -- npm run test -- test/zz-tmp-0226.test.ts`: tests 2, pass 2, fail 0. The file is not committed.
- The only head comparison is `--head` against the PR's current head: `src/commands/done.ts`, `ready()`, `pr.headRefOid.startsWith(head.toLowerCase())` (line 311); `presetAllows` compares no head. No existing test covers a text-only newer head; `test/done-merge.test.ts` line 49 covers the refusal of another head.
- The skills are not longer: characters of `.agents/skills/**/*.md` at aae4bddf 191154, now 191075 (`git show <sha>:<file> | tr -d '\r' | wc -m`). Per changed file, before → after: `braid/SKILL.md` 49869 → 49521, `braid-pm` 32528 → 32673, `braid-reviewer` 9765 → 10141, `braid-worker` 19114 → 18999, `brief.md` 8988 → 8705, `autonomy.md` 5086 → 5101, `fast-lane.md` 2277 → 2341, `workflow.md` 14097 → 14164.
- Worker gate: `braid gate` (`npm run typecheck`), exit 0.
- Docs gate: `pwsh -File scripts/Test-DocsGate.ps1`: passed.

## Assumed or not checked

- assumed: agents read the new wording as meant; only the four examples above were checked against the text.
