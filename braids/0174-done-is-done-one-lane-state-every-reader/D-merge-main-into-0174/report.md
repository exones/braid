# 0174/D: Merge main into 0174

## What changed

`origin/main` at 9abf3d82 (0170, 0173, 0175) is merged into the braid branch by a merge commit (4cd0d75d). How each conflicting file was resolved:

| File | Resolution |
|---|---|
| `src/braids/check.ts` | warnings keep both: 0174's `doneNotCarried` and main's `ciWarnings` |
| `src/cli.ts` (help) | 0174's `edit` line, main's `backlog` line (held braids), and main's `accept` line (`--programme`) with 0174's "recorded as Done" sentence |
| `src/cli.ts` (`check --plan`) | main's preset check for `autonomy:` kept; `planNotes(plan, done, false)` kept (offline record read, 0174/A). Main's queue refusal now gets its statuses from `recordStatuses` too, so a braid Done on the record is refused in the line; its comment says so |
| `src/commands/board.ts` | wake steps keep 0174's `doneRecorder()` first and main's `autonomyWaker` |
| `src/commands/done.ts` | imports of both |
| `docs/braids-format.md`, `docs/cli.md` | each conflicting line merged word by word, both sides' sentences kept |
| `docs/decisions.md` | rows of both kept (D0170.x, D0174.x, D0175.1); no id clash |

One test fixed: two tests in `test/programme-autonomy.test.ts` (0173) read the programme from the record's last event. With 0174, a merge `braid accept` makes adds `done` after `accepted`, so they now find the last `accepted` event. No product code relies on the order (`rg` over `src/` for event reads: they search by kind).

After the review at 09adfb93: `docs/braids-format.md` still said the queue refusal and the row note read a braid in the working tree; both lines now say what `check --plan` reads (record and stored status, wherever the braid lives). New test in `test/done-record.test.ts`: `check --plan` refuses a queued braid that is Done only on the record, its stored status Working.

## Why

0174's final PR into `main` conflicted after 0170 and 0173 merged.

## Validation

See Verified. CI runs the full suite on the PR.

Docs: the two sides' texts are merged as above; no new behaviour, so no other doc is affected.

## Open

For later items: none.

Needs the user: none.

## Impact

- components: the `braid` CLI and the board now carry both sides; `braid check --plan`'s queue refusal reads statuses as the record has them.
- docs: `cli.md`, `braids-format.md`, `decisions.md` and the CLI help hold both sides' text.

## Verified

- `origin/main` (9abf3d82) is in the head: `git merge-base --is-ancestor origin/main HEAD`, exit 0.
- No conflict markers: `rg -n '^(<<<<<<<|>>>>>>>)' .`, no output (exit 1).
- Gate: `npm run verify -- -Tests <112 files>`, exit 1, `ℹ tests 1257`, `ℹ pass 1255`, `ℹ fail 2`, 581 s. Both failures were the two `programme-autonomy.test.ts` assertions above.
- After that test fix, and typing the parameter those two lines take (CI at 09adfb93 failed the typecheck with TS7006; the first run had typechecked before the fix): `npm run verify -- -Tests test/programme-autonomy.test.ts` (typecheck, build, tests), exit 0, `ℹ tests 16`, `ℹ pass 16`, `ℹ fail 0`. The whole set was not run again: only that test file changed.
- The set: every `test/*.test.ts` named for the board, done, clean, check, plan, programme, queue, line, lifecycle, stored statuses, stale, edit, cli, evidence, braids, start, launch, requests, holds, pauses, inbox, readiness, coordinate, trace events, autonomy, git pinning, log stdin, accepted PRs and PR commands, with `process-budget` and `github-cache` (the offline guards). The picker suggested every test (`src/cli.ts` is shared); the rest is left to CI.
- After the review items: `npm run verify -- -Tests test/done-record.test.ts,test/programme-autonomy.test.ts` (typecheck, build, tests), exit 0, `ℹ tests 36`, `ℹ pass 36`, `ℹ fail 0`.
- Review at 09adfb93: https://github.com/exones/braid/pull/623#issuecomment-7822342338; its blocking finding was the typecheck, fixed at 5e8451f5.
- `braid check`: `braids OK: 169 braids, 319 strands`, with two warnings (0084/F's missing Done on the record, the shipped `free` preset).

## Assumed or not checked

- assumed: the Pester suites main added (`Publish-Npm`, `Test-PlanDocs`) pass; they reach no resolved file and CI runs them.
