---
id: '0190'
title: "Sweep #3: the bugs among the ideas, and the last leftovers"
status: Working
labels: ["kind:goal"]
dependencies: []
related: ['0187', '0097', '0088', '0135', '0102']
delivery: epic
---

# Sweep #3: the bugs among the ideas, and the last leftovers

## Goal

Programme pm/autonomous-dev-machine, plan row P86. The inbox held 185 ideas and 31 leftovers: many plain bug reports, some long since built, some saying the same thing twice. After this braid every open entry has a verdict with evidence, the user has the real ideas sorted for the release candidate (0102), and the proven small bugs are fixed.

The user, 2026-12-22: "As we have crazy amount of usage today and tomorrow, use it to sweep the hell out of the leftovers + sort the best ideas and propose to me (you know we are moving to release candidate)". For the earlier sweep the same day: "make sure we only sweep what's necessary, not outdated".

A user can try after it: release a hold from the command line right after setting it, and every agent goes on; open the board from the URL its own error names; and a failed command says why it failed.

## Triage (done during planning)

- [triage.md](triage.md): all 216 entries, 340 rows with the parts. 53 fixes (49 go into the strands, one of them taken from 0098; 4 stay in the inbox), 69 built, 19 duplicates, 10 obsolete, 53 owned by another braid, 10 notes, 126 for the user.
- [ideas.md](ideas.md): the 126, sorted into must, good and after for the release candidate, with what a user gains. The PM proposes them to the user.

## Strands

| Strand | Starts |
| --- | --- |
| A holds, B answers and notices, C board page, D CLI | at once, side by side: their source files don't overlap |
| E accept, F check and launch, G programme card and metrics, L the last word after a release (added after #689) | on 0187's braid branch, merged in here at c086603e (the PM's go, 2026-12-23), side by side; nothing of 0190 goes into main before #678 |
| H scratch runs and T3 | after 0097/A and its fix 0097/J are in main |
| I requests under an open plan | after H and N, beside 0097/N (the PM, bumpy-kitten-1knl) |
| O clean (split off I on 2026-12-24) | after 0088 is in main |
| K the board's sign-in token never stays in the address (added after #681) | now, by itself |
| M main merged in (added 2026-12-23, mighty-candle-8s5v) | now, by itself: E, F, G and L then go into `main` as an early PR |
| N after the live check of #749 (added 2026-12-24, wild-muffin-igyt) | now, beside H: `main` with 0093 merged in and four small texts, for the same early PR |
| J docs | last |

## Already decided

- triage.md is the list: each strand takes the rows `fix -> 0190/<its letter>`, nothing else.
- The coordinators of 0187, 0097, 0088 and 0135 named the files they hold on 2026-12-22. A fix in a held file waits until the holding strand is in main (the PM's rule). Exceptions, as small hunks: src/board/steerer.ts, src/board/demo.ts and src/board/valve.ts (0135/A), src/cli.ts and docs/cli.md (shared by many), and src/board/ in general, which 0097/D merges into last.
- Related to 0187 (Sweep #2: the small unowned fixes, on its braid branch): its triage rows are settled and not redone. It took tcb5, fdx1, 7o9v and hfh2 from this triage.
- Related to 0097 (The board never waits on git or t3): it owns every slow T3, git or gh read. H tests its new T3 read and doesn't change its timing.
- Related to 0088 (braid tidies up after itself in T3): it owns leftover checkouts and 2026-12-22-357t. O merges after it.
- Related to 0135 (Work at the pace of the usage): it owns limits and pacing. 2026-12-22-yiof waits for its database version.
- Related to 0102 (Release candidate): ideas.md feeds its planning. Nothing of it is built here.
- Closed in the inbox after the plan's approval: only whole entries whose every part is built, a duplicate or obsolete, each with its evidence. A duplicate is closed only while the entry it repeats stays open or is taken here. Ideas, notes and entries owned by another braid stay open.
- No compatibility with older braid versions (the user, 2026-12-22); existing data must still load.
- Small and local fixes; no new states or record kinds.
- The PM approved the plan on 2026-12-22 (mighty-tomato-mpor): an early PR into main after A to D. 0190/H is a security case that only the user approves: it isn't launched before their yes. Nothing from ideas.md is built in this braid (the user has the list, silly-river-5s8y).
- Models: Claude_Everix / claude-opus-5-6 for tier L work, claude-sonnet-5-6 for the other workers and for reviewers, all effort=medium. No worktree is started with less than 30 GB free on the system drive.

## Out of scope

- Every row not marked `fix -> 0190/<letter>`. New features. Skills, AGENTS.md, CLAUDE.md, BRAID.md, presets, and any loosened check.

## Completion

- [ ] Every open inbox entry of 2026-12-22 has a verdict with evidence, and the PM has the sorted ideas with a top ten
  Proof: a script compares triage.md with the inbox listing taken at planning (216 ids, none missing); the message to the PM thread.
- [ ] Every row `fix -> 0190/<letter>` is fixed in its strand, or that strand's report says why not and where it went
  Proof: each strand's report.md maps its ids to commits or reasons; the counts match triage.md (A 2, B 4, C 8, D 5, E 4, F 7, G 13, H 4, I 3, K 2, L 1, O 2; F 1, G 2 and K 2 came from the review and live check of #681, and L 1 from the review of #689, after the triage). L also fixes the three findings of #689's live check, listed in its brief.
- [ ] The inbox matches triage.md
  Proof: a script compares `braid inbox --no-fetch` with triage.md after the last strand: no closed or fixed entry is open, and every idea still is.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0190/J's report.md lists each doc checked as updated or unchanged.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
