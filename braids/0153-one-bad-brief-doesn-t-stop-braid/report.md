# 0153 report

## What changed

- `loadTree` without a `skipped` list (what every per-item command uses) now keeps an unreadable item as a stand-in and writes one `warning:` line on stderr naming the items and `braid check`, instead of throwing. `assertReadable` makes `read` (status, launch, accept, start, next, clean), `find` (edit, brief, log, report, inbox), the start target strand, the accept braid log and `decisions` fail with the item's own reason when the item they act on is the unreadable one.
- Two existing tests that pinned the old strict loader now pin the new rule.
- `braid status` no longer prints the `check` readiness problem as a `not ready:` line (the warning replaces it); other readiness problems still show. `braid check` is unchanged and strict.
- Docs: `docs/cli.md` (rule and status line), `docs/decisions.md` D0153.1.

## Fix round 1

- `loadLiveBraids` (behind `loadKnownBraids`, `read`) now keeps its own skipped list, so an item unreadable in the working tree never gets a branch copy, and with `only` the braid acted on must be readable: `autonomy`, `handoff`, `view`, `title`, `braidOf` in requests.ts fail with its reason. `view` and `title` also guard the strand; `accept` guards its target strand before any merge.

## Fix round 2

- Merged `origin/main` (0151) into the branch; conflicts in `src/commands/start.ts` and `docs/decisions.md` kept both sides.
- `braid list` stays strict (`loadBraidsStrict`): `test/braids.test.ts` "malformed braids give a clear error" runs `braid list` and pins that; the brief allowed leaving list strict, so it is, and unmarked stand-ins are not shown there.
- `test/edit.test.ts` "a malformed brief stops edits": `braid edit` acts on the unreadable item itself, so it still fails with the reason (exit 2); the test now allows the one `warning:` line before `error:`.
- Ran every test file that greps `malformed|expected front matter|status must be one of|error: braids/` (13 files, 158 pass).

## Verified

- New `test/unreadable-other-items.test.ts`: status and start on a readable braid work beside a braid with an `In Review` strand, with the stderr warning; start of the unreadable strand and a status of a braid with broken front matter still fail or report; `braid check` still reports the file. Run: `node --test test/unreadable-other-items.test.ts`, 2 pass.
- Gate: `npm run verify` exit 0, 1371 tests, 1370 pass, 0 fail, 1 skipped (about 20 minutes; the picker suggested 117 of 132 files because store.ts is a hub). Two tests that pinned the old strict loader were updated: `test/clean-unreadable.test.ts` (loadTree without a list) and `test/readiness.test.ts` (status beside a bad brief).

## Assumed or not checked

- `braid list` stays strict (see Fix round 2).
- not checked: the commands `answer`, `forward`, `handover`, `note --from`, `strand new` by hand; they share the loader and `find`.

## For later items

- Let `braid list` show unreadable items marked as such instead of failing.

## Needs the user

none

## Impact

- components: every CLI command that loads braids no longer fails on an unreadable other item; it warns on stderr.
- docs: `docs/cli.md`, `docs/decisions.md` (D0153.1).
