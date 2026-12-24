---
id: '0088/T'
title: "the artifact prune reads hand-offs too"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0088/S']
order: 38
---

## Goal

The prune of old run artifacts keeps a file that only a hand-off or a checkpoint cites. It holds the early PR #706 back: the review at 925866a0 found it blocking (https://github.com/exones/braid/pull/706#issuecomment-8019764247).

Expected size: about 80 lines in 5 files.

## Start here

- `src/braids/citations.ts`: `FOLDERS`, and the `braids/<number>` match in `take`.
- `src/braids/requests.ts`: `REQUESTS.folders`; `src/braids/handoffs.ts`: where hand-offs and checkpoints are kept.
- `test/artifacts-prune.test.ts`; `docs/cli.md`, "Run artifacts", "Cited files stay".

## Cause

#773 (0193/A) moved hand-offs, and the checkpoints of items waiting for a merge, from the braid's folder to `handoffs/<number>/` on `braid-requests`. `FOLDERS` is a hand-written list without it, so the prune never reads them. In a project that ran `braid clean --own-artifacts`, a finished braid's file named only there goes after 14 days and can't be got back.

## Change

1. The reader takes the record branch's folders from `REQUESTS.folders`, and those of `braid-inbox` from their own definition if there is one, so a new record folder is read without anyone remembering this list. No import cycle.
2. A text under `handoffs/<number>/` counts as that braid's own: a file it names without a path is cited too, as it was while hand-offs lay in the braid's folder.
3. `docs/cli.md` says so, and any other doc that lists what the prune reads.
4. `README.md`: its line on cleaning up also says that the board can run the clean every hour where a project turns it on (`clean-sweep: on`), off by default.

## Failure modes

- A text that can't be read must still stop the whole prune (`why`), never give a shorter list.
- Another braid's hand-off that names `gate.log` must not keep this braid's `gate.log`: words count for the braid in the path only.

Regression tests, in `test/artifacts-prune.test.ts`: a finished braid's old file stays when only a hand-off on `braid-requests` cites it, once by path and once by name alone; one that nothing cites, or only another braid's hand-off names without a path, goes. The first two are red on the code before, shown by a draft PR with only the test file, closed afterwards.

## Already decided

- The coordinator, 2026-12-24: a strand of its own, because the finding comes from `main`'s #773 meeting 0088/H and belongs to no open item.
- The text of #706 is the coordinator's.
- The limits on this PC until the PM says otherwise: no local test run, gate or build beyond `npm run typecheck`, not one test file; CI runs the tests; stop no process, list or watch no processes, no command loops or bursts, no clean over a real project, dry run included, never `--own-artifacts`. The real T3 database is read-only. Never touch drive F:.

## Out of scope

- What else the prune keeps or removes, and hand-offs still only in another worktree.

## Plan

1. `test/artifacts-prune.test.ts`: cited by a hand-off's path; named alone by a hand-off and a checkpoint; not cited, or named only by another braid's hand-off. Draft PR with this file only, on the base branch's code.
2. `src/braids/citations.ts`: `FOLDERS` is `braids`, `pm`, `REQUESTS.folders`, `INBOX_SPEC.folders` (no cycle: neither imports citations or artifacts, followed with a script over the value imports); own words for `braids/<number>...` and `handoffs/<number>/`.
3. `docs/cli.md` "Cited files stay"; `README.md` cleaning-up line.

Proof: `npm run typecheck` here; CI for the tests (no local test run).

## Completion

- [ ] A finished braid's old artifact that only a hand-off or checkpoint on `braid-requests` cites, by path or by name, stays
  Proof: tests that CI ran, named in report.md, red on the code before.
- [x] The reader's list of record folders comes from the record's own definition
  Proof: the diff.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the link to that run in report.md, which also says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
