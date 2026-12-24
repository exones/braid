---
id: '0100'
title: "braid init and braid skills install"
status: Working
labels: ["kind:goal"]
dependencies: []
related: ['0101', '0102', '0088', '0093', '0188', '0190', '0191']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan rows P18 and P91; the first step of the public release. Someone who has never seen braid makes a repository a braid project with one command and installs braid's skills with another, without PowerShell, a clone of braid's repository or the setup of its author's computer. What is missing on their computer is named, with what to do, before it breaks something.

Sources: 0188/A's report (Release readiness, section "Ranked hiccups", 1 to 6, also 9 to 11, 13, 16 and 22), inbox 2026-11-23-ot5m and 2026-11-23-4p5c, leftovers 2026-12-23-f9vi and 2026-12-23-tmdm.

## Already decided

- The user, 2026-12-23: "priority is to start preparing to public release"; for the whole programme: "don't overblow skills"; test suites run in CI, not on this computer ("Ci rule yes").
- The user, 2026-12-23 (salty-island-4woy, A), put into this braid: `braid init` fills the models from T3's own providers; `braid doctor` checks the T3 version, the sign-in and each missing tool; a check before the start; `braid check` refuses placeholders; the skills install runs in Node.
- P91 (A Node version policy) is strand 0100/C: small, and it guards the same first minute.
- The user, 2026-12-24 (smooth-tiger-f3ac): the first public release supports Node 24 and 26, for the end user's convenience. Strand 0100/H; Windows with 24 is tested before a release, a step of 0102.
- Measured on 2026-12-23 with T3 0.1.17: the `t3` command line has no command that lists providers. T3's tool `orchestrator_capabilities` lists each provider with whether it can run, its models, their options and defaults. inferred: braid's own T3 sign-in may call it, from T3's source at v0.1.17 (`McpToolAccess.reads`, and `capabilities` handles a caller that is no thread); not run. 0100/B proves it first.
- One list of setup checks serves `braid init`, `braid doctor` and the checks before a start, so they never disagree. No new state file.
- The skills get shorter: what `braid init` does by code leaves the setup text.
- Publishing to npm is the user's act in 0102. Until then the package a stranger installs is the tarball CI already builds.
- Teams and external trackers are undecided by the user: nothing here assumes an answer, and init asks nothing about them.
- Related to 0101 (Versions and updates, Backlog on `main`): starts after this braid and builds `braid update` on the install made here. An install that survives running braid commands (idea 2026-12-23-oh1a) is 0101's.
- Related to 0102 (Release candidate, Backlog on `main`): needs this braid; owns publishing, the requirements page, the outsiders' README and a walk with a real provider account on clean machines.
- Related to 0088 (braid tidies up after itself in T3, on `braid/0088-braid-tidies-up-after-itself-in-t3`): its strand 0088/H already built `braid doctor` for leftover folders and disk space, not in `main` yet. 0100/D adds the setup checks to that command and starts once it is in `main`.
- Related to 0093 (Nothing personal in what agents publish, on `braid/0093-nothing-personal-in-what-agents-publish`): changes the skills and the record commands. `braid init` writes no record text and puts no path, user or host name into a file. 0100/E starts after 0093 is in `main`.
- Related to 0191 (Braid numbers never clash, on `braid/0191-braid-numbers-never-clash-and-the-record`): renames the record branch to `braid-records`. What init writes names no record branch, so neither waits for the other.
- Related to 0190 (Sweep #3, on `braid/0190-sweep-3-the-bugs-among-the-ideas-and-the`): 0190/F changed `src/braids/check.ts` too; 0100/B starts after it is in `main`, or merges it.
- Related to 0188 (Release readiness, Done): the source of the findings.

## Limits

- No test suite, build loop or package install in the real home folder on this computer: CI runs the tests. Agents stop only processes they started, by id.
- Tests and trials use a scratch home, a stand-in `t3`, `gh` and sign-in store; never the real T3, its sign-in, the real skills folders or the user's board.

## Out of scope

- Publishing, tags, releases, a changelog, `braid update` (0101, 0102).
- The board at login on macOS and Linux (plan row P92). GitLab and other hosts.

## Completion

- [ ] On clean Windows, macOS and Linux machines without PowerShell on PATH, the packed braid goes from an empty folder to a planned braid that `braid check` accepts, with only the documented commands
  Proof: the `first run` CI jobs on the final PR's head, all three green; each fails when a step is left out (0100/A's known bad case).
- [ ] `braid init` writes the models from the providers T3 lists, and `braid check` refuses a BRAID.md with a placeholder left
  Proof: 0100/B's boxes, and the PM's live check on a scratch repository with the real T3.
- [ ] A missing or too old tool is named with what to do, by `braid doctor` and before a start, never by a later error
  Proof: 0100/C's and 0100/D's tests in CI on the final PR's head, one per missing tool.
- [ ] braid installs and runs on Node 24 as on Node 26
  Proof: 0100/H's jobs on the final PR's head: the full suite and the first run on Ubuntu with 24; the Windows run with 24 linked in 0100/H's report.
- [x] One implementation installs the skills, and the skills' setup text is shorter than before
  Proof: 0100/E's report: the script calls the command; words before and after.
- [x] report.md written: what the braid delivered and what stays open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the final PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
