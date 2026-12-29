# 0204/G: A Merge that waits doesn't go out after a later Hold

## What changed

- **Merge:** right before the coordinator is asked, the board fetches the record and the plans' branches and refuses the Merge when its braid, its programme or everything (Hold all) is held by a hold made after the Merge was pressed. It comes back on its card: "Not asked to merge: Merge: … was held after you pressed Merge; Go releases it". The comparison is the one of 0204/C (`lateHold` in `src/board/move-clicks.ts`, split out of `overtaken`): a Hold this board knows the press of counts by that press, any other by its time on the record, and a plan's hold that says no time counts as made now. Holds that can't be read are tried again, nothing is sent.
- A Merge the browser kept now carries its `age`, as a move does (`clicked` in the body); before, the board took it as pressed when it arrived.
- No new stored field: the Merge click uses `holds` and `clicked`, which moves have (`docs/braids-format.md`).
- A Merge pressed on a braid already held on the record still goes out. One pressed while a Hold is still on its way is refused, as before.
- **Send now:** the button in the Outgoing list and in its note has the phone's tap guard.
- **Start:** a coordinator that is still launching **is** told of a Hold pressed meanwhile. The Hold goes on the record while the launch runs, and the board's steerer finds no thread of the braid then; at a later refresh the new thread joins the hold's targets and gets the hold text (0086/F, "A thread that started on a held braid since its texts went"). Nothing needed fixing; a test now shows it.

## Why

A Hold stops what the user pressed before it. Since 0204 a Merge can wait (GitHub or T3 can't be read, or the browser kept it), so it could go out after a later Hold.

## Validation

See Verified.

## Docs

- Updated: `docs/board.md` ("Start and Merge on their way": what a later Hold does to a waiting Merge; Send now among the guarded buttons), `docs/decisions.md` (D0204.5), `docs/braids-format.md` (a Merge click's `holds`).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

For later items: none.

Needs the user: `none`

## Impact

- components: the board's Merge (all projects); Send now in the Outgoing list and note. Start is unchanged (test only).
- data: a Merge click's file may now hold `holds` and `clicked`; both already exist for moves, and older files without them still load.
- docs: `docs/board.md`, `docs/decisions.md`, `docs/braids-format.md`.

## Verified

- A waiting Merge and a browser-kept one aren't sent after a later Hold of each of the three kinds, and one pressed on a braid already held goes out: `test/board-launch-clicks.test.ts`, run alone under `braid gate`: 26 pass.
- Those six "isn't sent" tests fail without the fix: the same file against the old `src/`: 19 pass, 6 fail (the six), the three "already held" pass both ways.
- Send now takes no tap just after it appeared: `test/board-tap.test.ts`: 27 pass; with the guard taken out of `Outgoing.tsx` the two new tests fail (25 pass, 2 fail).
- A coordinator still launching is told of a Hold: the last test of `test/board-launch-clicks.test.ts`; it fails when the steerer's late join of new threads is switched off.
- Worker gate: `braid gate` (`npm run typecheck`), exit 0, no type errors.
- Docs links: `scripts/Test-DocsGate.ps1`: `docs-gate: passed`.
- The whole suite: CI on the PR's final head.

## Assumed or not checked

- assumed: a real phone and a real T3 behave as the fakes do; neither was used.
- inferred: the fetch before the check finds a Hold made on another computer; no test has a Hold that is only on `origin`.
