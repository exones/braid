---
id: '0101/C'
title: "braid update from a Git ref, and the install script uses it"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0101/B']
order: 30
---

## Goal

A machine that runs braid from `main`, as the maintainer's do, updates with the same command: `braid update --from main`. The install script no longer has an install of its own, so a stale checkout can't break one.

Expected size: about 300 lines changed in 6 files, with more removed than added in `scripts/Install-Skills.ps1`.

## Start here

- 0101/B's report and code: the steps and the swap.
- `scripts/Install-Skills.ps1` and its Pester tests: the export of a ref, the build, `-ListTargets`, `-SkipCli`.
- `docs/development.md` and `docs/getting-started.md`: how the script is used.

## Change

- `braid update --from <ref>`: gets that ref of braid's own repository into a temporary folder, builds and packs it there, then goes on as with any package. The temporary folder goes at the end, also after a failure.
- **A build that isn't a release says so**: its version is the next one with `-dev.<number of commits>` and the commit, so `braid --version` tells two builds apart and the later one counts as newer. Without the history to count, it names only the commit.
- `scripts/Install-Skills.ps1` is only for the first install from a checkout, or when no braid works: build, pack, `npm install -g`, then the new braid's own steps. When a braid with `update` is installed, it calls that.
- Look at leftovers 2026-12-24-d6ea, 2026-12-23-23nh and 2026-12-23-zm61: each is gone with the replaced code, or fixed; report.md says which.
- Shared: the script, used by the PM and by other projects' setup text.

## Already decided

- The repository is fixed (the one in `package.json`); `--from` takes a branch, tag or commit, never an address. A ref is code that will run: the person who types it chose it.
- The command fetches; it reads nothing from the folder it runs in.

## Out of scope

- Setting the version for a release (0102); installing from a fork.

## Completion

- [ ] `braid update --from <ref>` ends as 0101/B's update does, on Windows and Ubuntu, from any folder
  Proof: a CI job with a local repository as the source and a stand-in for its address; run once from a checkout that is behind.
- [ ] Two builds of different commits have different versions, the later one is newer, and a release is newer than the builds before it
  Proof: a test on a small repository, one without history included.
- [ ] A build that fails changes nothing on the machine
  Proof: a test with a ref that doesn't compile: same files, the board not stopped, no temporary folder left.
- [ ] The script works on a machine with no braid and on one with a broken braid
  Proof: its Pester tests, with fewer lines in the script than before (both counts in report.md).
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
