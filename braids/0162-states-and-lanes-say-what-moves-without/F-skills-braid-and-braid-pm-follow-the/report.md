# 0162/F (Skills: braid and braid-pm follow the states) report

## What changed

- **braid skill** (`SKILL.md`, `references/workflow.md`, `assets/brief.md`, `references/autonomy.md`, `references/resuming.md`):
  - The stored words are `Backlog`, `Planned`, `Working`, `Done` and `Dropped`. A status changes only through `braid edit --status`, `braid backlog` or `braid drop` (0162/A's note), never by hand. The workflow names the older words and says how they read.
  - After the plan's approval and the planning merge, the braid stays `Planned`. It becomes `Working` (`braid edit <number> --status Working`) in the commit that starts its first strand. Without a PM that is straight away, as before. Under a PM it waits `Planned` for the PM's start message ("Launched by a PM").
  - A Backlog item is detailed and set `Planned` with `braid edit` (was: Outline → To Do).
  - Mid-way waits use `braid wait <id> --for pm`, `--for <braid>` and `--until <time>`; `--lift` ends the PM's go. The braid-branch CI wait is `braid ci <number>`. The older forms are named as still working.
  - Holds are `braid hold` / `braid release`, with words that are public on `braid-requests` (0162/C's note).
  - The workflow has the six lanes as a table: what each holds and what moves it.
- **braid-pm skill** (`SKILL.md`, `references/plan-format.md`, `assets/plan.md`):
  - "Running" item 1 is now "Plan ahead, start only from the queue":
    - Planning coordinators take no slot. The PM plans the next `backlog` rows ahead.
    - Queue, unqueue, back to Backlog and drop are the user's moves. The PM runs `braid queue`, `--order`, `unqueue`, `backlog` and `drop` only on the user's word.
    - The auto-advance pulls `pm/<slug>`. Then, while a slot is free and `braid limits --role coordinator` allows, it takes with `braid queue --take --programme <slug>` and sends the coordinator its start. So a braid queued while a slot is free starts at once.
    - A held or blocked braid at the head of the line is skipped by moving the first braid that can start to the front.
    - Mid-way waits for the PM's go are `braid wait --for pm` / `--lift --by pm`.
  - Pull `pm/<slug>` before every plan edit (0162/B's note). `queue:` is written only by the queue commands and the board.
  - Plan rows use `backlog · planned · queued · running · held · done · dropped`. A new sketch is `backlog`, only `dropped` is kept by hand, and the older words are named.
  - The digest lists done, running (with each wait), queued (the line), held, and the Planned and backlog rows. Its summary counts `held` too.
  - Holds go through `braid hold` / `release`, including `--programme` and `--all`.
  - "To Review" is now Needs You.
  - `plan-format.md` documents `queue:` and that an older CLI refuses it. The template has an empty `queue:` and a `backlog` row.
- **docs/getting-started.md**: the braid-pm paragraph says braids start only from the queue you set. A handover after 60 minutes goes to Needs You, no longer To Review.

## Why

Braid 0162 "Already decided" 1 to 9, 11 and 17, and the coordinator's notes from 0162/A to D. Two process choices the brief didn't settle are logged as `Decided:`:
- planning takes no slot;
- a held head of the line is skipped by `--order`.

A third `Decided:` keeps `scripts/make-braid-fixture.mjs` on the old words: it is code, and an older CLI refuses the new words, which would break comparisons against older versions.

## Validation

- Box 1's search, `rg -n "To Do|In Progress|braid queue <|braid wait <number> --timeout|--to self --done-when" .agents/skills`, finds 2 lines. Both are new text: the new `braid queue <number> [--at <place>]` form, and the workflow naming the older words as reading as the new ones. No old use is left.
- `node dist/cli.js check --plan` on the template, filled in with a queued row, a backlog row and a `queue:` item: `plan OK: pm/demo, running, 2 rows`, exit 0. The empty template (`queue:` with no items) also passes. A queue item naming a braid in no row fails with exit 2, so the check does read the queue.
- Worker gate: `npm run verify` passed in 7 s. The docs gate passed (`text=2484`, link check). The picker said "no tests, typecheck or build: only docs changed".
- Added beyond the picker: the Install-Skills Pester suite, since it copies the skill folders. It ran through `scripts/Test-Pester.ps1`: 33 passed, 0 failed.
- Dropped: `test/launch.test.ts` and `test/facts.test.ts`. They name `.agents/skills` paths, but not the files or text changed here (`fast-lane.md` is unchanged).

## Docs

- Updated: `docs/getting-started.md` (the braid-pm paragraph, and To Review → Needs You).
- Unchanged:
  - `README.md`: its alt texts name the old lanes, which come with 0162/E's screenshots.
  - `docs/cli.md`, `docs/braids-format.md` and `docs/development.md`: the commands and formats are 0162/A to D's, already documented.
  - `docs/board.md`: some To Review and To Do mentions remain, from 0162/D's lanes; for 0162/G.
  - `docs/autonomy.md`: line 138 names `braid pause --hold` / `braid resume`, which still work; `braid hold` / `release` is for 0162/G.
  - `docs/decisions.md`: no user decision was made here.
  - `docs/roadmap.md` and `docs/npm-distribution.md`.
- The CLI help is unchanged (no code).

## Open

- This PR is the user's merge (AGENTS.md: skill changes), not the coordinator's under the preset.
- Not checked: running coordinators and PMs on the new text. The skills take effect for other projects only after `scripts/Install-Skills.ps1`.

For later items:
- 0162/G:
  - `docs/board.md` still says To Review in several places (rules, wrap-up, notifications).
  - `docs/autonomy.md` line 138 names `braid pause --hold` / `braid resume` for a hold.
  - The README's alt texts name the old lanes.
- `braid queue --take` could skip a held or blocked braid itself, so the PM needn't reorder the user's line (src/commands/queue.ts `takeFirst`).
- The board could wake the PM when the user queues a braid on the board, so the "starts at once" holds without waiting for the PM's next wake. The skill tells the PM to check the line at every wake.
- `braid launch`'s stderr still says "lifted the queue of <n>" for the PM wait (0162/B's note): it could say "lifted the wait".
- `scripts/make-braid-fixture.mjs` could move to the new words once comparisons against CLIs older than 0162 are no longer needed.

Needs the user: none

## Impact

- components, the skills:
  - braid: coordinators keep an approved braid Planned until it starts, and under a PM until the PM's start. They use `braid wait`, `braid ci` and `braid hold` / `release`, and set statuses only with braid commands.
  - braid-pm: the PM starts braids only from the queue, with `braid queue --take`. Queueing is the user's. Planning takes no slot.
- docs: `docs/getting-started.md` (braid-pm paragraph, Needs You).
- client communication (news for running coordinators and PMs after the merge into `main`; the PM sends it):
  - a braid stays Planned after approval, and under a PM it starts only on the PM's start;
  - the mid-way wait is `braid wait --for pm|<braid>|--until`, and the CI wait is `braid ci`;
  - holds are `braid hold` / `release`, with public words;
  - the Needs You count now includes reviews (from 0162/D);
  - the old Queued wait is now Working with a "waits on" badge;
  - plan rows use the new words, and `queue:` is written only by commands;
  - the PM pulls `pm/<slug>` before each edit.
- upgrade:
  - Installed skills in other projects need the 0162 CLI. The skills name `braid wait --for`, `braid ci`, `braid hold`, `braid queue --take`, `braid backlog` and `braid drop`, which older CLIs lack.
  - An older CLI refuses a plan with `queue:` (0162/B) and briefs in the new words (0162/A).
  - Update the CLI everywhere before installing these skills.

## Verified

- No old use left in the skills: the log's `Measured:` entry, 2026-12-15 (rg, 2 lines, both new text).
- The template plan with a `queue:` passes `braid check --plan`, and a bad queue fails: the same `Measured:` entry.
- Worker gate: `npm run verify` exit 0, docs gate passed (`docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=2484`); no tests selected, docs only.
- The skills still install: `scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1`, `Tests Passed: 33, Failed: 0`.

## Assumed or not checked

- inferred: a coordinator idle on a Planned braid, waiting for the PM's start, isn't nudged or read as stalled. docs/board.md's stall rules need a started (`Working`) item, but this wasn't run on a live board.
- assumed: agents follow the new text. No coordinator or PM ran on it.
