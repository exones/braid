# 0173/B report: The programme card switches autonomy

## What changed

- **Card and details.** A programme that isn't over shows a chip with the preset in force now (`steady · project default`, `free until 18:00 · then steady`, `steady · free ended 18:00`), violet for free and blue for steady. It opens the control: a popover on a wide screen, a bottom sheet on a phone, with the preset (or project default), an optional until-time with quick picks, the then-preset, one sentence saying what will happen and a button naming the action. The details page has an Autonomy section at the top with the chip and the last three change-log lines as what happened (`15 Dec: free until 12:00 ended, by the PM`). This is the approved mockup (gentle-pickle-tren) with the wording fix.
- **Board action `autonomy`** (`{ programme, preset, until?, then? }`, `preset: none` for the project default): the CLI's own checks and write, recorded as the user's. It succeeds only when the commit is on origin: a failed or impossible push is an error the control shows, and no local commit is left (`mustPush` in `writeBranch`); the CLI still keeps a local commit and warns. The checks moved into `nextAutonomy`, which both call; `editAutonomyAsync` is `editAutonomy` without blocking the board.
- **Autonomy message** (`src/board/autonomywake.ts`): one `thread send` to the PM per change that isn't the PM's own, and one when an until-time passes. First sight is the baseline; a held or paused programme is told once it runs again; a failed send is retried; only a value origin has is sent; a closed programme gets none, and the PM's own change doesn't swallow its until-time.
- **Demo:** `braid board --demo` shows the states.

Two differences from the mockups, both in the running app: the until-time field is the browser's own date and time input, and a working programme's one-line row on a phone says the preset as text, with the chip in its details.

Anything open: on the throwaway test project the card showed the new preset 10 to 15 s after the set (the set itself took 5 to 13 s, the rest is the board's next read; that project's GitHub read fails, which may slow it). Not compared with the other board actions.

Docs updated: `docs/board.md` (the Autonomy paragraph under Programmes, the action list, the demo), `docs/autonomy.md` (the card sets it too), `docs/decisions.md` (D0173.4). Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/braids-format.md` (already names the board), `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI help.

For later items (from the review's suggestions and this work):
- A message pending for a held programme lives in the board's memory: a board restart before the Go loses it, as does an until-time that passes while no board runs. Keeping what was told on `braid-requests` would fix both.
- The card takes the project default, presets and `merge: all` from the checkout; `braid programme autonomy` and `accept --programme` read `origin/main`, so a stale or branched checkout can disagree with them.
- A CLI change whose push failed shows on the card as the local value, with nothing on the card saying origin differs.
- The built screenshots show no past-until chip (`free ended …`); a test covers the words.
- The board's action list in `docs/board.md` also leaves out `close`, `queue` and the lane moves (it did before this strand).

Needs the user: none

## Final screens

![Desktop: cards](run/built-desktop-1-cards.png)

![Desktop: control](run/built-desktop-2-control.png)

![Desktop: details](run/built-desktop-3-details.png)

![Phone: cards](run/built-phone-1-cards.png)

![Phone: control](run/built-phone-2-control.png)

![Phone: details](run/built-phone-3-details.png)

## Impact

- components: the board gains the chip, the control, the `autonomy` action and the autonomy message to the PM. `PlanRead` gains optional `autonomyLog` and `context`, and `Programme` an optional `autonomy`; `rg "PlanRead|readPlans" src` shows the other readers take the plan and its error only. `editAutonomy` keeps its behaviour (its only other caller is `braid programme autonomy`).
- data: the board now writes the `autonomy:` line and a change-log line on `pm/<slug>`, the same commit the CLI makes.
- upgrade: as 0173/A: a braid older than 0173 refuses a plan with `autonomy:`, so every machine updates before the first switch, the board's included.
- docs: board.md, autonomy.md, decisions.md.
- client communication: a running PM can now get `Autonomy: pm/<slug> now …` messages; 0173/C's skill text covers reading the preset.

## Verified

- The worker gate passed: `npm run verify -- -Tests <26 files>` ran 292 tests with 291 passing; the one failure was the list of `thread send` callers, which needed the new file. With it named, `npm run verify -- -Tests test/board-hold-go.test.ts` gave 24 tests, 24 pass, 0 fail. The picker suggested every test because `web/src` is unclassified. The set: the new test, programme-autonomy, plan-queue, programmes, programme-close, queue-take-wake, board, board-actions, board-async, board-line, board-wake, board-wake-delivery, board-projects, board-sprinter, board-snapshot, board-questions, board-hold-go, board-requests, board-card-chip, board-notices, board-nudge, board-no-false-stalls, board-cheaper-reads, process-budget, startup-modules, git-pin. Left to CI: the tests of CLI commands, launch, clean, trace and metrics, which this change doesn't reach.
- The action writes the line and refuses bad input without writing; the message goes once per change and once per passed until-time, not at first sight, for the PM's own change, after a restart or while held: `test/programme-autonomy-board.test.ts` (4 tests, fixed clock, fake t3).
- A live set from desktop and from a phone-width page changes `origin/pm/demo` as 0173/A writes it: `run/live-git-show.txt`, `run/built-live-*.png`, on a throwaway origin and clone with temporary home folders (`node run/built.mjs`).
- The screens: `run/built-{desktop,phone}-{1-cards,2-control,3-details}.png` on `braid board --demo`.
- The mockups and the approval: `run/*.png` (not `built-*`), log 2026-12-17.

- After the review: a declined push fails the action and leaves both refs, the message waits for origin: `test/programme-autonomy-board.test.ts` (5 tests).
- After the review, the gate on the 17 test files the fix reaches gave 218 tests, 217 pass, 1 fail: `process-budget`'s "within 30 s asks origin for nothing", which took 70 s under load; that file alone then gave 21 of 21. CI runs the full suite.

## Assumed or not checked

- assumed: the message reaches a real PM thread as the fake t3 runner receives it; no board sent one to a real T3 thread.
- not checked: the live run used `--no-pause`, so the running board didn't send the message there.
- not checked: the control in a real phone browser; phone shots are headless Edge at 390 px.
- not checked: the `datetime-local` field in Safari or Firefox.
