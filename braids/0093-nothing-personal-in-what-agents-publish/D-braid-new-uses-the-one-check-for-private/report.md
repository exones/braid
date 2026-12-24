# 0093/D: braid new uses the one check for private details

Done. `main` at 46d5c5733 is merged in, `braid new` checks its title and `--slug` through `src/braids/private-text.ts`, and an agent's question in T3 that names a private detail no longer reaches the public record (added by the PM on 2026-12-23). Code commit: 4244e4716, with the full suite green on Windows and Ubuntu; the commit after it changes only `braids/`.

## What changed

- `src/commands/edit.ts`: `checkPublicName` calls `checkPublicText`, so the refusal has the same form as every other command's: the field, the words, what to write instead, and "nothing was reserved or created". It runs before the fetch and the reservation. Each name also counts in the form a slug gives it (`slugify`: dots and spaces become hyphens). When the title is clean, the folder name made from it is checked too, as 0191/A did ("study local7" makes `study-local7`).
- `src/board/t3-requests.ts`: a T3 question is checked whole, before the cut to 300 characters. When anything is found the record gets "The question names private details: read it in T3" and none of its words, and the request opens as before. A question where nothing is found is recorded as before (paths that start with `~` are still taken out).
- The same request's context has a "Who" line with the braid's title, which an agent writes and `braid edit --title` doesn't check: a title that names a private detail is left out there.
- The rest of that request can't hold agent-written text: the item id, the role, the thread id, T3's request id, times and fixed words, and the programme's slug, which is already the name of a public branch. A thread's title is not published. The PM's message (`pmMessage`) repeats the recorded text, so it has the neutral line too.

## The merge

9224126b8 merges `origin/main` at 46d5c5733 and only solves the conflicts. It doesn't compile alone; 4244e4716 moves `braid new` over.

| File | Conflict | Solved |
| --- | --- | --- |
| `src/braids/holds.ts` | `main`'s `HoldTextError`, `machineNames`, patterns, `privateIn` and `checkHoldText` against this braid's call of `checkPublicText` | this braid's; `main`'s other change in the file (a reservation is no activity) merged by itself |
| `src/cli.ts` | the help of `drop` | `main`'s text (a thread that can't be read), with this braid's words on the public why |
| `docs/cli.md` | the row of `braid drop` | the same |
| `docs/braids-format.md` | the lifecycle events; `braid drop` | `main`'s `reserved` event and unread threads, with this braid's links to "Public text" |

After the merge, the word diff of the four files against `main` holds only this braid's wording and the removed second check.

## Other entry points from main

Searched `main`'s diff since the last merge (81e1f8f44..46d5c5733, `src`) for added lines with `writeBranch`, `lockedBranch`, `writeRecord`, `writeInbox`, `recordEvent`, `openRequest`, `addEvent` or `setContext`, and all of `src` again with the search in 0093/B's report plus `reserveNumber`. The only new writer is `reserveNumber`, called by `braid new` alone: it publishes the folder's name (checked now), a time, and the thread id T3 gives the command. 0195 and 0097 brought none.

## Docs

Updated: `docs/braids-format.md` ("Public text", the reservation), `docs/cli.md` (`braid new`), `docs/board.md` (Waits for your approval in T3), `docs/decisions.md` (D0093.2 with the exception, pointers in D0158.1 and D0191.1), the help of `new` and `drop` in `src/cli.ts`. Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Only names are found in a slug. An IP address or a Tailscale name written with hyphens in `--slug` (`192-0-2-7`) passes, as it did in 0191/A's version; in a title both are refused.
- T3 questions already on the record keep their text.
- Leftover 2026-12-23-h1k6 can be closed (the PM does it).

For later items: `braid edit --title` and `braid strand new` don't check a title. Neither writes it to a record branch, but the brief is committed to a public branch.

Needs the user: none

## Impact

- components: `braid new`'s refusal has new wording and is a `PublicTextError`, still exit 1. `wantedOf` takes the repository's folder in place of path prefixes; its only caller besides tests is `t3Requests`. `whoLine` leaves out an empty title; its callers are `wantedOf` and `test/sprinters.test.ts` (`git grep -nE "wantedOf|whoLine" -- src test`). `privateIn` and `checkPublicText` are unchanged.
- data: new requests only; an open T3 request is still matched by its "done when", so none opens twice after the upgrade.
- docs: the docs above.

## Verified

- The full suite is green at 4244e471612e9c066d6f72cff1a261875f2160df: `braid pr wait 739 --head 4244e47…`, exit 0 (the first wait ended after 20 minutes with Windows still running). [Run 51447635765](https://github.com/exones/braid/actions/runs/51447635765): verify (windows-latest) 2251 tests, 2250 pass, 0 fail, 1 skipped, Pester 175 passed; verify (ubuntu-latest) 2251 tests, 2247 pass, 0 fail, 4 skipped, Pester 173 passed, 2 skipped. `main`'s new `test/reserve.test.ts` and `test/t3-cli-signed-read.test.ts` are part of the suite.
- The worker gate: `npm run typecheck`, exit 0, on the same code.
- One check: `grep -rnE "function (privateIn|machineNames)|const (TAILSCALE|IPV4|IPV6|GITHUB_OWNER|codedHome)\b|HoldTextError|PrivateHit" src` finds each once, all in `src/braids/private-text.ts`, and no `HoldTextError` or `PrivateHit`.
- `braid new` refuses each kind in the title, and a name in `--slug`, also one whose dot or space became a hyphen; no branch moves on origin or in the clone, and no folder is made: `test/reserve.test.ts`, "a title or --slug naming …", and `test/private-text.test.ts`, "every command that publishes a text …", passed in both CI jobs. 0191/A's cases are all kept; only the quoted wording changed.
- A T3 question of each kind, and one with the name after the cut, is recorded as the neutral line and still opens a request; an ordinary long question is recorded as before; the record branch's files and commit messages and the PM's messages hold none of the planted words: `test/board-t3-requests.test.ts`, "a T3 question that names a private detail …", passed in both CI jobs.

## Assumed or not checked

- inferred: the new tests fail without the change. Not shown, since that needs a local run; each asserts the refusal's words or the neutral line, which only the new code gives.
- assumed: T3's request id holds no agent-written text; it goes into the request's "done when" as before.
- not checked: the installed CLI and board by hand.
