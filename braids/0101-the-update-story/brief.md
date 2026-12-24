---
id: '0101'
title: "Versions and updates"
status: Planned
labels: ["kind:goal"]
dependencies: ['0100']
related: ['0100', '0102', '0191', '0189', '0094', '0193', '0097', '0088']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P19; a step of the public release. braid's version means something, one command brings the CLI, the skills and the board to the newest one, and a machine that was not updated says so and never damages what a newer braid wrote.

Source: inbox 2026-11-23-lakj; rows 7, 21 and 22 of 0188/A's report, row 16 of 0188/B's.

## Already decided

- The user: "bigger than just usability" (2026-11-23); "as we will be moving closer to release candidate, there should be versioning and some update logic, which is not there yet" (2026-12-22); "priority is to start preparing to public release" (2026-12-23); for the whole programme "don't overblow skills".
- Publishing, tags, releases and repository settings are the user's acts. The release workflow, and the changelog entry each release needs, are 0102's; this braid gives it the version rule and an empty CHANGELOG.md with its form.
- The user's choices, 2026-12-24 (warm-cactus-xvni, "Approve, with 1A 2A 3A 4A"):
  - **Version rule (1A):** the first public version is 0.3.0. The middle number goes up when something a user relies on breaks: a command, option, BRAID.md key, exit code or `--json` field is removed or changed, or the format number is raised. Skill wording never counts. 1.0 is the user's call later.
  - **Newer data (2A):** a braid that can't handle the data's format reads what it knows, writes nothing, and names the version to install.
  - **Updates (3A):** `braid update` takes the npm release and `--from <ref>` a Git version. The board asks npm once a day for the newest version, sends nothing about the user or the project, and can be told not to.
  - **A machine that is behind (4A)**, while it can handle the data: does everything and shows one line.
- Measured on 2026-12-24 with the installed braid's own functions, in memory: today an older braid **loses** a newer one's data. It rewrites a lifecycle file without the event it doesn't know, merges a request without the field it doesn't know, and, merging a request that has an unknown event, keeps its own copy and throws the newer one away. That is why 0101/A comes first: the first public version must already have the protection, since it can't be added to copies people have installed.
- One format number for all shared data of a project, not one per file kind. New optional fields and events don't raise it, because every writer keeps what it doesn't know. No migration framework: 0191's move of the record branch shows that one upgrade can carry its own code.
- The rule "no older braid version needs support" (AGENTS.md, "upgrade") changes with 0101/E, in this braid's final PR. The new rule: data already written still loads, from before this braid too (format 1 is today's data), here and in other projects; a change older versions can't handle raises the format number, and they then stop writing and say so; nothing else is owed to older code.
- Starts once 0100 (braid init and braid skills install) and #785 (0191, the record branch is braid-records) are in `main`.
- Related to 0100 (on `braid/0100-braid-init-and-braid-skills-install`): `braid skills install`, the Node check and `braid doctor`'s setup checks are its; this braid calls and extends them. The setup check "the skills match this braid" is 0100/D's.
- Related to 0191 (Braid numbers never clash, on `braid/0191-braid-numbers-never-clash-and-the-record`): the record branch and its writer as 0191 leaves them.
- Related to 0097 (The board never waits on git or t3, on `braid/0097-the-board-never-waits-on-git-or-t3`) and 0193 (An accepted change stays accepted, on `braid/0193-an-accepted-change-stays-accepted-and`): both change the record's writer now. 0101/A starts from the writer as 0097/R (the faster commands) and 0193 leave it in `main`, and keeps 0097's git process counts.
- Related to 0189 (Safer state files, Backlog, on `braid/0189-safer-state-files-and-a-local-index`): it owns how local files are written (locks, renames); 0101/A owns only what a reader does with contents it doesn't know. Neither waits.
- Related to 0088 (braid tidies up after itself in T3, on `braid/0088-braid-tidies-up-after-itself-in-t3`): built `braid doctor`; 0101/D adds lines to it.
- Related to 0094 (Repeated agent steps done by code, Backlog on `main`): its item 3, telling agents to reread the skills after an install, is done here in 0101/D. 0094's planner drops it.
- Related to 0102 (Release candidate, Backlog on `main`): needs this braid.

## Limits

- No test suite, build loop or package install in the real home folder on this computer: CI runs the tests. Agents stop only processes they started, by id, and never the real board or its task.
- Tests use a scratch home, a scratch npm prefix, a local package file, and stand-ins for `npm`'s registry, `schtasks` and T3. Nothing is published, tagged or released.
- No new worktree with less than 30 GB free on C:.

## Later, not in this braid

- The board updating braid by itself; updating several machines from one.
- A lowest braid version a project can demand, beyond the format number; one version per project on the same machine.
- Going back to an older version with newer data; a framework for upgrades.
- Format numbers for the local caches in `.braid/`, which braid rebuilds.

## Completion

- [ ] A braid that finds data of a newer format reads what it knows, writes nothing, and names the version to update to; new optional fields and events survive an older braid's write
  Proof: 0101/A's tests in CI on the final PR's head, one per kind of shared file; each fails on `main` before this braid.
- [ ] `braid update` brings the CLI, the skills and the board service to one version, from npm or a Git ref, and a failed update leaves the old braid working
  Proof: 0101/B's and 0101/C's CI runs on Windows and Ubuntu, with a failure forced at each step; the PM's live check: one real update on a machine with other braid commands running.
- [ ] A machine that is behind shows it on the board, in `braid doctor` and in `braid update --check`, and running agents are told to reread changed skills without a person doing it
  Proof: 0101/D's tests in CI; the PM's live check after the next install.
- [ ] The version rule, what counts as breaking, and the list of data formats are each written down in one place, and AGENTS.md's upgrade rule agrees
  Proof: 0101/E's report lists each doc checked as updated or unchanged.
- [ ] report.md written: what the braid delivered and what stays open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the final PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
