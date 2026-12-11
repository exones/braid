---
id: '0154'
title: "braid clean settles the usual leftover folders itself"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0085', '0153']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. The user, 2026-12-11, about the recurring cleanup request: "I'm getting those regularly. What am I supposed to answer … it's annoying, let's fast lane it."

On 2026-12-11 `braid clean --yes` asked the user, again and again, to settle about 5 folders (592 MB). The PM checked each by hand: none held work worth keeping. The causes, all seen that day (ideas 2026-12-11-ycay and 2026-12-11-ums3):

1. **A T3 creation lock left on a worktree.** `git worktree remove` fails with "cannot remove a locked working tree, lock reason: t3-create-<id>". The checkout was clean, detached, and its commit was already in `origin/main`.
2. **Gate scratch counted as work.** Worker checkouts whose branch was merged and deleted on GitHub (`[gone]`) held only an untracked root `temp/` folder (gate.txt, pr.md, build.log, ci.log, small scripts). Clean kept them for "uncommitted changes or untracked files".
3. **A stray empty file.** A checker's checkout at a merged head held only an empty untracked file named `{}`.
4. **A folder Windows still held.** A strand that had just merged failed with "Directory not empty"; the folder was gone minutes later.
5. **A new request per run.** Each clean run that day opened a new cleanup request for the same folders (five on the board at once: happy-dolphin-yiln, clever-panda-38m8, rainy-garden-1uga, early-cloud-5vsc, tiny-panda-6mot), and the request showed as "blocks 0152/C, …, 0152/H" on a coordinator's card, though it blocks no work.

After this story, clean removes such folders itself, and the user sees a cleanup request only for folders that really hold unsaved work: one request per project, updated in place, that blocks nothing.

## Already decided

- Never lose work. A folder goes only when nothing in it is lost: its HEAD is on a remote branch or in `origin/<main>` (or at or behind a merged PR's head, as today), and its only untracked or changed files are disposable.
- Disposable: a root `temp/` folder (the gate's scratch), and empty files. Anything else (a real changed or untracked file) still keeps the folder and goes to the request, as today. Add `temp/` at the root to `.gitignore` too if that's the cleaner fix; braid's own scratch rules (BRAID.md) stay untouched.
- A T3 creation lock (`t3-create-…` lock reason) is removed by clean when the folder would otherwise go and no live T3 thread owns it (or T3 can't say: then keep, as today). Other lock reasons stay respected.
- A "Directory not empty" or busy-folder failure on Windows: retry once after a short pause; if it still fails, list it as "busy, retry later" in the run output, not in the user's request.
- One cleanup request per project: a run updates the open one (wherever it lives) instead of opening another, and closes it when nothing is left. It's an action for the user that blocks no strand: it must not show "blocks <strands>" on a braid's card. Find why several opened on 2026-12-11 (different checkouts? the request moving to the newest braid?) and fix that cause.
- `braid clean` without `--yes` stays a dry run that writes nothing. Remote branches stay, as today.
- Docs: where clean is described (`docs/cli.md`, the clean comment), plus a decision row in `docs/decisions.md`.

## Completion

- [ ] A merged worker checkout with only `temp/`, one with only an empty file, and a clean one with a `t3-create-` lock are removed by `braid clean --yes`; one with a real untracked file is still kept and asked about
  Proof: CLI tests on fixtures, failing on the old code.
- [ ] A busy folder is retried, then reported as busy without going to the request
  Proof: a test with a simulated failure.
- [ ] Repeated clean runs keep one open cleanup request, updated, and close it when empty; it shows no "blocks" on any card
  Proof: tests, and the reason several opened, in the report.
- [ ] Docs and decisions say so
  Proof: the diff in the PR.
- [ ] report.md written: what changed, Verified, Assumed or not checked
  Proof: report.md in the PR, with ## Verified and ## Assumed or not checked.
