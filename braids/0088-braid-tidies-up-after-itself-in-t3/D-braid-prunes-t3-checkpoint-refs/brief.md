---
id: '0088/D'
title: "braid prunes T3 checkpoint refs"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0088/X']
order: 40
---

## Goal

`braid t3 prune-refs` removes the T3 checkpoint refs T3 never prunes, by 0083's rule, so `git for-each-ref` and T3's own `vcs.listRefs` stay fast (0083 part 5: 5,643 refs in agento, 11,407 on 2026-12-29; listings from up to 1.1 s to under 0.1 s after the PM's prune). Dry run by default; also a `braid clean` step.

Expected size: about 400 lines in 6 files.

## Start here

- `braids/0083-how-braid-can-read-t3-lightly/report.md`, part 5: what reads the refs and what a missing ref costs, how a ref name is made, the rule, the recipe and the groups it found.
- `~/.braid/artifacts/agento/0083/seg.mjs` (the segment, and `--verify` against every scope), `unmatched.mjs` (the read-only store select and the rule), `prune-refs.ps1` (the one `git update-ref --no-deref -z --stdin` transaction).
- `src/commands/clean.ts` and `src/braids/gitio.ts`.
- `src/t3mcp/client.ts` (`mcpClient`) and `src/board/t3-mcp.ts`: braid's signed-in T3 client (0080), for the live thread list.
- `src/cli.ts` and `docs/cli.md`: how commands and their help are laid out.

## Change

- A command (name `braid t3 prune-refs` unless the CLI's layout suggests better; record the choice): lists the segments under `refs/t3/orchestration-v2/checkpoints/` of the repository's common dir, maps each to its thread through T3's scope table, and applies the rule. Dry run prints per group (archived, deleted, not live with parent not live; kept: live, parent live, unknown) segments and refs, and the segments to prune; `--apply` deletes their refs in one `update-ref --stdin` transaction; `--gc` (opt-in) runs `git gc` after.
- Liveness from T3's interface, never guessed: the command reads the live thread ids itself over braid's signed-in T3 client (`t3_thread_list {projectId, includeSubagents: true, statuses: [the 5 live]}`), read at the moment of `--apply`. Signed out, or when the list can't be read, the command still lists, but `--apply` refuses and says why. A segment whose scope isn't in the store, or whose thread can't be read, is kept.
- Shared: `src/commands/clean.ts` (every `braid clean`) and `src/braids/gitio.ts`'s git runners.
- A `braid clean` step: signed in, it runs the prune as part of the clean (dry run unless `clean --yes`); signed out, it prints one line that refs can be pruned and that it needs the T3 sign-in.
- Tests on a synthetic store (a SQLite file with the scope and thread tables' columns the select uses) and a scratch repository with refs made by the segment recipe.

## Already decided

- The rule, the segment and the read-only store access are in the goal's "Already decided"; the store path is T3's user data folder (`~/.t3/userdata/statev2.sqlite`; find how T3 locates it rather than hard-coding the user's).
- Never: live threads, children of live parents, `pre-rewind` refs (anything not under `…/<segment>/ordinal/`), refs outside `refs/t3/orchestration-v2/checkpoints/`. Multi-repo scopes (`repository:<path>`) are pruned in the repository they belong to only.
- 0085 is in `main` and merged into this braid branch (2026-12-22).
- 0088's PM, 2026-12-22: no older braid versions run anywhere, so no compatibility with older braid code; existing data still loads.
- A data case: refs removed cost those threads' turn diffs and rewinds (0083 part 5). Dry run by default and the rule are the user's agreement; nothing else is removed.
- 0088/E merged (2026-12-23): reuse its read-only reader, `src/t3/store.ts` (`readT3Store`, `t3StorePath`).
- 0097's coordinator, 2026-12-22: the prune lives in its own module with only the call in `src/commands/clean.ts`; the step prints its name before it starts, and each git call has a time limit.
- The PM, 2026-12-23: a data case again. Its request says what is deleted, the way back and that the list comes first. So the report shows a real way back (for example a local record of each deleted ref and its commit, and how long git keeps the commits), and the design says whether the board's sweep prunes refs before the user has turned it on.

## Out of scope

- T3 writes (archive, settle) and the store itself: read-only.
- Pruning in `C:\code\everix4` or the real agento repository during this strand: a user runs it.

## Failure modes and required tests

- A live thread or a child of a live parent pruned: tests for both, and for a waiting thread (live but with no live run, the gap 0083 found in the run index).
- A `pre-rewind` ref pruned: a test.
- A live list read too early: the list is read right before the transaction, and `--apply` refuses when it can't be read; a test with the client failing.
- A half-applied transaction: `update-ref --stdin` is atomic; a test that a failed transaction leaves every ref.
- The store locked or missing, or its schema changed (a column renamed, as `compacted-at` was): the command lists nothing to prune and says why; a test.

## Completion

- [ ] Dry run on a scratch repository and a synthetic store lists, per group, exactly the segments 0083's rule marks safe; `--apply` removes their refs and only theirs; tests cover live, child of live parent, waiting, archived, deleted, `pre-rewind`, unknown scope and missing store
  Proof: the new tests pass on the synthetic store and scratch refs made by the segment recipe; each kept group's test fails when the rule is loosened for it.
- [ ] `--apply` reads the live list over the signed-in client and refuses when it can't (signed out, the client failing)
  Proof: tests with a fake client: a list read just before the transaction; signed out and a failing client both refuse with the reason and leave every ref.
- [ ] The store is opened read-only only, and only `SELECT`s run
  Proof: a test, or the open call quoted in report.md (`?mode=ro`, `readOnly: true`), and `rg` showing no other statement.
- [ ] `braid clean` offers the prune as a step, dry run unless `--yes`
  Proof: a clean test on a scratch repository: the dry run lists the segments and removes nothing; `--yes` removes them.
- [ ] Read-only check on the real agento repository: the dry run's counts, compared with a fresh run of `unmatched.mjs --safe`, in report.md (no `--apply`)
  Proof: both outputs under report.md's Verified, with the counts side by side and any difference explained.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/cli.md`, the help text), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
