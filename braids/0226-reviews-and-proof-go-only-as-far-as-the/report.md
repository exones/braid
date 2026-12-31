The four rules are in the skills, each in full in one place: reviews and proof go as far as the harm. No CLI code changed: `braid accept` already takes a newer head.

| Rule | In full in | Pointers |
| --- | --- | --- |
| 1 the blocking bar follows the harm | `braid-reviewer`, "Blocking bar" | the report's shape, `braid-pm`, `braid-worker` (review bots) |
| 2 not blocking means finished | `braid`, "Accept and hand over" step 1 | `workflow.md` "Gaps and the inbox", `braid-pm` "Checking the result live" |
| 3 changed code gets a re-check, whatever the reason | `braid`, the same step | `autonomy.md` condition 7, `workflow.md` "Acceptance" and "Tiers", `fast-lane.md` |
| 4 proof follows the harm | brief template, "Completion" | `braid-worker` "Work", `braid` "Plan" step 5 |

So that the skills don't grow, passages next to the changes were shortened without changing their meaning; the planning step and the brief template now point to `braid-worker`'s evidence rules instead of repeating them.

The four examples:

- A wrong sum in a rare case blocks: "or when it is bad and hard to notice or undo: lost work or data, a wrong number, …".
- A cut-off label doesn't: "so are wording and a display fault that doesn't stop the user."
- A sentence corrected after the review needs no re-check: "Changes only to texts, docs, briefs, reports or logs, and a merge of `main` without conflicts, get none". Where agent instructions are the product (this repository), their files count as code, and a wrong instruction is wrong behavior.
- A fix of a blocking bug does: "a new head gets one when code changed since the reviewed head (a blocking fix, …)".

Searches, over `.agents/skills` and the docs: `rg -n -i "blocking|re-check|new head|suggestion|leftover"`, and after the review `rg -n -i "once per head|every head|per head|same head|new head|sweep|fix(es)? each|every comment|each comment|reviewed head"`.

After the PM closed the two gaps: `rg -n -i "blocking finding or a red check|merge conflict|something that blocked|needs no re-check|no re-check" .agents/skills docs`: the rule, `getting-started.md` and D0226.3 reworded; the pointers to the rule (`autonomy.md`, `workflow.md`) and `stop-cases.md`'s merge conflict fit.

| Hits | Judged |
| --- | --- |
| `braid-reviewer`: "Blocking bar", "Re-check", report shape | bar and report shape changed; re-check steps only shortened |
| `braid-reviewer`: private data, unverified suspicions, experiment bar | fits: the bar's other entries stay |
| `braid`: "Run an item" step 3 (first review), "Accept and hand over" steps 1 and 5, "Fixes", a sweep under a PM | changed |
| `braid`: step 3 "once per head" for the review bots' threads | fits: it asks the worker to handle bot comments, not for a review |
| `braid`: "Capture", "Sweep", "Merge on request", "reviewed head" inside step 1 | fits: "Sweep" asks the user; "Merge on request" is about the head the user approved |
| `braid-pm`: leftovers (item 8), tooling braids, "Cheap to reverse", the preset line, live check | changed: the PM proposes a sweep or a braid of leftovers to the user |
| `workflow.md`: "Gaps and the inbox", "Acceptance", "Tiers" | changed |
| `autonomy.md` condition 7, `fast-lane.md` CI, `resuming.md` lost review, `braid-worker` review bots | changed |
| `autonomy.md` condition 3, sweep lines; `stop-cases.md`, `limits.md`, `braid-experimenter`, `braid-md.md`, brief template's merge entry | fits or not about this |
| docs: `getting-started.md` (merge gate, review bots, who merges), `braids-format.md` and `cli.md` (`braid accept`) | updated |
| docs: `decisions.md` D57, D104, D0113.1, D0122.1 | reworded by the file's "Numbering" rule, former rows and a dated line in `decisions-history.md`; D0226.3 says what "reviewed head" means in older rows |
| docs: inbox, board, sweep, pace and test picker hits elsewhere | not about this |

Docs checked: `docs/decisions.md` updated (D0226.1 to D0226.4), `docs/decisions-history.md`, `docs/getting-started.md`, `docs/braids-format.md` and `docs/cli.md` updated; `README.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` unchanged.

Decisions: the PM, 2026-12-31: every code change since the review gets a re-check, and where agent instructions are the product a wrong one is wrong behavior. Own: `braid-pm` now proposes a sweep or a braid of leftovers to the user instead of adding it. `braid-worker` now fixes a review bot's comment only if it blocks by the reviewer's bar (or the PR goes back anyway); fixing every comment would contradict rules 2 and 3.
For later items: the CLI's help (`src/cli.ts`, accept) and the refusal in `src/commands/done.ts` still say "reviewed head" for `--head`, which may now be a newer head.
Needs the user: `process`: the four rules change the braid skills; review and merge the PR.

## Impact

- components: the skills `braid` (with its references and brief template), `braid-reviewer`, `braid-worker` and `braid-pm`; no CLI code.
- docs: `docs/decisions.md`, `docs/decisions-history.md`, `docs/getting-started.md`, `docs/braids-format.md`, `docs/cli.md`.
- client communication: running coordinators and PMs hear of the skill change after the merge into `main`.

## Verified

- `braid accept` takes a head newer than the reviewed one when only a text changed: a throwaway test on the `done-fixtures` world (story PR, a `NOTES.md` commit pushed after the review, `--merge` with the older review's link), without a preset and with `--preset` under `free`; the old head was refused. `braid gate -- npm run test -- test/zz-tmp-0226.test.ts`: tests 2, pass 2, fail 0. The file is not committed.
- The only head comparison is `--head` against the PR's current head: `src/commands/done.ts`, `ready()`, `pr.headRefOid.startsWith(head.toLowerCase())` (line 311); `presetAllows` compares no head. No existing test covers a text-only newer head; `test/done-merge.test.ts` line 49 covers the refusal of another head.
- The skills are not longer: characters of `.agents/skills/**/*.md` at aae4bddf 191154, now 191111 (`git show <sha>:<file> | tr -d '\r' | wc -m`). Per changed file, before → after: `braid/SKILL.md` 49869 → 49511, `braid-pm` 32528 → 32702, `braid-reviewer` 9765 → 10178, `braid-worker` 19114 → 18999, `brief.md` 8988 → 8705, `autonomy.md` 5086 → 5101, `fast-lane.md` 2277 → 2341, `resuming.md` 2190 → 2188, `workflow.md` 14097 → 14146.
- Worker gate: `braid gate` (`npm run typecheck`), exit 0.
- Docs gate: `pwsh -File scripts/Test-DocsGate.ps1`: passed.

## Assumed or not checked

- assumed: agents read the new wording as meant; only the four examples above were checked against the text.
