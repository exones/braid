# 0170/C: CLI and records leftovers

## What changed

All 16 rows of `triage.md` marked `fix 0170/C` still held on the braid branch and are fixed. No record format, `.braid/` state, skill or UI change.

| leftover | what the code does now | commit |
| --- | --- | --- |
| 2026-11-23-14vt | `braid board --service` gives its log the address file's owner-only ACL on Windows, before writing; if that fails it writes the log and says so in it | e83a7ec6 |
| 2026-11-26-k3fv | `braid launch --help` prints the launch help line. The entry's other items (unknown `--child`, `?.` in a research message, demo comments, limits.md wording) are not changed, as triage.md says | f86748ac |
| 2026-11-26-qt6g | `braid launch` names the unreadable file and reason (exit 2). `braid start` already did on this branch | f86748ac |
| 2026-12-11-w3no | same fix as qt6g | f86748ac |
| 2026-12-04-iyeu | `braid launch --help` as above; a strand of an `experiment`-labelled braid also gets the experimenter line | f86748ac |
| 2026-12-16-4jje | the launch refusal for an item that is not ready names `braid start <id> --no-worktree --force`, not a `--force` that launch rejects; `braid start --no-worktree` gives the same text, plain `braid start` keeps "(--force starts it anyway)" (`test/start.test.ts` pins both). No test over every printed hint was added | f86748ac |
| 2026-12-15-vf91 | `braid facts` and `launch` with `--item` of a wrong number name their own command, without "braid braid pr" | f86748ac |
| 2026-12-16-270u | `hold` and `release` help say "a started braid with a row in a running programme's plan" | f86748ac |
| 2026-11-30-hb6t | the log file suffix is cut from the URL-decoded thread id, so delegated tasks get their own uuid's 8 characters; an id whose decoded tail is under 8 keeps the old suffix | a073a4d2, 66521b7f |
| 2026-12-12-gc4m | `braid log` without `--thread` uses `T3CODE_THREAD_ID`, else `user` | a073a4d2 |
| 2026-12-15-i5xx | a thread with several log files appends to the newest. A new file per day is not done: the format keeps one file per thread across days. The behaviour seen may have been hb6t (not shown) | a073a4d2 |
| 2026-12-15-c7vj | a lone `-` together with `--text` or `--file` is refused | a073a4d2 |
| 2026-11-27-hqaw | (1) a lone letter naming none of the request's stored options is refused, in the CLI and the board's answer action; (2) a `pm/<slug>` request with no `--thread` and no host thread takes the plan's `thread:`. Parts (3) title from a path and (4) gate time are not changed, as triage.md says | 8a6dce29 |
| 2026-12-16-lb9o | `braid unqueue` (and the board's Unqueue) on a braid in no line with a pre-0171 wait lifts that record, `by: user` | 8a6dce29 |
| 2026-12-15-3go3 | `braid accept` without `--review` records "reviewed by the coordinator on <PR url>" | a93b8b66 |
| 2026-12-15-10mr | with no remote `origin`, the record-branch warning says to add one, not to push to it | 30aacc66 |

Tests of older suites followed two intended changes (a3f30d73): `test/done.test.ts` expects the new accept text, `test/edit.test.ts` clears `T3CODE_THREAD_ID`. In `test/requests-options.test.ts` the assertion that a `C` on a one-option request is recorded as given now expects the refusal (8a6dce29).

## Docs

Updated: `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`, the CLI's help text (`src/cli.ts`). Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`; `docs/decisions.md` (no user decision was made).

For later items: (1) `braid launch --child` still accepts an unknown thread (rest of k3fv), propose-small. (2) A test checking every printed hint against its command's options (the idea in 4jje), propose-small. (3) A lone letter on a request without stored options is still recorded as text; refusing it would need a rule for options written only in the text, propose.
Needs the user: none

## Impact

- components: the `braid` CLI (`start --no-worktree`'s not-ready text, `launch`, `log`, `answer`, `ask`, `accept`, `unqueue`, record-branch warnings, help) and the board (its answer and Unqueue actions, the service log's permissions).
- data: a new log file name for delegated-task threads (older `...-command3.md` files stay and are not appended to by those threads); the accepted event's `review` text now holds the PR URL by default (`src/board/accepted-prs.ts` reads `/pull/<n>` from it).
- upgrade: `braid log` under an agent without `--thread` writes that thread's file, no longer `-user.md`.
- docs: the three docs above.
- client communication: none needed for skills; no skill changed.

## Verified

- Worker gate: `npm run verify -- -Tests <44 files>` at 66521b7f in a fresh single-branch clone, exit 0, 501 tests, 501 pass, 0 fail, docs gate passed. The picker suggested every test (`src/cli.ts` is shared); CI runs that. The 44: the changed tests and the suites around the changed modules (launch, log, requests, queue, board lane moves and requests, done, facts, pr wait, start, inbox, records, service, sprinters, pauses, startup and process budget).
- The new tests fail on the old code: run at b1435c63 with the new test files, one or more failures in each of launch (3), log-stdin-commit (1), requests-options (3, one of them the changed assertion), done-merge (1), requests-wait-answer (1), inbox (1), board-service (1).
- After review, `npm run verify -- -Tests test/start.test.ts,test/launch.test.ts` passed in the worktree with the added hint test (42 tests); no `src/` file changed since the gate above.
- In the worktree itself `test/braids.test.ts` "usage errors exit 1" failed once (`view 0009` printed nothing); it passes in the clone. That is leftover 2026-12-15-56x9, assigned to 0170/E.

## Assumed or not checked

- assumed: the Windows ACL on a real service log. The test checks the call and its order through a seam; `ownerOnlyAcl` itself is the address file's, and no service was started.
- assumed: Linux behaviour; CI checks it.
- not checked: the board page's Unqueue button on a real "not in the line" card; the board action calls the tested `unqueueCommand`.
