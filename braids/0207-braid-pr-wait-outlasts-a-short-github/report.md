`braid pr wait` now keeps waiting when GitHub doesn't answer for a moment. A failed read (a timeout, a network or server error, a rate limit, an unreadable answer, an error not recognised) is tried again at the next poll, within `--timeout`. Five in a row end the wait with exit 2, naming the last error and the count; one good read resets the count. No such PR or repository, not signed in, no permission and `gh` not installed still end at once with exit 2. A time limit that passes during failed reads is exit 3 and says GitHub could not be read at the last poll.

The change is the loop in `src/commands/pr-wait.ts` and a small `cantPass` there, which reuses `noGithub` and `rateLimited` from `src/board/ghfailure.ts`. `timedOut` and `notInstalled`, named in the brief, weren't needed: a timeout is just a read to try again, and `noGithub` already covers `gh` not installed.

Docs checked (`docs` in `BRAID.md`):

- Updated: `docs/cli.md` (`braid pr wait`), `docs/decisions.md` (D131), the help text in `src/cli.ts`.
- Unchanged, still true: `README.md` and `docs/getting-started.md` (mention `braid pr wait` without its failure answers); `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (nothing about exit 2).

The CI box stays open until CI is green on the final head: https://github.com/exones/braid/pull/821/checks

Decisions: D131 amended as the brief settles. Own: a `gh` rate limit is tried again although it answers HTTP 403, which otherwise ends the wait as "no permission"; a "no git remotes" or unknown-host answer ends at once, as there is no GitHub to ask; the red run of the new tests is the one test file on this computer, not a separate CI run.
For later items: none
Needs the user: none

## Impact

- components: the `braid` CLI, `braid pr wait` only. A failed read no longer ends the wait at once, and exit 3 can now mean GitHub was not read. Its only callers in the code are `src/cli.ts` and `test/launch.test.ts` (`rg prWaitCommand src test`).
- docs: `docs/cli.md`, D131 and the help text say what exit 2 and 3 now mean.

## Verified

- One failed read then a green one is exit 0, five in a row are exit 2, a good read resets the count, the errors that stay take one `gh` call, and a time limit during failed reads is exit 3: `test/pr-wait.test.ts`, `npm run build` then `braid gate -- npm run test -- test/pr-wait.test.ts`, 40 tests, 40 pass, 0 fail.
- The new tests fail without the change: log `Measured:`, 2026-12-26 (40 tests, 30 pass, 10 fail).
- Type check: `braid gate` (`npm run typecheck`), exit 0.

## Assumed or not checked

- assumed: the words of `gh` for a missing PR or repository, a missing sign-in or a missing permission are as matched; taken from `gh`'s known messages, not reproduced against GitHub. A wording that isn't matched is tried five times and then ends with exit 2.
- CI on Windows and Ubuntu: not read at the time of writing.
