# 0214: A review can be launched for a braid's extra pull request

## What changed

- A PR's full URL in this repository takes it for the named item though its branch isn't the item's own (`early/<number>-…`, `docs/<number>-…`), also for a Done braid, and the command prints one line naming the branch: `braid launch` on stderr, `braid facts` in its output, `braid pr wait` after its verdict.
- A bare number on such a branch is still refused; the message gives the full URL, with a condition ("if this is the PR you mean"), because a bare number can also find an unrelated PR of a second repository's number. `launch` and `pr wait` also say to pass the other repository's URL; `facts` doesn't, as it refuses one.
- Another braid's or strand's own branch is refused by number and by URL, and the message advises no URL.
- A review launched for such a PR tells the reviewer it is an extra PR, so unfinished Completion boxes it doesn't claim aren't blocking; not for a `braid/<number>-<other slug>` branch, which `accept` reads as the item's own.
- `braid facts` on such a PR says "no size check: an extra PR" instead of "no braid item found".
- `braid launch --role` takes `reviewer`; `braid limits --role` takes `review`.

## Why

Such a review was refused and started by hand, off the record (leftovers 2026-12-24-8tt4, 2026-12-25-jyz5, 2026-12-27-n860; the user chose this fix, bumpy-lemon-dc9f).

## Extra PR reviews and the item's own PR

The review record (`.braid/reviews.json`) holds the item and the thread, no PR. `braid accept` takes the item's PR by its branch (`src/commands/done.ts:856`, keyed by `keyOfBranch`, `src/board/github.ts:452`) and the review link from its caller's `--review`. So a review of an extra PR on an `early/…` or `docs/…` branch is never the review of the item's own PR. A branch named `braid/<number>-<other slug>` counts as the item's for that keying, as before this change.

## Docs

`docs/cli.md`: the paragraph "A PR number or a PR URL" and the rows of `braid limits`, `braid launch` and `braid facts`. Help text in `src/cli.ts`. Decision D0214.1 in `docs/decisions.md` with its line in the decision log.

## Open

Nothing.

For later items: none

Needs the user: none

## Impact

- components: `braid launch --role review`, `braid facts`, `braid pr wait` (the shared PR check, `src/commands/pr-ref.ts`; `rg -n "requireItemPr|wrongItem" src` found these three callers), `braid launch --role` and `braid limits --role` names.
- docs: the new rule and role names in `docs/cli.md` and the help text.
- client communication: a coordinator may now launch a reviewer for an item's extra PR by its full URL.

## Verified

- Type check: `braid gate` (`npm run typecheck`), exit 0.
- `node --test test/launch.test.ts`: 56 tests, 56 passed.
- The new tests fail before the change: the same file with `src` of the parent commit: 56 tests, 8 failed (the six `0214:` tests and the two older refusal tests whose message changed).
- URL taken, also for a Done braid, and on its record: test "0214: a review launches for an extra PR by its URL".
- Refusals and the hint: tests "0214: a bare number on a branch" and "0214: another braid's or strand's own branch".
- `facts`, `pr wait`, both role names: the tests of those names in `test/launch.test.ts`.

## Assumed or not checked

- inferred: the two changed assertions in `test/facts.test.ts` pass; CI runs that file.
- inferred: an extra PR's review never counts for the item's own PR: from the code above, not a test.
