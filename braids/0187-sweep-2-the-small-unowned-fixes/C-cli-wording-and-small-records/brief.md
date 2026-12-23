---
id: '0187/C'
title: "CLI wording and small records"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 30
---

## Goal

Fix the leftovers triage.md assigns to 0187/C: CLI wording and small record fixes. The research launch baking in a time box and decision (pehc), recap leaving Done: as "<edit: ...>" (toyv), the Proof-line hint's indent (tl8o), the sprinter task naming the fast-lane reference by repository path (m3xa), `braid times`' unnamed base (p1z6), delegated task ids sharing a log file name (01r8), unqueue wording (xuyz), `release <n>` under Hold all (dlv0), hold wording (ro45), `braid eta`'s time zone (8ci8), the Windows rename retry for the other state writes (pzou), and a lone letter on a request with no stored options (q31l). One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

Expected size: 12 leftovers, about 5.6 h by triage.md's estimates.

## Start here

- `braids/0187-sweep-2-the-small-unowned-fixes/triage.md`: the rows with verdict `keep → 0187/C`, the list for this strand, each with its evidence on main at 306e79617.
- `braid inbox show <id>` for each: the full text, source and links (once taken, `braid inbox --all` finds them).


## Plan

One fix and test per leftover, grouped commits, docs, the gate, one PR.

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.


## Already decided

- See the parent brief (0187): the triage is settled; a listed leftover that turns out bigger than about 2 h, or already fixed, is not fixed here: the report says so with why (re-route, propose, or closed with evidence).
- q31l: the PM chose (row P74): refuse a lone letter when the request has no stored options, with a hint, like the unknown-letter refusal; the test that pins today's behaviour (test/requests-options.test.ts) changes with it.

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md. f9y0, pruw, sqmn and sbie (0097's).

## Completion

- [x] Each leftover assigned to 0187/C is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason and new verdict; the count (12) matches triage.md.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code for the behaviour fixes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
