---
id: '0187/E'
title: "clean, tidy step, install and tests"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 50
---

## Goal

Fix the leftovers triage.md assigns to 0187/E: clean, the tidy step, install and tests. clean's keep-by-other-record rule that can hold two records for ever (w7fx), clean reading a child whose thread show fails as not running (lflg), the tidy step's stale PR-watch tasks (asbp), Install-Skills failing while another braid process runs (nyqd), the plan-only docs check missing links to a deleted braids/ file (m34y), the clean-submodules test's one-hour timeout (whvd), a queue-line nudge test (aoub), the braids-only CI fast path skipping the trailing-whitespace gate (tzfe), test gaps after 0170/E (ogzl), an end-to-end test for 0186's slow T3 list (581j). One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

Expected size: 10 leftovers, about 8.5 h by triage.md's estimates.

## Start here

- `braids/0187-sweep-2-the-small-unowned-fixes/triage.md`: the rows with verdict `keep → 0187/E`, the list for this strand, each with its evidence on main at 306e79617.
- `braid inbox show <id>` for each: the full text, source and links (once taken, `braid inbox --all` finds them).
- `src/commands/clean.ts` (around the record read): w7fx is inferred from the code, not run; reproduce it in a test first, and if only a one-run delay remains, drop it as not worth it in the report.

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.


## Already decided

- See the parent brief (0187): the triage is settled; a listed leftover that turns out bigger than about 2 h, or already fixed, is not fixed here: the report says so with why (re-route, propose, or closed with evidence).
- Related to 0088 (braid tidies up after itself in T3) and 0097 (The board never waits on git or t3): start from a fresh braid branch with main merged; keep clean's never-lose-work rule (a new keep reason is fine, a new remove reason is a stop for the coordinator); don't rework the T3 call paths those braids own.
- tzfe and m34y make CI stricter (allowed under the preset); nothing in CI is loosened.

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md. f9y0, pruw, sqmn and sbie (0097's).

## Plan

One commit per leftover or group, each behaviour fix with a test that fails on the old code: w7fx and lflg in `clean.ts`, asbp in `tidy.ts`'s `untouchable` only (coordinator's file limit), nyqd with tcb5 in `Install-Skills.ps1` (mocked processes only), tzfe and m34y in `Test-PlanDocs.ps1`, then the test-only ones (whvd, aoub, ogzl, 581j). Gate: an explicit test set.

## Completion

- [x] Each leftover assigned to 0187/E is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason and new verdict; the count (10) matches triage.md.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code for the behaviour fixes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
