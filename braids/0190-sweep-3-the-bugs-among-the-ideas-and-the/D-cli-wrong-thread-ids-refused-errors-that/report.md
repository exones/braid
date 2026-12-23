# 0190/D report

## What changed and why

| Inbox entry | Result | Commit |
| --- | --- | --- |
| 2026-12-22-deos | `log`, `wait`, `queue`, `hold`, `accept`, `backlog`, `drop`, `programme` and `title` now check `--thread` as `ask` does. `log` is only warned, since the id just names its file. | 357e879e9 |
| 2026-11-24-l7dw(1) | An unexpected failure prints `error: <its message>`; `BRAID_STACK=1` adds the stack; exit code 5 stays. The rest of l7dw stays with 0098. | 357e879e9 |
| 2026-12-06-cs7q | `scripts/Verify.ps1` exits 1 with "-Tests is empty" when the list names no file, before it picks or runs anything. | 60a26f7ca |
| 2026-12-22-t7k8 | J1 in 0188/C's sources.md now quotes the 413 text. | d8328f62b |
| 2026-12-22-zs5e | 0188/B's report cites `two-clones.txt` 103-104 and `start.ts:45`, called at `:179`. | d8328f62b |

Choices the brief didn't settle:

- `queue` (the old wait forms) and `title` (ties a thread when tracing is on) also record the `--thread` id, so they are checked too.
- `log` says nothing when the id can't be checked: the warning about waking a thread doesn't apply to a log file.
- `notify send --thread` is not checked: it only builds a link and records no thread. `resume` and `release` take no `--thread`.

Tests that spawn the CLI now set T3 access `cli` in their scratch home, because the sign-in is stored per user, not per home (review finding):

- `test/edit.test.ts`: its five `braid log --thread` calls read the stored sign-in, and on a signed-in machine would have asked the real T3 and failed.
- `test/trace-events.test.ts`: one `pause --thread` did the same. `pause` was checked before this change and the test didn't fail on it.

The search: `rg -l -- '--thread' test` (45 files), then each run with the default keyring load replaced by one that records the call and throws, and a recording fake `t3` first on PATH. No other file read the sign-in.

Docs: `docs/cli.md`, `docs/development.md` and `docs/decisions.md` (D129) updated. README.md, docs/getting-started.md, board.md, autonomy.md, braids-format.md, roadmap.md, npm-distribution.md and the CLI's help text are unchanged: nothing in them is made untrue.

For later items:

- Some tests in `trace-events` and the start tests read T3 with `t3 thread list` through whatever `t3` is on PATH, so on a machine with T3 they ask the real one. It is not from this change (no `--thread` check runs `t3`); a fake `t3` for the whole test run would close it.

Needs the user: none

## Impact

- components: the CLI. The nine commands above now refuse (`log`: warn about) a wrong `--thread` id, and take up to 0.7 s longer when a thread other than the host's own is given. `THREAD_FLAGS` is read only by `src/cli.ts` and `src/commands/thread-check.ts`; the check runs only from the CLI, so the board's in-process actions are unaffected (`rg "thread-check\.js" src`: `src/cli.ts`).
- components: `scripts/Verify.ps1` rejects an empty `-Tests` list.
- docs: the list of checked commands, `BRAID_STACK`, and the empty `-Tests` rule.

## Verified

- Red on the old source (the new tests, the four source files at 1f3e5185): `node --test test/thread-check.test.ts` 9 pass, 3 fail ("an id short of its prefix is refused …", "log is warned about a wrong id …", "an unexpected failure shows its own message …"); `scripts/Test-Pester.ps1 -Path test/pester/Select-Tests.Tests.ps1` 27 passed, 3 failed (the three empty lists).
- Green with the change: the same runs, 12 of 12 and 30 of 30.
- Worker gate before the review fix (at bf4101a4): `npm run verify -- -Tests <49 files>`: docs gate, typecheck and build passed, tests 612, pass 612, fail 0, skipped 0.
- The sign-in reads before the fix: the recorded calls were the five `log` calls of `edit.test.ts`, then one `pause` call of `trace-events.test.ts`. The 12 `test/board*` files that pass `--thread`: 153 of 153, no call.
- Worker gate for the fix, with the recording stand-ins: `npm run verify -- -Tests` with `edit`, `thread-check`, `trace-events`, `trace`, `requests-options`, `requests-read`, `launch`, `line`, `notify`, `plan-queue`, `programme-autonomy`, `programme-close`, `cli`, `startup-modules`: docs gate, typecheck and build passed, 167 of 167. After the `trace-events` change, that file and `edit` again: 28 of 28, no sign-in read.
- Left to CI: every other test file. The picker suggested every test (`src/cli.ts` and `scripts/Verify.ps1` are shared).
- The 413 quote: read from the J1 OpenAPI file (same version hash as the source line), `GET /rest/api/3/issue/{issueIdOrKey}/remotelink`, on 2026-12-22.

## Assumed or not checked

- assumed: the new checks against a real T3; only fake lookups were used.
- assumed: the full test suite and Linux; CI runs both.
- assumed: the first gate run (612 tests) did no harm to the real T3. `edit.test.ts` and `trace-events.test.ts` then had no `access: cli`, so they may have read the stored sign-in and asked T3 about made-up ids (a read, nothing written).
