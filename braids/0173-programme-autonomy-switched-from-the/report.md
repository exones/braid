# 0173: Programme autonomy, switched from the board

## What changed

A programme's autonomy is now a setting the user switches at a given time, from the programme card (desktop and phone) or with one CLI call, and the PM acts on it.

- **0173/A (Programme autonomy in the plan and the CLI, #611):** an `autonomy:` line in the plan file's front matter on `pm/<slug>` (`<preset> [until <time> [then <preset>]]`), written only by `braid programme autonomy <slug> <preset> [--until <time>] [--then <preset>]` as one commit with a `## Change log` line. Past the until-time the then-preset applies, computed when read; no line means the project default. `braid accept <id> --merge --programme` merges a story or final PR into `main` only while the programme's effective preset, read from `origin/pm/<slug>`, has `merge: all`, and records the programme, preset and until-time. `ci: []` now reads as `all` (the PR's reported checks), and `braid check` warns on it.
- **0173/C (The PM and coordinators act on the programme autonomy, #612):** the braid-pm skill decides and forwards by the programme's preset and merges into `main` only with `--programme`; it launches braids without `--autonomy free`, using the short `PM-run` line; the braid skill and `AGENTS.md` say who merges into `main`. Neither skill got longer (braid-pm 4875 → 4872 words, braid 8356 → 8355). Absorbed CLI changes: `braid programme autonomy <slug>` prints the effective preset's text, and `accept --merge --preset` into `main` is refused for a running programme's braid.
- **0173/B (The programme card switches autonomy, #614):** a chip on the programme card and details page opens the autonomy control (a popover on desktop, a bottom sheet on a phone; mockups approved by the user in gentle-pickle-tren). The board's `autonomy` action makes the same commit as the CLI, recorded as the user's. The board tells the PM once per change that isn't its own, and once when an until-time passes; never on first sight or after a restart.
- **0173/D (Docs, #616):** upgrade notes in `docs/getting-started.md`, the complete action list in `docs/board.md`, and smaller updates to the README, `docs/cli.md` and the roadmap.
- `main` (with 0175, braid accept reads T3 within its limit) merged into the braid branch; one conflict in `docs/cli.md`'s `braid accept` row, resolved by keeping both texts.

Why: the user wants to switch the programme between "out for two days, work autonomously" and "here, go steady" without editing files, and have the PM merge into `main` only while that setting allows it.

Completion: every box holds (see Verified). Nothing left open.

## Decisions

From the log and the requests: the plan, with its three questions decided as recommended (curly-helmet-fb2n); the one-line `autonomy:` value; `ci: []` read as `all`; new PM-run braids on the project default; the upgrade rule that no plan gets `autonomy:` until 0173 is in `main` and installed everywhere (the PM, 2026-12-17); 0173/C's two absorbed CLI changes; 0173/B's mockups (gentle-pickle-tren). Recorded: `braid decisions 0173`.

## Client notice for the PM (send after the merge into `main`)

> braid 0173 (programme autonomy) is in `main`.
> 1. Update the CLI and skills on every machine that runs braid on your project (`scripts/Install-Skills.ps1`). Until all of them are updated, don't add `autonomy:` to any plan: an older CLI refuses it and reads the plan as unreadable.
> 2. `ci: []` in `BRAID.md` now means the PR's reported checks, as `ci: all`.
> 3. PMs: reread `braid-pm`. You decide and merge by `braid programme autonomy <slug>`, launch braids without `--autonomy free` and with the short `PM-run` line, merge into `main` only with `braid accept … --merge --programme` while the preset has `merge: all`, and take back forwarded handovers when it switches to that.
> 4. With no `autonomy:` on the programme and no default in `BRAID.md`, new work runs on `careful`: nearly every decision and merge goes to the user.

For later items: none beyond the inbox leftovers captured from the strands' reviews.

Needs the user: the merge of this PR into `main` (it changes the skills and `AGENTS.md`).

## Verified

- Switch from the card on desktop and phone, and with one CLI call, shown in the plan file with a change-log line: 0173/B's live run on a throwaway origin (`B-the-programme-card-switches-autonomy/run/live-git-show.txt`, `run/built-live-*.png`); the CLI commit: 0173/A's test "braid programme autonomy sets and prints…" (`test/programme-autonomy.test.ts`).
- Past the until-time the then-preset applies wherever it is read, and the running board tells the PM once: 0173/A's test "the effective preset follows the until-time…" (fixed clock, one second either side), "braid autonomy uses accept's programme lookup…"; 0173/B's `test/programme-autonomy-board.test.ts` (fixed clock, fake t3: once per change, once per passed until-time, none at first sight, after a restart or for the PM's own change).
- `accept --merge --programme` merges under `free` and refuses under `steady`, `careful`, a past until with `then steady`, the default `careful`, and for a braid in no programme or a stopped one: 0173/A's test "accept --merge --programme merges a story only while…"; it was seen failing on a known bad case (the `pm/*` ref strip) before the fix.
- Skills and `AGENTS.md` say who merges into `main`, no longer than before: 0173/C's `wc -w` before and after (braid-pm 4875 → 4872, braid 8356 → 8355) and `git diff acd621d7 -- AGENTS.md` (one sentence).
- Docs: 0173/D's report lists each doc in `BRAID.md` `docs` as updated or unchanged.
- CI: every strand PR green on `verify (ubuntu-latest)` and `verify (windows-latest)` (#611, #612, #614, #616); `braid ci 0173` green at 010dd73 before the merge of `main`. CI on this PR checks the merge with `main`.

## Assumed or not checked

- assumed: the board's PM message reaches a real PM thread as the fake t3 runner receives it; no board sent one to a real T3 thread, and the live run used `--no-pause` (0173/B).
- not checked: the control in a real phone browser (headless Edge at 390 px), and the `datetime-local` field in Safari or Firefox (0173/B).
- not checked: a live PM run under the new skill text, merging with `--programme` end to end; the PM's first `free` switch after the install will be the first.
- inferred: how an older CLI reacts to `autonomy:` (refuses the key) comes from 0173/A's report; no older CLI was run.
- not checked: the build after merging `main` into the braid branch was not run locally (`gate.braid` is `none`); CI on this PR runs the full suite on it.

## Impact

- components: the `braid` CLI (`braid programme autonomy`, `accept --merge --programme`, `accept --merge --preset` refused into `main` for a programme's braid, `ci: []` as `all`, the `braid check` warning, a `Programme:` line in `braid autonomy`); the board (the chip, the control, the `autonomy` action, the PM message); the braid-pm and braid skills; `AGENTS.md`. Handled in A to C.
- data: the plan file on `pm/<slug>` gains the `autonomy:` line and change-log lines; the `accepted` event on `braid-requests` gains an optional `programme`. Additive; older CLIs skip the event field. Handled in A and B.
- install: nothing new to install; `scripts/Install-Skills.ps1` brings the CLI and the skills as before.
- upgrade: a braid CLI older than 0173 refuses a plan with `autonomy:`, so every machine updates before the first switch; `ci: []` now waits on and requires the reported checks; PM-run braids launched from now on, and programmes without `autonomy:`, run on the project default (`careful` when `BRAID.md` names none); a braid on its own `free` can't merge into `main` with `--preset` while it is a programme's row. In the upgrade notes (0173/D) and the client notice above.
- docs: README, getting-started, cli, board, autonomy, braids-format, decisions (D0173.1 to D0173.4), roadmap, the CLI help, the braid-pm `plan-format.md`. Handled in A to D.
- client communication: the PM sends the client notice above to running PMs and coordinators after the merge into `main`. Owner: the PM.
