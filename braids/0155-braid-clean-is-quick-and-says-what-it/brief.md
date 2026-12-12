---
id: '0155'
title: "braid clean is quick and says what it does in a big project"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0154', '0152', '0085']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. The user, 2026-12-12: "fast lane it", with leftovers 2026-12-12-ehbk and 2026-12-12-y65t folded in ("they seem to be small and can be quickly closed").

In a large project (about 90 worktrees, several holding a large `data` submodule), `braid clean` printed nothing for 10 minutes or more; an agent took it for a hang and killed `clean --yes` after 30 minutes. The PM measured a dry run there: 597 s on 0.2.0, 260 s with braid 0152's branch build (which already batches clean's git reads). A CPU profile of the 260 s:
- about 150 s in `folderSize` (src/braids/cleanup-request.ts): it walks every kept folder file by file (lstat/readdir) to print sizes in the cleanup request ("19 folders, 36.6 GB"), and runs twice per run (in clean's ask step and in `syncCleanupRequest`);
- about 60 s of per-worktree git checks, mostly `submoduleUnsafe`/`worktreeUnsafe` in src/braids/remove-worktree.ts.
Many of those folders were kept only because a submodule pointer moved (the `data` submodule checked out at another commit, no changes inside it); coordinators reset 12 such by hand.

After this story:
1. `braid clean` (dry run or `--yes`) in such a project ends in about a minute or less and prints a line per worktree as it decides (or a progress line at least every few seconds), so it never looks hung.
2. Folder sizes are measured at most once per run, within a small time budget (a few seconds in all); a folder not measured in time shows its size as unknown ("size not measured") rather than delaying the run. The size stays in the request where it was measured: it helps the user see what is worth deleting.
3. A worktree whose only change is a submodule pointer, where the submodule itself has no changed or untracked files and the commit it points to is on a remote, counts as clean for removal (as 0154 did for temp/ and empty files). Anything else in the submodule still keeps the folder.
4. Leftover ehbk: `braid accept --merge` no longer refuses at once when GitHub reports `mergeable: UNKNOWN` (GitHub computes it lazily right after a push): it reads again a few times over about 15-30 s, then, if still unknown, refuses with "GitHub hasn't computed mergeability yet; try again in a minute".
5. Leftover y65t: no braid command prints Node's "ExperimentalWarning: SQLite is an experimental feature" (load node:sqlite only when tracing needs it, or silence that one warning only).

## Already decided

- Never lose work: the 0154 rules stand; the submodule rule adds only the pointer-only case.
- Dry run writes nothing, `--yes` as today, remote branches stay.
- Keep the change inside clean, the cleanup request, accept's mergeability read and startup; braid 0152 is changing clean's read part on its own branch (merging into main soon): base on main, and expect to merge main again once 0152 lands.
- Docs: `docs/cli.md` (clean, accept), decision row(s) in `docs/decisions.md`.

## Completion

- [ ] clean prints progress and measures sizes once within a budget; a fixture with many large folders shows it
  Proof: tests (a fake slow size walk is cut off; the size line says "not measured"), and a timing on a large fixture in the report.
- [ ] A worktree with only a moved submodule pointer (clean submodule, commit on a remote) is removed; one with a change inside the submodule is kept
  Proof: CLI tests on fixtures with a submodule, failing on the old code.
- [ ] accept --merge retries on UNKNOWN mergeability, then refuses with the message
  Proof: tests with a fake gh.
- [ ] No ExperimentalWarning on stderr from braid commands
  Proof: a test running a command and checking stderr.
- [ ] Docs and decisions say so
  Proof: the diff in the PR.
- [ ] report.md written: what changed, Verified, Assumed or not checked
  Proof: report.md in the PR, with ## Verified and ## Assumed or not checked.
