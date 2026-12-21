## What changed

- mcc6: a timed wait (`--to self`) replaces only its asker's open timed wait from the same `--thread`. A self-wait of another thread on the item stays open beside it (both wake their own thread). A queued record still replaces the asker's timed waits of the braid, as before.
- zus5: `braid answer` records who answered. `--from user|pm|coordinator` (`pm` still needs `--reason`). Without `--from`, a `--to pm` request that was not forwarded records the PM; everything else the user. Old records read as written.
- Help (`src/cli.ts`, usage lines), `docs/cli.md`, `docs/braids-format.md` and decision D0161.1 updated.

## Verified

- Self-wait from thread B stays when thread A opens one; same thread still replaces: `test/waits-answers-owner.test.ts` (two cases), passes.
- Answerer: PM for unforwarded `--to pm`, user otherwise, `--from` overrides, `--reason` without pm refused: same file. `braid requests`/board/wake read the recorded `by`, unchanged code.; a forwarded --to pm request answered without --from records the user (same file).
- Gate: `npm run verify -- -Tests <34 files>`, 299 pass, 0 fail (output in the artifacts folder).

## Assumed or not checked

- assumed: the board and `braid status` show the recorded answerer, because they already read the event's `by` (wake.ts, requests.ts, sends.ts); not looked at on a live board.
- Not run: the full suite (CI does). The picker suggested every test (shared `src/cli.ts`); I ran the 34 files that reach `ask`/`answer`/help.
- Not shown: the two commands' output in a throwaway repo; the tests run the same commands on a temporary repo.

## Impact

- components: `braid ask --to self` replacement rule and `braid answer` default answerer.
- data: new answers on `--to pm` requests record `by: pm`; old records unchanged.
- docs: cli.md, braids-format.md, decisions.md, CLI help.

## Deviations

- The brief says `--by user|pm|coordinator`. `braid answer --by` already means whose request to answer (D97), so I extended the existing `--from` (added `coordinator`) instead. `Decided:` logged.

For later items: skill lines (`braid`, `braid-pm`) that tell coordinators to start answers with "PM:" can now use `braid answer … --from pm --reason`, or rely on the default; proposal only.

Needs the user: none
