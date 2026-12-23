---
id: '0191/A'
title: "braid new reserves its number on origin"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: []
order: 10
---

## Goal

`braid new` reserves the number it hands out, on origin, before it creates the folder. Two coordinators or two people planning at the same moment then get two numbers, instead of finding the clash after both have merged.

Expected size: about 200 lines in 5 files, half of them tests.

## Start here

- `src/commands/edit.ts`: `newBraid` and `prepareCreate`, where the number is picked today.
- `src/braids/numbers.ts`: `takenIds` and `nextNumber`: folders in every worktree of the clone and the history of every fetched branch.
- `src/braids/gitbranch.ts`: `writeBranchG`: fetch, build the commit, push, redo on a moved tip. `change` runs again on each try with the branch as it is then, and `mustPush` keeps nothing local when the push can't go.
- `src/braids/lifecycle.ts`: the events of `lifecycle/<item>.json`; `eventOf` skips a kind it doesn't know.
- `braids/0188-release-readiness-what-users-will-hit/B-teams-on-one-project/run/two-clones.sh`: cases 1 and 5 reproduce both faults.

## Change

- `src/braids/lifecycle.ts`: a `reserved` event (`at`, `thread`, `folder`: the braid folder's name).
- `src/commands/edit.ts`, `src/braids/numbers.ts`: `braid new` writes that event with `mustPush`. The number is picked inside the write's `change`: one above the highest of the taken numbers and the braid numbers in `lifecycle/`, so each retry picks again. All other checks of the command come first, so a usage error reserves nothing. The folder is created after the push went through.
- `src/commands/edit.ts`: before anything is reserved or created, the title and a given `--slug` go through the check `braid hold` uses (`privateIn` in `src/braids/holds.ts`: local paths, this machine's user and host names, Tailscale names, IP addresses). A hit is refused, naming the words found and saying to reword the title. It applies offline and with `--no-fetch` too.
  Two things to know: `privateIn` returns only the kind it found, not the words, and 0093/B plans to change exactly that, so whichever merges second takes the other's version. And it doesn't match a name next to a hyphen, so a slug is checked with its hyphens read as spaces.
- Shared: `privateIn`, used by every hold path.
- When the number can't be reserved (offline, no remote, `--no-fetch`, a declined or five times refused push): the braid is created as today, exit 0, and one line on stderr says that the number isn't reserved, why, and that someone planning elsewhere could get the same one. Picking and creating run under the record's lock in the main checkout, so two runs in one clone never clash, with or without a remote.
- `src/braids/check.ts`: a warning when a braid folder's number is reserved for another folder, naming both. This is how a number taken offline shows its clash before the merge.
- `src/braids/gitbranch.ts`: a push refused because someone else has just created the branch (`[remote rejected] (reference already exists)`) is fetched and redone like any moved tip.
- `docs/cli.md`, `docs/braids-format.md` and the help text: the reservation, and what offline use can't promise.
- Shared: `writeBranchG`, used by every write to `braid-requests` and `braid-inbox`; the lifecycle events, read by the board, `braid status`, `times`, `clean` and `accept`.

## Already decided

- A plan that is dropped before its branch is pushed leaves a gap in the numbers. Gaps are fine and are not filled today either.
- An unreserved number is not reserved later by another command: `braid check` and the warning are the net.
- Numbers used before this change have no event; folders and branch history still count as they do today.
- `reserved` is not a move: it changes no status, and an item with only this event reads as if it had no lifecycle.
- The event is public, like everything on the record branch: it holds the folder's name and no path. That is why the title is checked here (silly-potato-m3j4, A, by the PM in the user's free mode, 2026-12-23) and not left to 0093/B (Public record text is refused when it names private details), which later moves the shared check and finds this caller.

## Plan

1. `gitbranch.ts`: `NotPushedError` (a `GitError` with its reason) for a write that must reach origin and can't; `reference already exists` counts as a moved tip.
2. `lifecycle.ts`: the `reserved` event and `reserveNumber`: pick inside the write's `change`, write with `mustPush`; when it can't be pushed, the same pick without the event, and why. The write goes on the remote tip when a worktree has the record checked out.
3. `edit.ts`: `braid new` checks the title and slug, then the options, then takes the record's lock, reads the taken numbers, reserves, and creates the folder. A failed fetch no longer stops `braid new` (it still stops `braid strand new`).
4. `holds.ts`: `privateIn` returns every hit with its kind and words; the hold's message stays word for word.
5. `check.ts`: the warning. `stale.ts` and `holds.ts` skip `reserved` where any event counts as activity.
6. Tests in `test/reserve.test.ts`, each run against the build from before the change too; the race forced by a `pre-push` hook. Docs and help text.

## Out of scope

- Strand letters; owners or people on records; renaming the branch (0191/B).

## Failure modes

- The board, `status`, `times` or `clean` treats a number that is only reserved (its folder is on a plan branch nobody pushed) as a started or broken item: it must show nothing for it.
- The push succeeds but the answer is lost, or creating the folder fails: the number is a gap, never handed out twice.
- A clone holds record commits it couldn't push earlier: `mustPush` must neither drop nor strand them.

## Completion

- [x] Two `braid new` runs at the same moment on two clones get two numbers, also when the record branch doesn't exist yet
  Proof: a test with two clones of one bare origin where the other clone reserves between this one's fetch and push (forced, not left to chance), with and without an existing record branch; plus two real processes started together. All fail on `main` (same number, or the second push not redone).
- [x] Offline, without a remote and with `--no-fetch`, `braid new` creates the braid, exits 0 and says the number isn't reserved and why; two runs at once in two worktrees of a clone without a remote get two numbers
  Proof: one test per case, checking stderr and the created folders.
- [x] A title or `--slug` that names a local path, this machine's user or host name, a Tailscale name or an IP address is refused, with the words found and the advice to reword; nothing is reserved or created
  Proof: a test with made-up names for each kind, which fails on `main`, and checks that the record branch's tip didn't move and no folder exists; the titles of all braids in `braids/` pass the check, or each hit is judged in report.md by kind and count only.
- [x] `braid check` warns when a folder's number is reserved for another folder, and is silent for a number with no reservation
  Proof: a test with both cases.
- [x] A number that is only reserved shows nowhere as an item, and existing lifecycle files read as before
  Proof: tests of `status`, `times`, `clean` and the board's model on a record with one `reserved` event; the existing lifecycle tests pass unchanged.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
  Not ticked: the gate passed on 9df3e948, but not on the last fix. The user stopped heavy tests on this PC on 2026-12-23 while it waited for a slot; CI's full suite on the PR stands in for it.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
