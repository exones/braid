---
id: '0097/B'
title: "braid clean ends in seconds"
status: Planned
labels: ["kind:story", "tier:S", "ask:quality"]
dependencies: ['0097/A']
order: 20
---

## Goal

`braid clean <n> --yes` in a big project ends in seconds: it touches only the named item, a T3 read that timed out makes no further call, and when signed in it reads T3 over the sign-in. Idea sbie: in another project it ran about 16 minutes; its 60 s T3 timeout fired (keeping the worker and reviewer checkouts) but T3 reads went on to 993 s, then it checked 148 old records of other braids one by one.

Expected size: about 150 lines in 3 files.

## Start here

- The braid's [background.md](../background.md), "Reported elsewhere": idea sbie.
- `src/commands/clean.ts`: `cleanCommand`, `cleanRun`, `askAboutRecords`, `reviewThreads`, `rest`, the `memoT3` / `noting` runners, and where `signedInLive` and `signedInThreads` are used; find what walks other braids' records for a named item.
- 0097/A's report: the cancellable, signed-in read it added.

## Change

- `braid clean <n>` asks T3 only about the named item's records and their parents; the project-wide pass stays only for `braid clean` without an item, if it has one.
- The T3 limit cancels the read (0097/A's signal): no `t3` process or MCP call starts after it, and the run goes on with what it has, keeping checkouts it can't rule on, as today.
- Signed in, the records' threads are read over the sign-in; the CLI stays the fallback.
- Tests that count T3 calls for a named item in a project with other braids' records, and after the limit.

## Already decided

- Starts after 0097/A merges into the braid branch.
- Related to 0088 (braid tidies up after itself in T3): 0088/D later adds a prune step to `braid clean`; its coordinator merges `main` in first and keeps the step inside this strand's scope and timeout rules.
- What clean removes or keeps doesn't change; only what it asks and how long it waits.

## Out of scope

- The board's tidy step (0088/E) and checkpoint refs (0088/D).

## Plan

- `readItem` reads through `readSnapshot` (the sign-in first) and takes every record along when signed in; the thread-list filter is for the command-line fallback only.
- `signedShowRunner`: `thread show <id>` over `t3_thread_read` for the records and their parents.
- Tests (clean-item): reads counted for an item among other braids' records; no call after the limit. Dry run timing before and after in the big project; docs/cli.md.

## Completion

- [x] Over the sign-in's thread list, `braid clean <n>` asks T3 about item `<n>`'s records and their parents, and about another braid's record only when the list says it works, doesn't list it, or doesn't say which tasks are pending (without a list: 0097/K)
  Proof: `test/clean-item.test.ts`, "asks T3 about another braid's old record only when the thread list says it works or doesn't list it" (idle, running, pending task, not listed, no pending-tasks field, and no list) and "signed in reads only the item's records and their parents" (the signed read with six idle listed records of another braid).
- [x] After the T3 limit clean starts no T3 call and ends
  Proof: a test with a runner that never answers counts calls started after the limit (0) and checks the run ends with the checkouts kept; for the thread list over the sign-in, `test/clean-item.test.ts`, "after the T3 limit the thread list over the sign-in asks for no further page".
- [x] `braid clean <n>` (dry run, no `--yes`) of a finished item in the big other project ends in under 30 s on the busy machine
  Proof: a readiness table (signed in, CPU load, the number of records in `.braid/reviews.json`) and the wall time, before (main) and after (this branch), each run once; dry runs only, nothing removed in that project.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the PR's checks at its head; report.md says that the local gate didn't run on it.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
