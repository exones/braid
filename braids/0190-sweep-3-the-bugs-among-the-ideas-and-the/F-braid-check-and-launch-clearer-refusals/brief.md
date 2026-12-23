---
id: '0190/F'
title: "braid check and launch: clearer refusals and warnings"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 60
---

## Goal

braid check warns about unticked boxes beside a finished report and about unknown or circular dependencies, and names a misspelt heading; braid launch says which roles exist and how to start a queued braid marked Working.

Expected size: 7 entries, about 9.5 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/F`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-11-24-zfcm(1), braid check warns about unticked boxes (2h): `src/braids/check.ts`
- 2026-12-22-xzc8, First launch refused for a queued braid marked Working (2h): `src/commands/queue.ts`
- 2026-12-04-luud(1), Launch with an unknown role prints only usage (0.5h): `src/commands/launch.ts`
- 2026-12-06-97hb(1), Impact section check gives no heading hint (0.5h): `src/braids/evidence.ts`
- 2026-12-06-97hb(2), Goal without strands has its report checked (0.5h): `src/braids/check.ts`
- 2026-12-04-m0fi(2), Check dependencies for unknown braids and circles (3h): `src/braids/check.ts`
- 2026-12-23-0cxt, launch checks only --child when --thread is given too (1h, from the live check of #681): `src/commands/thread-check.ts`, `src/commands/thread-flags.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: `braid check`'s warnings, run by CI and by every project.

## Already decided

- Starts: now. 0187's braid branch (Sweep #2: the small unowned fixes, #678) is merged into this braid branch at c086603e, before #678 is in `main`; its changes to check.ts, evidence.ts, queue.ts and launch.ts are here (a held braid is now refused as held before `lineRefusal`).
- 0190/E, F, G and L run side by side: F alone writes src/commands/queue.ts, and there only `lineRefusal`.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- The new findings are warnings, not errors: existing briefs in every project must still pass.
- xzc8: message only. Letting such a launch through is the user's call (D0171.3).
- 0135/A and 0097 also change src/commands/launch.ts: keep the hunk to the role message.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 7 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI run at the last commit that changes code, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. check.ts: warn on open boxes beside a report (accept's `openBoxes`, imported from done.ts, which E owns; unfinished items from the evidence cutoff only); a `kind:goal` braid without strands is a goal; warn on unknown dependencies and circles.
2. evidence.ts: `lacks ## Impact` names a heading that differs only in level or case.
3. launch.ts: name the unknown role and the four roles, then the usage.
4. queue.ts `lineRefusal`: no start on the record → "never launched", naming `braid unqueue <n>`.
5. thread-check.ts: check every given listed flag.
6. A test for each that fails first; docs/cli.md and docs/braids-format.md.
