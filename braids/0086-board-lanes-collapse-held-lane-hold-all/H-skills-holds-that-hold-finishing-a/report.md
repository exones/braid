# 0086/H report: skills, holds that hold, finishing a programme

## What changed

The braid skills now match what 0086 and 0080 built. They are shorter than before (19,636 words before, 19,628 after, over the ten changed files).

- **Hold text wins** (coordinator, worker, sprinter through the coordinator skill, reviewer, researcher). When a `Hold from …` text arrives, the agent does what it says and ends with its `Held:` line. It wins over every queued or woken task until `Go from …` (or the user's go). For a coordinator, that includes a merge asked meanwhile. The texts are self-contained, so the skills don't repeat their steps.
  - `braid/SKILL.md`, "The board's messages": `Hold from …: do what it says, ending with its Held: line; it wins over every queued or woken task, a merge asked included, until Go from … or the user's go. A request that a thread waits in T3 is the user's.`
  - `braid-worker/SKILL.md`: the Pause bullet became `Hold or pause text (Hold from …, Pause for <provider> …): do what it says, ending with its Held: or Paused: line. It wins over every queued or woken task until Go from … or Resume:; meanwhile reply only with your item's CI result if that woke you.` The Resume bullet also takes `Go from …`.
  - `braid-reviewer/SKILL.md`: `A Hold from … text wins over the review until Go from …: do what it says.` `braid-researcher/SKILL.md`: the same for research.
  - `braid/references/fast-lane.md` "Hold": `The board sends the hold and go texts to your children itself.` The sprinter no longer forwards them by hand.
  - `braid/references/limits.md` "Pause": trimmed to the same pattern (`do what it says, ending with the Paused: line it names …`).
- **A chat hold is recorded, not forwarded** (`braid/references/autonomy.md` "Hold"). The coordinator runs `braid pause <number> --hold "<their words>" --thread <id> --by user`, and the board tells the threads. It then starts and merges nothing until the user's go, which is `braid resume <number>` plus `Go from the user: continue <id> from your checkpoint` to each stopped child (see Decisions).
- **PM** (`braid-pm/SKILL.md`):
  - A hold is one command: `braid pause <number>`, `--programme <slug>` or `--all`, with `--hold … --thread … --by user|pm`. The hand-sent `Hold from the user` is gone (leftover jyqo).
  - Go is `braid resume <number>`, `--programme <slug>` or `--all-holds`.
  - The plan's `hold:` is used only for a programme with no open braid. `state: held` is no longer written: `state` is `running` or `stopped`.
  - Row states are read from the braids. The PM writes `planned`, and by hand only `dropped` or `stopped`.
  - When every row is done or dropped, the PM asks once to close the programme (`braid ask pm/<slug> "<programme> is finished: close it?" --key programme-close --option Close --option "Not yet" …`). The close is the user's.
  - New entries under "The board's messages": the `Hold from …` text, and the T3 `FYI:` (nothing to answer).
  - "ready when … nothing holds it". The live check's Pass now lists the braid as ready to merge in the digest instead of marking a row state.
- **`plan-format.md`, `assets/plan.md`**: `state` is `running` or `stopped` (an older plan's `held` and `done` still read), and `hold:` is only for a programme with no open braid. A row's state is read from the braid. The template's Braids table loses its State column and its duplicate field notes.
- **Reminder and long runs**: `Gentle hourly reminder` became `Gentle reminder:` (coordinator, PM). "Wait once" (worker, coordinator) adds that a turn that may pass an hour is declared first with `braid long`.

## Why

Brief 0086/H: idea b1yb (a hold that didn't hold), leftover jyqo (the skills still described forwarding by hand), and the 0086/C, E, F, G, J and K results.

## Decisions

- A go given in chat keeps one hand-sent `Go from the user: …`. `braid resume <number>` and `--programme` clear the record but tell no thread (`resumeCommand` in `src/commands/pauses.ts`; docs/board.md "After a hold"). Only the board's Go and `braid resume --all-holds` send go texts. Logged as `Decided:`.
- I dropped F's suggestion to tell the user when `braid pause`/`resume` says the hold file is unreadable: it cost words and the command's own message says why it refused.

## Docs

The BRAID.md `docs` list was checked against the change (skills only): `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md` and `docs/npm-distribution.md` are all unchanged. None names the PM's hand-sent hold, `Gentle hourly` or hand-kept row states. braids-format.md already says row states are read from the lane and that closing is the user's.

## Anything open

- `braid resume <number>` and `braid resume --programme <slug>` send no go texts, so a go given in chat still needs one hand-sent message.

For later items: `braid resume <number>` and `--programme` could send the go texts through `sendGo` as `--all-holds` does. The hand-sent go in `autonomy.md` and braid-pm "Hold" would then go.

Needs the user: none (the user merges this PR: it changes `.agents/skills/`).

## Impact

- The braid skills (`.agents/skills/braid`, `braid-worker`, `braid-reviewer`, `braid-researcher`, `braid-pm`) are read by every coordinator, worker, sprinter, reviewer, researcher and PM, here and in projects that install braid. They now record holds instead of forwarding them, stop hand-keeping row states and `state: held`/`done`, and ask once to close a finished programme. No code reads these files apart from `test/launch.test.ts` (the fast-lane path) and the Install-Skills Pester suite (copying); both pass.

## Verified

- No `Gentle hourly` left: `rg -n "Gentle hourly" .agents/skills` printed nothing, exit 1.
- Plan template: `braid check --plan` on `assets/plan.md` with the placeholders filled (`<slug>` → `demo-programme`, the others → `x`), before and after the change, printed `plan OK: pm/demo-programme, running, 1 row`, exit 0 both times.
- Word counts, `wc -w` before → after:
  - braid/SKILL.md 7808 → 7839
  - autonomy.md 816 → 842
  - fast-lane.md 403 → 398
  - limits.md 540 → 511
  - braid-worker 3082 → 3069
  - braid-reviewer 1407 → 1424
  - braid-researcher 960 → 977
  - braid-pm 4070 → 4058
  - plan-format.md 280 → 295
  - assets/plan.md 270 → 215
  - Total: 19636 → 19628.
- Gate: `npm run verify -- -List` picked nothing ("only docs changed"). I added `test/launch.test.ts`, which reads `fast-lane.md`'s path. `npm run verify -- -Tests test/launch.test.ts`: the docs gate passed, then 15 tests, 15 pass, 0 fail, in 42 s. `scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1` (copies the skills): 32 passed, 0 failed.
- `braid check`: exit 0.

## Assumed or not checked

- inferred: the board's hold targets include a fast-lane sprinter and its children (`targetsOf` covers recorded child threads), so the sprinter needs no forwarding. Not run live.
- inferred: a row whose braid has left the board (`lane` null) keeps the plan's own state (`shownState`). A plan that only writes `planned` would then read planned for such a braid. This is rare: Done braids stay in `braids/`.
- assumed: agents follow the changed wording. No live hold was run against these skills.
