# 0086/H report: skills, holds that hold, finishing a programme

## What changed

The braid skills now match what 0086 and 0080 built, and they are shorter than before: 19,636 words before, 19,633 after, over the ten changed skill files. One CLI change came with it: `braid resume` now sends the go texts, so no skill needs a hand-sent go.

- **The CLI: `braid resume <number>` and `braid resume --programme <slug>` send the go texts** (`src/commands/pauses.ts`, `src/cli.ts`).
  - The new `resumeHoldCommand` clears the hold through the same code as before (`resumeRecord`, which `resumeCommand` also uses). It then calls `sendGo`, as the board's Go and `--all-holds` do.
  - The texts go to the hold's threads, the braid's coordinator as T3 names it, and the PM. For a programme, the PM is the plan's `thread`.
  - T3 is read only when a hold was released. A braid that wasn't held, a limit record and `--limit` send nothing.
  - The CLI dispatches `resume` without `--limit` or `--all-holds` to it. The synchronous `resumeCommand` keeps its output for in-process callers.
- **The hold text wins** (coordinator, worker, reviewer and researcher; the sprinter through the coordinator skill).
  - `braid/SKILL.md`, "The board's messages": `Hold from …: do what it says, ending with its Held: line; it wins over every queued or woken task, a merge asked included, until Go from … or the user's go. A request that a thread waits in T3 is the user's.`
  - `braid-worker/SKILL.md`: `Hold or pause text (Hold from …, Pause for <provider> …): do what it says, ending with its Held: or Paused: line. It wins over every queued or woken task until Go from … or Resume:; meanwhile reply only with your item's CI result if that woke you.` The resume bullet now also takes `Go from …`.
  - `braid-reviewer/SKILL.md` and `braid-researcher/SKILL.md`: `A Hold from … text wins over every queued or woken task until Go from …: do what it says, ending with its Held: line.`
  - `braid/references/fast-lane.md` "Hold": `Hold and go texts reach your children by code.` The sprinter forwards nothing by hand.
  - `braid/references/limits.md` "Pause": trimmed to the same pattern.
- **A chat hold is recorded, not forwarded** (`braid/references/autonomy.md` "Hold"). The coordinator runs `braid pause <number> --hold "<their words>" --thread <id> --by user`, and the board tells the threads. Until the user's go, which is `braid resume <number>`, it starts and merges nothing.
- **The PM** (`braid-pm/SKILL.md`):
  - A hold is one command: `braid pause <number>`, `--programme <slug>` or `--all`, with `--hold … --thread …`. The flag is `--by user` for the user's hold and `--by pm` for the PM's own. There is no hand-sent hold or go (leftover jyqo).
  - Go is `braid resume <number>`, `--programme <slug>` or `--all-holds`, each of which tells the threads.
  - The plan's `hold:` is used only for a programme with no open braid. The plan's `state` is `running` or `stopped`, never `held` or `done`.
  - Row states are read from the braids. The PM writes `planned`, and by hand only `dropped` or `stopped`.
  - When every row is done or dropped, the PM asks once: `braid ask pm/<slug> "<programme> is finished: close it?" --key programme-close --option Close --option "Not yet" …`. Closing is the user's.
  - "The board's messages" gains `Hold from …`, which launches and merges nothing whatever a nudge or a finished braid asks, and the T3 `FYI:`, which is the user's.
  - "Running": a braid is ready when "nothing holds it". The live check's Pass now lists the braid as ready to merge in the digest.
- **`plan-format.md` and `assets/plan.md`**: they say the same, and the template loses its duplicated field notes and its State column.
- **The reminder and long runs**:
  - `Gentle hourly reminder` became `Gentle reminder:`.
  - The coordinator skill's long-command step and the worker's "Wait once" add: a turn that may pass an hour is declared first with `braid long <id> <duration|time> "<what>" --thread <your thread id>`.

## Why

- Brief 0086/H: idea b1yb (a hold that didn't hold), leftover jyqo, and the results of 0086/C, E, F, G, J and K.
- The review of f49fe020 found that a go given in chat didn't reach stopped workers. The coordinator decided to absorb the fix: `braid resume` sends the go texts (log `Decided:`).

## Decisions

- `resumeHoldCommand` is a new async command next to the synchronous `resumeCommand`. In-process callers keep `resumeCommand`'s output and send nothing.
- T3 is read after the release, and only when a hold went: `readT3` doesn't look at holds.
- I left out F's suggestion to tell the user about an unreadable hold file. The command's own refusal says it, and the line cost words.

## Docs

The docs from BRAID.md `docs`:

- `docs/cli.md`: updated (`braid resume <number>` and `--programme` send the go texts; the `pause --hold` row too).
- `docs/getting-started.md`: updated (a hold is recorded; `braid resume` also tells the threads).
- `docs/board.md`: updated ("After a hold").
- The CLI help in `src/cli.ts`: updated (`resume`).
- `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged. None says a resume sends nothing, and braids-format.md already reads row states from the lane and makes closing the user's.

## Anything open

Nothing.

For later items: none.

Needs the user: none. This PR changes `.agents/skills/`, so the user merges it.

## Impact

- **`braid resume <number>` and `braid resume --programme <slug>` from the command line** now send go texts when they release a hold. Who uses them:
  - Users and the PM: the threads are now told.
  - Scripts that parse the output: the output gains a `sent the go text to N threads` line, and `still held` or `not told` lines when they apply.
  - `braid resume` without a hold, and with `--limit`: unchanged.
  - `resumeCommand` keeps its output and still sends nothing. Its in-process callers (tests in `holds`, `board-steer` and `board-hold-go`) are unchanged.
- **The skills** are read by every coordinator, worker, sprinter, reviewer, researcher and PM, here and in projects that install braid. They now record holds instead of forwarding them, rely on `braid resume` for go, keep no row states but `dropped` and `stopped`, and ask once to close a finished programme.

## Verified

- No "Gentle hourly" is left: `rg -n "Gentle hourly" .agents/skills` printed nothing (exit 1).
- No hand-sent go is left: `rg -n "Go from the user" .agents/skills` printed nothing.
- The plan template checks: `braid check --plan` on `assets/plan.md` with the placeholders filled printed `plan OK: pm/demo-programme, running, 1 row` (exit 0), before and after the change.
- Fewer words, by `wc -w` (before → after):
  - braid/SKILL.md: 7808 → 7846
  - braid/references/autonomy.md: 816 → 824
  - braid/references/fast-lane.md: 403 → 395
  - braid/references/limits.md: 540 → 511
  - braid-worker/SKILL.md: 3082 → 3069
  - braid-reviewer/SKILL.md: 1407 → 1432
  - braid-researcher/SKILL.md: 960 → 985
  - braid-pm/SKILL.md: 4070 → 4061
  - braid-pm/references/plan-format.md: 280 → 295
  - braid-pm/assets/plan.md: 270 → 215
  - Total: 19636 → 19633
- The new test in `test/board-hold-all.test.ts`, "braid resume <number> and braid resume --programme send the go texts once (0086/H), and nothing without a hold", covers:
  - one go text each to the coordinator, the worker and the PM, for a braid and for a programme;
  - nothing sent when no hold is set.

  It passes. With `resumeHoldCommand` patched in `dist` to return `resumeCommand`'s result (the old behaviour), it fails: `pass 0, fail 1`.
- The gate:
  - The picker said "every test" because `src/cli.ts` is a shared file. Per BRAID.md, I ran a named set instead of the full suite:
    - `board-hold-all`, `board-hold-go`, `holds`, `pauses` and `board-steer`: the pause, resume and hold tests;
    - `trace-events`: it spawns `braid resume` through the real dispatcher;
    - `cli`: the help text;
    - `launch`: it reads `fast-lane.md`'s path.
  - `npm run verify -- -Tests` with those eight files: the docs gate passed, typecheck and build passed, and `test: 8 named file(s)` reported 147 tests, 147 pass, 0 fail, in 129 s.
- `braid check`: exit 0.
- Docs gate after the docs-only round 3 (`scripts/Test-DocsGate.ps1`): `docs-gate: passed`.

## Assumed or not checked

- inferred: the board's hold targets include a fast-lane sprinter and its children (`targetsOf` covers recorded child threads). This was not run live.
- inferred: a row whose braid has left the board (`lane` null) keeps the plan's own state (`shownState`). This is rare, because Done braids stay in `braids/`.
- not checked: a `braid resume` against a real T3. The tests use a fake `t3` runner.
