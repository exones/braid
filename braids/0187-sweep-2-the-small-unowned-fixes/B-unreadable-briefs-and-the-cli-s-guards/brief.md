---
id: '0187/B'
title: "Unreadable briefs and the CLI's guards"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 20
---

## Goal

Fix the leftovers triage.md assigns to 0187/B: unreadable briefs and the CLI's input guards. An unreadable item shown as Planned in `braid list --open` (im93) and offered by `braid next` (pvku), the unreadable warning not saying which copy it read (1pd1), two untested stand-in guards (ol1a), the GitHub cache creating `.braid` (75r8), `braid drop`'s guard when GitHub or T3 can't be read (5cyq), a PR URL of this repository skipping the item check (bzvy), braid facts reading "1,200 lines" as 200 and "about 1,050" as 50 (22hu, 9qef) and a braid id as a PR number (ixzl), `braid start` refusing in a worktree already on the item branch (brb5), subcommands refusing `--help` (tegb). One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

Expected size: 12 leftovers, about 7.9 h by triage.md's estimates.

## Start here

- `braids/0187-sweep-2-the-small-unowned-fixes/triage.md`: the rows with verdict `keep → 0187/B`, the list for this strand, each with its evidence on main at 306e79617.
- `braid inbox show <id>` for each: the full text, source and links (once taken, `braid inbox --all` finds them).
- `src/braids/branches.ts` (`loadKnownBraids`) and `src/braids/store.ts`: im93 and pvku share a cause (stand-ins read as Planned).

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.


## Already decided

- See the parent brief (0187): the triage is settled; a listed leftover that turns out bigger than about 2 h, or already fixed, is not fixed here: the report says so with why (re-route, propose, or closed with evidence).
- tegb: `--help` on a subcommand prints that command's usage line and exits 0; the strand-new deps/order half of tegb only if it fits.

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md. f9y0, pruw, sqmn and sbie (0097's).

## Plan

Group by file: (1) facts/pr-ref: 22hu, 9qef (thousands comma), ixzl (leading-zero id refused with the --item hint, gone head branch named), bzvy (URL of this repository checked against the item). (2) unreadable stand-ins: im93 (list --open says unreadable), pvku (notReady refuses an unreadable strand), 1pd1 (warning names the tree read), ol1a (two tests). (3) 75r8 (cache never creates .braid), 5cyq (drop refuses when GitHub or T3 can't be read; drop reads T3 with the slow limit), brb5 (start accepts the worktree it runs in), tegb (--help for every command). Each with a test red on the old code; docs/cli.md updated.

## Completion

- [x] Each leftover assigned to 0187/B is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason and new verdict; the count (12) matches triage.md.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code for the behaviour fixes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
