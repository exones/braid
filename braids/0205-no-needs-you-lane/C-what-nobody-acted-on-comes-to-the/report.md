# 0205/C: What nobody acted on comes to the Questions panel

## What changed

- The Questions panel holds rows that aren't questions (`src/board/rows.ts`, `web/src/Rows.tsx`): a merge with no request and a T3 wait with no request among the questions; alarms, weekly limits, failed pauses and a silent PM in "Something broke" below them; alarms still with an agent in a folded "With agents: N".
- Whether an alarm is the user's is read from 0205/B's climb, never worked out again.
- "Leave it" writes `<fault> left` to `.braid/broke.json` (action `alarm-leave`); the row, its count and its push go until the fault ends.
- Pushes come from the rows, so the phone hears of what the panel holds. Titles say what it is. Keys in `.braid/notified.json` keep their form. The limits pause's `weekly` and `failed` pushes are now the rows'. A PM question to the user on a Done item pushes.
- `braid board --demo` shows every kind of row (braids 0042 to 0045 and a silent programme).
- A T3 wait says since when the board first saw it (`<thread> waits` in `broke.json`): T3 gives no time.

## Why

The lane "Needs You" goes in 0205/D, so what waits for the user needs a place first.

## Validation

See Verified. Pictures from `braid board --demo` are in `screens/`; the approved mockups are in `../A-mockups-the-board-without-needs-you-on-a/mockups/` (3-panel, 4-panel-empty, 6-phone).

| Mockup | Built |
| --- | --- |
| 3-panel | `screens/desktop-panel.png`, `screens/desktop-panel-open.png`, `screens/desktop-broke.png` |
| 6-phone | `screens/phone-requests.png`, `screens/phone-broke.png`, `screens/phone-alarm-open.png`, `screens/phone-merge.png` |

Differences from the mockups:

- "With agents" is folded; the mockup draws it open.
- A merge with a request stays a one-line question as other questions do; Merge and Open PR are in the opened card.
- Alarm rows are folded until clicked, as picture 3's second row; merge, limit, PM and T3 rows show their detail on the desktop and fold it on the phone.
- With several projects shown, each row has its project tag.
- The weekly limit's line also names its braids.
- The demo's silent PM is `site-search`, not `docs-site`.
- A Kind filter hides "Something broke": those rows are no question kind.
- No picture of the empty panel (4-panel-empty): the demo always has rows.

## Behaviour changes to know

- A long turn's push is cleared when the turn ends (before, it stayed on the phone). Its key is kept 8 days, as a weekly and a failed pause's are, so the same turn or pause isn't pushed again when its row goes and comes back. In `notified.json` such a key's value is when it was sent, followed by the item while the push is on the phone.
- A merge, T3 or alarm row that leaves and is newly in the panel again (a hold released, a request withdrawn) pushes again.
- A failed pause pushes once the alarm reaches the user, not when the pause is recorded; the board's `pause reached n/m` push is as before.
- The weekly limit's push names the braids, not the roles to move. The weekly row and push stay while the window lasts, beside a partial or failed pause's row. Two weekly windows of a provider are one row and one push.
- A T3 wait with no request pushes "Waits in T3" once a second read still has it.

## Docs

- Updated: `docs/board.md` (Questions panel, new "What broke", Notifications, Done items, stalls), `docs/decisions.md`, `README.md`, `docs/getting-started.md`.
- Unchanged: `docs/cli.md` (no command or flag changed), `docs/autonomy.md`, the CLI help in `src/cli.ts`, `docs/development.md`, `docs/braids-format.md` (it doesn't describe `broke.json`), `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

For later items:
- A demo state with an empty panel, to see "Nothing waits for you."

Needs the user: none

## Impact

- components: the board's Questions panel, `/api/board` and `/api/all` (`rows`, `withAgents`, `unsure`), the action `alarm-leave`, the notifier and its titles. `pushesOf` is read by `src/board/programme.ts` and `src/notify/notifier.ts`; `shownCount` by `web/src/App.tsx` and `web/src/Questions.tsx`; `limitPush` by `src/board/steerer.ts` (searched with `rg -w`). `needsYouCount` is unchanged.
- data: `.braid/broke.json` gains `<fault> left` and `<thread> waits`; `.braid/notified.json` keys keep their form. Files written before load as they are.
- docs: the panel, "Leave it", With agents and the push titles.
- client communication: the README for users; phones get new titles.

## Verified

- Type check (the worker gate) passes: `npm run typecheck` → `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`, exit 0.
- Each kind of row appears at its time, counted and pushed once, and goes with its reason, with and without a PM; nothing shows twice; "With agents" before and after; "Leave it" over a restart and a new fault; a `notified.json` written before pushes nothing twice; the demo has every kind: `test/board-rows.test.ts`, pass 47, fail 0. It has a table per kind of row (an unsure read, a restart, the row away and back, its end), the pause's states, a `notified.json` with `main`'s key forms, and the PM's question on a Done item.
- The new tests can fail: with the pause row's protection and the weekly filter reverted, 2 of them fail (the failed pause on the phone, the pause's states).
- On the final code: `test/long-turn.test.ts` 12/0 (the "same turn" assertion is back), `test/notify.test.ts` 23/0.
- CI at 8327fbe4 failed two older tests on Ubuntu (a PM question on a Done braid now pushes; the count's call sites changed). Both are updated: `test/request-gaps.test.ts` 9/0, `test/board-questions.test.ts` 17/0.
- On earlier commits of this PR: `test/programmes.test.ts` 20/0, `test/states.test.ts` 9/0, `test/notify-rule.test.ts` 18/0, `test/pm-asks.test.ts` 7/0, `test/board-steer.test.ts` 52/0.
- The demo page renders the panel with no script errors on desktop and phone: headless Chrome over `board --demo` with a scratch home, pictures in `screens/`.

## Assumed or not checked

- assumed: the other test files are unaffected; CI runs them.
- inferred: "Merge PR #N" with no request is missing from the panel on `main` (it has no rows at all); the new test was not run there.
- not checked: a real phone, and a real push.
- not checked: the `merges#…` key is tested on a hand-made board, and the `paused`, `resumed` and `extended` keys only as kept: the board derives no push for them.
