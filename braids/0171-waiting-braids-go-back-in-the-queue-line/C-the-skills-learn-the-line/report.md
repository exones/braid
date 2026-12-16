# 0171/C: The skills learn the line

## What changed

- **braid, "Launched by a PM":** two bullets replace two. "Planned until the PM's go" names the two go texts `braid queue --take` gives: `Go: start <n> …` (mark Working, run the first ready strand) and `Go: continue <n> …` (go on from where it stopped: a strand, a story, a fix or merge of a PR, or Finish). "The line" says a started braid waiting for a slot runs `braid wait <n> "<why>" --for pm` and goes back in the line with no slot. The board's `Queue: … put back in the queue` message, a Go after a hold and a refused worker launch all mean the braid is in the line. The coordinator then finishes the current step to its PR, starts nothing new and ends its turn until `Go: continue`. Anything else it needs from the PM is `braid ask --to pm`. The old `--lift` steps and the "waits on the PM" badge are gone.
- **braid, "Talking to the user":** the timed-wait line now says `--for pm` is a wait for a slot ("the line").
- **braid, `references/resuming.md`:** `--for pm` is no longer one of the waits a resumed coordinator sets again, because it now writes no wait record.
- **braid, `references/workflow.md`, lanes table:** Working is started items that are running or waiting on purpose, each taking a slot. Queued is the line of Planned or started braids (`braid queue`, `braid wait --for pm`) and takes no slot. Held takes no slot. Go puts a started braid back in its line.
- **braid-pm, Running item 1:**
  - The limit counts started braids, waits included, and never Queued or Held ("N running").
  - "Back to the queue" and `braid queue P<row>` are the user's moves.
  - For a queued row with no braid, the PM launches its coordinator to plan it now. `--take` skips the row until it is Planned, then takes it from its place.
  - Auto-advance sends the go that `--take` names on standard error (`Go: start …` or `Go: continue …`) instead of the fixed Start text.
  - Mid-way waits is now two sentences about the line and the old records.
- **braid, `references/autonomy.md`, Hold:** on release a braid goes back where it was, under a PM into its line.
- **braid-pm, planning buffer:** about `limit` Planned braids or line items beyond those running; started braids and rows without a braid in the line count, as the CLI's queued count does.
- **braid-pm, Hold:** a held braid takes no slot. On Go a started braid goes back into the line (its old place, or the front) and waits for the PM's continue.
- **braid-pm, `references/plan-format.md`:** `queue` may list started braids and `P<row>` items, and is written only by the `braid` CLI and the board. A CLI older than 0171 refuses a row item.

## Why

The brief of 0171 records the user's decisions (2026-12-16): Working means busy, the one line holds new and started braids, Held takes no slot and Go returns a braid to the line. 0171/A and 0171/B built the commands and the texts. Before this change the skills still told coordinators to stay Working with a "waits on the PM" badge, and told the PM to count Held from Working and send a fixed Start text.

## Validation

- Every command and message text the skills now name exists in `src/` (Verified).
- `rg` for the old phrases over `.agents/skills/` finds nothing (Verified).
- Word counts before and after for each changed section (Verified). The changed sections total 1630 words before and 1609 after; every file but autonomy.md (+2) is shorter or equal.
- The gate: the picker found only docs changes. It runs the docs gate and no tests, typecheck or build. No test reads the changed skill files (`rg` over `test/` and `scripts/`: only `scripts/Install-Skills.ps1` and the docs gate reach `.agents/skills/`, and neither reads these texts). I added no tests.

## Docs

Checked against BRAID.md `docs`. Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. None of them quotes the skills' wording that changed here: `rg "Start braid|Held from Working|the PM took it from the queue|counts started braids"` over `README.md` and `docs/` finds only the board mockups' "Start braid 0014?" dialog, which is the board's Start button and not the PM's text. 0171/A and 0171/B already brought cli.md and board.md up to date, and 0171/D covers the rest of the docs.

## Open

- The skills no longer mention the `Gentle reminder:` for a `--for pm` wait whose until time has passed. A new `--for pm` refuses `--until`, so only records from before 0171 can still trigger that reminder. braid-pm's item 8 still covers `Gentle reminder:` in general.

For later items: none.

Needs the user: none. Changes to `.agents/skills/` are tier L, so the user merges them into `main` with the braid.

## Impact

- components: the braid and braid-pm skills (coordinators under a PM, and the PM's Running and Hold sections). Running PMs and coordinators read the new text once the skills are installed from `main`.
- client communication: after the merge into `main`, running coordinators and active PMs hear of the skill change (the PM's skill news). Until they reread it, a PM still sends the old `Start braid …` text, and a coordinator handles it as a start, as before.

## Verified

- Word counts (`wc -w`, script `~/.braid/artifacts/<repo>/0171/wc.sh`, per section, before → after):
  - braid "Launched by a PM": 660 → 634.
  - braid "Talking to the user", timed-wait bullet: 83 → 84.
  - braid-pm Running item 1: 465 → 454.
  - braid-pm Hold: 147 → 157.
  - plan-format `limit` and `queue`: 103 → 99.
  - workflow.md lanes table: 172 → 171.
  - resuming.md (whole file): 372 → 372.
  - Per file: braid SKILL.md 743 → 718, braid-pm SKILL.md 612 → 611 (whole file 4869 → 4868), autonomy.md (whole file) 862 → 864, plan-format 103 → 99, workflow 172 → 171, resuming 372 → 372.
- The texts the skills name exist in `src/` (`rg -l` per name):
  - `Go: start` and `Go: continue`: `src/commands/queue.ts`, the take's stderr.
  - `put back in the queue`: `src/board/queuewake.ts:87`, the coordinator's message.
  - `--for pm`: `src/commands/waitfor.ts` and `src/commands/queue.ts`.
  - `not in the line`: `src/board/model.ts` and `src/commands/coordinate.ts`.
  - `not planned yet`: `src/board/model.ts`, `src/board/programme.ts`, `src/braids/plan.ts` and `src/commands/queue.ts`.
  - `P<row>`: `src/cli.ts` and `src/commands/queue.ts`.
  - "N running": `web/src/App.tsx:2537`.
  - The refused worker launch: `src/commands/queue.ts:633`, "has started and stands in the line … wait for the PM's continue".
  - Go back to the line: `src/board/steer.ts:140` and `src/cli.ts:74`.
- No skill still says that Held from Working takes a slot, or still uses a Working "waits on the PM's go" badge: `rg -n "Held from Working|waits on the PM's go|waits on PM's go|Start braid" .agents/skills/` found nothing (exit 1). `rg "waits on the PM|Held from" .agents/skills/` also found nothing.
- The gate: `npm run verify` exit 0, `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=2681`, `select-tests: no tests, typecheck or build: only docs changed` (7 changed files). It needed `npm ci` first in this fresh worktree.
- The picker's suggestion: `npm run verify -- -List` printed "select-tests: no tests, typecheck or build: only docs changed".

## Assumed or not checked

- inferred: coordinators will recognise `Go: start` and `Go: continue` as the PM's go. Both texts come from `--take`'s code, but no live PM ran with this skill text.
