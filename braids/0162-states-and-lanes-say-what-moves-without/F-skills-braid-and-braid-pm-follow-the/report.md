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
    - The auto-advance pulls `pm/<slug>`. Then, while a slot is free and `braid limits --role coordinator` allows, it takes with `braid queue --take --programme <slug>` and sends the coordinator its start.
    - The take skips held and blocked braids and names them, leaving the user's order alone; the PM never reorders the line (0162/H delivers the skip).
    - The running board's `Queue: …` message wakes the PM when the user changes the line while a slot is free (0162/H). With no board running, the PM sees the line at its next wake.
    - A braid taken but not started before the turn ends goes back with `braid queue <n> --at 1`.
    - The board's nudge makes the PM auto-advance, else plan the next backlog row or ask the user. It no longer says "launch what is ready".
    - The limit counts started braids: Working, and Held from Working.
    - `braid queue --order` is described as taking the whole line, each braid once.
    - "Taking a goal" step 4 now goes on to step 6 (plan the rows, start what the user queues), not "start".
    - Mid-way waits for the PM's go are `braid wait --for pm` / `--lift --by pm`.
  - Pull `pm/<slug>` before every plan edit (0162/B's note). `queue:` is written only by the queue commands and the board.
  - Plan rows use `backlog · planned · queued · running · held · done · dropped`. A new sketch is `backlog`, only `dropped` is kept by hand, and the older words are named.
  - The digest lists done, running (with each wait), queued (the line), held, and the Planned and backlog rows. Its summary counts `held` too.
  - Holds go through `braid hold` / `release`, including `--programme` and `--all`.
  - "To Review" is now Needs You.
  - `plan-format.md` documents `queue:` and that an older CLI refuses it. The template has an empty `queue:` and a `backlog` row.
- **docs/getting-started.md**: the braid-pm paragraph says braids start only from the queue you set. A handover after 60 minutes goes to Needs You, no longer To Review.

## Why

Braid 0162 "Already decided" 1 to 9, 11 and 17, and the coordinator's notes from 0162/A to D. Process choices the brief didn't settle are logged as `Decided:`:
- planning takes no slot;
- the limit counts Working and Held-from-Working braids.

A first-round choice, skipping a held head by `--order`, is superseded after the review: the queue is the user's, and `--take` skips itself (0162/H, added by the coordinator).

A third `Decided:` keeps `scripts/make-braid-fixture.mjs` on the old words: it is code, and an older CLI refuses the new words, which would break comparisons against older versions.

## Validation

- Box 1's search, `rg -n "To Do|In Progress|braid queue <|braid wait <number> --timeout|--to self --done-when" .agents/skills`, finds 3 lines, all new text: the new `braid queue <number> [--at <place>]` form, the put-back `braid queue <number> --at 1`, and the workflow naming the older words as reading as the new ones. No old use is left.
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

- Review round 1 (https://github.com/exones/braid/pull/587#issuecomment-7752349230), fixed:
  - the auto-advance promised a wake nothing sends, and reordered the user's line; it now names 0162/H's queue message and skipping take;
  - the nudge line contradicted "nothing else starts work";
  - put back an unstarted take; "Taking a goal" step 4; the slot count logged; `--order` takes the whole line.
- The skill states 0162/H's behaviour (the queue message, a take that skips held braids). Until H merges into the braid branch, `--take` still takes a held head and nothing wakes the PM on a queue change; H merges before the final PR.

- This PR is the user's merge (AGENTS.md: skill changes), not the coordinator's under the preset.
- Not checked: running coordinators and PMs on the new text. The skills take effect for other projects only after `scripts/Install-Skills.ps1`.

For later items:
- 0162/G:
  - `docs/board.md` still says To Review in several places (rules, wrap-up, notifications).
  - `docs/autonomy.md` line 138 names `braid pause --hold` / `braid resume` for a hold.
  - The README's alt texts name the old lanes.
- `braid launch`'s stderr still says "lifted the queue of <n>" for the PM wait (0162/B's note): it could say "lifted the wait".
- `scripts/make-braid-fixture.mjs` could move to the new words once comparisons against CLIs older than 0162 are no longer needed.

Needs the user: none

## Impact

- components, the skills:
  - braid: coordinators keep an approved braid Planned until it starts, and under a PM until the PM's start. They use `braid wait`, `braid ci` and `braid hold` / `release`, and set statuses only with braid commands.
  - braid-pm: the PM starts braids only from the queue, with `braid queue --take`, woken by the board's queue message (0162/H). Queueing is the user's; the PM never reorders the line. Planning takes no slot.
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

- No old use left in the skills: the log's `Measured:` entry, 2026-12-15 (rg, 2 lines at the first head), and after the review round 3 lines, the third the put-back `braid queue <number> --at 1`.
- The template plan with a `queue:` passes `braid check --plan`, and a bad queue fails: the same `Measured:` entry.
- Worker gate after the review round: `npm run verify` exit 0, docs gate passed (`docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=2485`); no tests selected, docs only.
- The skills still install: `scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1`, `Tests Passed: 33, Failed: 0`.

## Assumed or not checked

- inferred: a coordinator idle on a Planned braid, waiting for the PM's start, isn't nudged or read as stalled. docs/board.md's stall rules need a started (`Working`) item, but this wasn't run on a live board.
- assumed: agents follow the new text. No coordinator or PM ran on it.
- not checked: the `Queue: …` message and the skipping take the skill names. They are 0162/H's, not built yet.
