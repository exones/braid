# 0163 report

## What changed

- `braid log <id> --thread <t> -` reads the entry from stdin like `--file -`; empty stdin is refused (`braid log text must not be empty`).
- `braid log` output now ends `(staged, not committed)`.
- New `--commit`: refuses first, changing nothing, on a detached HEAD ("--commit needs a branch") or when other changes are staged (naming them; this thread's own log files of any date are not "other": all staged ones are committed together and named); otherwise commits the new entry's log file with those (`docs(braids): log <id>`) and runs `git push -u origin HEAD`. A failed push says the commit is local and gives the push command.
- Help text, `docs/cli.md` and `docs/braids-format.md` describe both. New test file `test/log-stdin-commit.test.ts` (7 tests).

## Verified

- Lone `-`, empty stdin, `--commit` commit and push, refusal with staged changes, failed push: `test/log-stdin-commit.test.ts`, 7 pass (adds: every staged log file of the thread, of any date, is committed with the new entry and named in the output;  an earlier staged entry of the same thread's log file is committed with the new one; a detached HEAD refuses before committing; the push-failure message has no doubled period) (run on a temporary repository with a bare remote, logEntry in a child process with piped stdin).
- Gate: `npm run verify -- -Tests <6 files>` exit 0, 43 tests pass, 0 fail. The picker suggested every test (shared `src/cli.ts`); I ran the new test plus cli, thread-check, trace-events, request-gaps and quiet-warnings (they read the help, docs or spawn the CLI). CI runs the full suite.
- Also `test/edit.test.ts` (pinned the old `Logged` line, updated): pass.

## Assumed or not checked

- assumed: `-u origin HEAD` is right for a coordinator's braid branch; a repository whose remote isn't `origin` gets the failed-push message.
- not checked: the full suite locally (CI does it).

## For later items

- Skills: the coordinator logs on its braid branch with `braid log <id> --thread <t> --commit -` (waits for 0162/F).

## Needs the user

none

## Impact

- docs: `docs/cli.md`, `docs/braids-format.md` and the CLI help text for `braid log`.
- components: `braid log` output gains `(staged, not committed)`; callers parsing `Logged <id>: <file>` exactly (`rg "Logged "` in src, test, skills) see a suffix.
