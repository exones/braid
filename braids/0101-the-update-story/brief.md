---
id: '0101'
title: "Versions and updates"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P19. The user: "bigger than just usability" (inbox 2026-11-23-lakj), and on 2026-12-22: "as we will be moving closer to release candidate, there should be versioning and some update logic, which is not there yet". Until this lands, braid assumes no older version runs anywhere (AGENTS.md, upgrade); after it, braid knows which version wrote what and how to bring everything up to date.

- **Versioning.** One braid version that means something: the CLI, the skills and the board service carry it, and a release bumps it by a stated rule (semver: what counts as breaking for braid — a CLI option, a file format, a record branch, a skill's contract). The data formats (briefs, `.braid/` state files, `braid-requests` records, programme plans, `pm.json`, snoozes) each carry a format version; a list of them in one place.
- **Reading other versions' data.** A braid reading data written by an older version reads it or upgrades it on write; data from a newer version is refused or read safely with a clear message ("written by braid X.Y, update braid"), never silently dropped or overwritten. Checked by fixtures of each format's past versions.
- **Mixed versions.** Several machines and projects share the record branches (two PCs on one GitHub repo, several boards). What happens when one machine is older: it says so (the board and `braid doctor` show the version mismatch), and it doesn't damage what a newer one wrote.
- **`braid update`: one update path for everything.** The CLI, the skills per provider (`braid skills update`), and the running board service, from npm or a git ref; checked afterwards (versions match, the board restarted on it); replaces running `scripts/Install-Skills.ps1` from a possibly stale checkout. Today the PM installs with `git pull --ff-only` and that script, which also restarts the board, on each machine by hand.
- **Telling the agents.** After an update that changed skills, running coordinators and PMs get the "reread the skills" message (0094) by code, not by the PM by hand.
- **A changelog** per release, from the merged braids, so the user and the agents see what changed.

Related: after 0100 (braid init and braid skills install); needed by 0102 (Release candidate), which owns publishing, tags and the release workflow (the user's acts). This is an outline; its coordinator plans it with the user (versioning rules and what counts as breaking are product decisions).

## Working at the end

`braid --version`, the board and the skills show one version. `braid update` (from npm or a ref) updates the CLI, the skills and the board on this machine, and reports they match. Data written by an older braid still loads, data from a newer one is refused with a message naming the version, and a machine left behind shows that it is behind.
