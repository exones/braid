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

Docs: `docs/cli.md`, `docs/development.md` and `docs/decisions.md` (D129) updated. README.md, docs/getting-started.md, board.md, autonomy.md, braids-format.md, roadmap.md, npm-distribution.md and the CLI's help text are unchanged: nothing in them is made untrue.

For later items: none

Needs the user: none

## Impact

- components: the CLI. The nine commands above now refuse (`log`: warn about) a wrong `--thread` id, and take up to 0.7 s longer when a thread other than the host's own is given. `THREAD_FLAGS` is read only by `src/cli.ts` and `src/commands/thread-check.ts`; the check runs only from the CLI, so the board's in-process actions are unaffected (`rg "thread-check\.js" src`: `src/cli.ts`).
- components: `scripts/Verify.ps1` rejects an empty `-Tests` list.
- docs: the list of checked commands, `BRAID_STACK`, and the empty `-Tests` rule.

## Verified

- Red on the old source (the new tests, the four source files at 1f3e5185): `node --test test/thread-check.test.ts` 9 pass, 3 fail ("an id short of its prefix is refused …", "log is warned about a wrong id …", "an unexpected failure shows its own message …"); `scripts/Test-Pester.ps1 -Path test/pester/Select-Tests.Tests.ps1` 27 passed, 3 failed (the three empty lists).
- Green with the change: the same runs, 12 of 12 and 30 of 30.
- Worker gate: `npm run verify -- -Tests <49 files>` in a scratch home with T3 access `cli`: docs gate passed, typecheck and build passed, tests 612, pass 612, fail 0, skipped 0. It took over 30 minutes on a loaded machine.
- The picker (`-List`) suggested every test (`src/cli.ts` and `scripts/Verify.ps1` are shared). The set run instead: the test files that pass `--thread` or drive the changed commands, plus `cli` and `startup-modules`; the rest is left to CI.
- The 413 quote: read from the J1 OpenAPI file (same version hash as the source line), `GET /rest/api/3/issue/{issueIdOrKey}/remotelink`, on 2026-12-22.

## Assumed or not checked

- assumed: the new checks against a real T3; only fake lookups were used.
- assumed: the full test suite and Linux; CI runs both.
