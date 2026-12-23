# 0190/E: braid accept says what happened and what to do next

## What changed and why

- **2026-12-17-rkem.** Both refusals of an open PR without what accept needs (a story's `--head`, a strand's `--head ... --merge`) name the PR's short head and ask to check it is the reviewed one.
- **2026-12-22-lkh2(1).** A step that fails after a merge says the PR is merged, which step failed and the command that finishes it. A rerun with `--log` writes a missing log entry once, with the acceptance as recorded, pushes one committed by a run whose push failed, and never writes a second one (the `Accepted: <id> at <head>;` line is the marker). Two causes of a stuck rerun are fixed: a pull stopped by a ref lock had already written the merged files into the checkout, and a failed `git commit` left the log file behind; both are taken back.
- **2026-12-21-8r3c(2).** `gh pr merge` refusing a stacked PR is reported in braid's words: nothing merged, the open PRs below, the `unstack` call with the stack number when GitHub gives it, and a warning against the asynchronous merge. braid calls neither.
- **2026-12-20-j456.** `read` (accept, status, next, launch) looks a braid no source here has up on `origin/<main>`, fetching it only then.

All changes are in `src/commands/done.ts` and `src/commands/coordinate.ts` (one small hunk). No refusal became a pass.

## Open

- The rerun that completes a log entry posts no PR comment: the first run may or may not have posted one, and the record and the log entry carry the same line.
- The stack refusal is not reproduced against a real stacked PR; its test fakes GitHub's message as the inbox entry quotes it.

For later items:
- 2026-12-20-j456 also asked that accept treat a PR someone else merged a moment before as done; `--head`/`--merge` on an already merged strand PR still refuses and names the command to run.
- 2026-12-21-8r3c(1) (workers open PRs outside a stack) is a skill line, with the user (triage.md).

Needs the user: none

## Impact

- components: the `braid` CLI: `braid accept`'s messages and rerun; `braid status`, `next`, `launch`, `start`, `drop` and `pr` commands share `read`, and now find a braid that is only on `origin/<main>`, after one `git fetch` of main.
- docs: the `braid accept` row of docs/cli.md.

## Verified

- Old code fails each behaviour: `node --test test/accept-says.test.ts` with `src/commands/done.ts` and `coordinate.ts` from 7fbd9bfd: tests 6, pass 0, fail 6 (j456 reproduced: `no braid 0003 (braid accept takes a braid number)`). The tests: "an open PR refused without --head names the PR's head (rkem)", "a failure after the merge names the step and the command; the rerun writes the log entry once (lkh2)", "a failed commit of the log entry leaves the checkout clean, so the rerun can write it (lkh2)", "a log entry committed but not pushed is pushed by the rerun, not written again (lkh2)", "a PR stuck in a GitHub stack is refused with the PRs below and the unstack step (8r3c)", "a merged story this checkout doesn't have yet is found on origin's main (j456)".
- Worker gate: `braid gate -- npm run verify -- -Tests <26 files>` (typecheck, build, tests): tests 337, pass 337, fail 0. The picker suggested every test ("several braid branches match braid/0190-*"), so the set was chosen by hand: accept-says, done, done-merge, done-record, done-accept-t3, coordinate, programme-autonomy, merge-gate, evidence, requests-awaited, holds, thread-check, accepted-prs, github-cache, head-branch-lookup, launch, start, start-clean, stale-gone, states, readiness, unreadable-other-items, process-budget, branch-only, trace-events, pm-requests.
- The stack behaviour (the asynchronous merge also merges the PRs below; the unstack endpoint): GitHub Docs, REST "stacked pull requests" and "Stacked pull requests APIs and webhooks", read 2026-12-23.
- Docs checked: docs/cli.md updated; README.md, docs/getting-started.md, docs/board.md, docs/autonomy.md, the CLI help text, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md unchanged.

## Assumed or not checked

- assumed: `gh pr merge` prints GitHub's "part of a stack" sentence on stderr, as the inbox entry quotes it; no real stacked PR was tried.
- assumed: the REST pull request resource gives `stack.number` as documented; without it the message says where to read it.
- inferred: the other callers of `read` behave as before for braids found locally, since the fallback runs only when none has the number.
