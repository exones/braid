# 0190/E: braid accept says what happened and what to do next

## What changed and why

- **2026-12-17-rkem.** Both refusals of an open PR without what accept needs (a story's `--head`, a strand's `--head ... --merge`) name the PR's short head and ask to check it is the reviewed one.
- **2026-12-22-lkh2(1).** A step that fails after a merge says the PR is merged, which step failed and the command that finishes it. A rerun with `--log` records Done first, then writes a missing log entry once, with the acceptance as recorded, and never a second one (the `Accepted: <id> at <head>;` line is the marker, written with the padded id). One committed by a run whose push failed is pushed; what landed on origin since is merged in with an ordinary merge, a conflicting merge is aborted with the steps named, and other unpushed commits are named instead of pushed. Two causes of a stuck rerun are fixed: a pull stopped by a ref lock had already written the merged files into the checkout, and a failed `git commit` left the log file behind; both are taken back.
- **2026-12-21-8r3c(2).** `gh pr merge` refusing a stacked PR is reported in braid's words: nothing merged, the open PRs below, the `unstack` call with the stack number when GitHub gives it, and a warning against the asynchronous merge. braid calls neither.
- **2026-12-20-j456.** `read` (accept, status, next, launch) looks a braid no source here has up on `origin/<main>`, fetching it only then, and uses it only when its PR is merged, none of its PRs is open and origin has no braid branch for it: main's copy can be an older planning copy without the strands, which would have let a final PR be accepted.

| Id | Commits |
| --- | --- |
| 2026-12-17-rkem | 6bd9e19d |
| 2026-12-22-lkh2(1) | 6bd9e19d, cfd3218e |
| 2026-12-21-8r3c(2) | 6bd9e19d |
| 2026-12-20-j456 | 2fa173a1, cfd3218e |

All changes are in `src/commands/done.ts` and `src/commands/coordinate.ts` (one small hunk). No refusal became a pass.

## Open

- The rerun that completes a log entry posts no PR comment: the first run may or may not have posted one, and the record and the log entry carry the same line.
- The stack refusal is not reproduced against a real stacked PR; its test fakes GitHub's message as the inbox entry quotes it.

For later items:
- 2026-12-20-j456 also asked that accept treat a PR someone else merged a moment before as done; `--head`/`--merge` on an already merged strand PR still refuses and names the command to run.
- 2026-12-21-8r3c(1) (workers open PRs outside a stack) is a skill line, with the user (triage.md).

Needs the user: none

## Impact

- components: the `braid` CLI: `braid accept`'s messages and rerun. `braid status`, `next`, `launch`, `start`, `drop`, `pr` and `clean` commands share `read`, and now find a merged braid that is only on `origin/<main>`, after one `git fetch` of main and one `git ls-remote` (`clean` asks only for braids it just loaded, so its behaviour can't change).
- docs: the `braid accept` row of docs/cli.md.

## Verified

Which tests ran where. Heavy testing on this machine was stopped during the review fix round (the user's word, passed on by the coordinator), so the local gate did not run on the final code (07e21fda). CI's full suite ran instead (request smooth-button-lyko, B).

- Locally, on the product code of the final head (cfd3218e, before the last test change): `braid gate -- node --test test/accept-says.test.ts`: tests 12, pass 12, fail 0. On the final code: `npm run typecheck`, exit 0.
- Locally, at 37c99411 only (before the review fixes): the worker gate, `braid gate -- npm run verify -- -Tests <26 files>`: tests 337, pass 337, fail 0. The picker suggested every test ("several braid branches match braid/0190-*"), so the set was chosen by hand: accept-says, done, done-merge, done-record, done-accept-t3, coordinate, programme-autonomy, merge-gate, evidence, requests-awaited, holds, thread-check, accepted-prs, github-cache, head-branch-lookup, launch, start, start-clean, stale-gone, states, readiness, unreadable-other-items, process-budget, branch-only, trace-events, pm-requests.
- CI's full suite on the final code (07e21fda): both checks green, https://github.com/exones/braid/actions/runs/51418725107. Ubuntu: tests 2081, pass 2077, fail 0; Pester 173 passed, 2 skipped. Windows: tests 2081, pass 2080, fail 0; Pester 175 passed.
- The six tests of the review fix round fail on the code before it (src/ at 37c99411), in CI on the closed draft PR #717, Ubuntu: https://github.com/exones/braid/actions/runs/51418816997/job/158881769417. All six fail there and the six first-round tests pass (whole run: tests 2099, pass 2084, fail 11; that run also holds 0190/F and G tests over their old code). The unpadded-id test passed in an earlier red run (https://github.com/exones/braid/actions/runs/51416746824/job/158874647237) because its helper counted only the padded id; it now counts both forms and fails with 2 entries instead of 1.
- Locally, the first six tests fail on the code before this strand (7fbd9bfd): tests 6, pass 0, fail 6 (j456 reproduced: `no braid 0003 (braid accept takes a braid number)`): "an open PR refused without --head names the PR's head (rkem)", "a failure after the merge names the step and the command; the rerun writes the log entry once (lkh2)", "a failed commit of the log entry leaves the checkout clean, so the rerun can write it (lkh2)", "a log entry committed but not pushed is pushed by the rerun, not written again (lkh2)", "a PR stuck in a GitHub stack is refused with the PRs below and the unstack step (8r3c)", "a merged story this checkout doesn't have yet is found on origin's main (j456)".
- The review fixes' tests: "a rerun after an id typed unpadded writes no second entry, also after a failed push", "an unpushed log entry is merged with what landed on origin meanwhile, and pushed", "a merge that conflicts is aborted and names the step to do by hand", "an unpushed log entry is not pushed together with other unpushed commits", "a rerun records Done before its log-entry checks, and its refusal doesn't call the item unaccepted", "main's copy never serves a braid whose PR is open or whose braid branch is still on origin".
- The stack behaviour (the asynchronous merge also merges the PRs below; the unstack endpoint): GitHub Docs, REST "stacked pull requests" and "Stacked pull requests APIs and webhooks", read 2026-12-23.
- Docs checked: docs/cli.md updated; README.md, docs/getting-started.md, docs/board.md, docs/autonomy.md, the CLI help text, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md unchanged.

## Assumed or not checked

- not run: the worker gate locally on the final code (CI's full suite ran instead).
- assumed: `gh pr merge` prints GitHub's "part of a stack" sentence on stderr, as the inbox entry quotes it; no real stacked PR was tried.
- assumed: the REST pull request resource gives `stack.number` as documented; without it the message says where to read it.
- inferred: the other callers of `read` behave as before for braids found locally, since the fallback runs only when none has the number.
