---
id: '0135/H'
title: "Limits seed fixes: never save a guess, one unreadable project stops nobody"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 27
---

## Goal

The machine's usage thresholds are never saved from a guess, and one project braid can't read never stops the limits pause of the others. Found by the PM's live check of the early PR (#690) on 2026-12-23: with the only project that says 2% unreadable at the acting board's first save, `~/.braid/limits.json` got 10% and 10% for good, and nothing said so.

Expected size: about 250 lines in 9 files, tests included.

## Start here

- `src/braids/machine-limits.ts`: `thresholdsOf` turns a broken `limits:` block into "sets nothing"; `ensureMachineLimits` then writes that for good; `setMachineLimit` writes the other key from the same seed.
- `src/braids/limits.ts`: `frontMatter` returns an empty text for a missing folder or file, and `block` stops at the first unindented line, so a conflict marker cuts the block short with no error.
- `src/pace/tick.ts` (`paceTick`, the only caller that saves the seed), `src/board/steerer.ts` (`linesOf`, the pause step), `src/board/limits.ts` (`readLimitsView`), `src/commands/limits.ts`, `src/commands/pauses.ts`.
- `test/machine-limits.test.ts`, and the paceTick and steerer tests.
- Leftover 2026-12-23-vl5i (An unreadable BRAID.md in another listed project stops the limits pause while limits.json doesn't exist): `braid inbox --no-fetch`.

## Change

- **What can't be read is told apart from what sets nothing.** A listed project is unreadable when its folder or its `BRAID.md` is missing or can't be opened, its `limits:` block is broken, or its `BRAID.md` has merge conflict markers (`<<<<<<<`, `=======`, `>>>>>>>` at a line start) in or before the front matter's end, or no longer has a front matter that closes. A `BRAID.md` that reads well and has no `limits:` keys still sets nothing.
- **No save while a listed project is unreadable.** Without `limits.json`, readers use the seed of the projects that can be read, and the default 10% left where none of those sets the key. The first tick after the repair saves the right value.
- **`braid limits set`** with no file yet and an unreadable project: it would save a guess for the other key, so it writes nothing and names the project and the two ways out (repair it, or `braid projects remove <name>`). With a file it works as today.
- **It is said:** one warning on the board's stderr (once per project and reason, as the other warnings) and one note in `braid limits` and its `--json`: which project, why, that the thresholds are not saved until then, and `braid projects remove <name>` if the project is gone.
- **An unreadable project list** (added by the coordinator, 2026-12-23): when `~/.braid/projects.json` exists but can't be read (corrupt, another version, can't be opened), save nothing, use the current project's values meanwhile (the default where it sets none), and say so in the same two places, naming the file and the reason. `braid limits set` with no `limits.json` writes nothing then either. A missing or empty list works as before.
- **The pause goes on for the others** (2026-12-23-vl5i): an unreadable listed project, a missing folder included, never throws out of the seed or the pause step. The healthy projects pause at their threshold as they do on `main`.
- Small texts in `src/board/pace-view.ts`, each a few lines; if one grows past that, leave it and report it under `For later items:`:
  - with the limit reached and no agents running, the slot line must not say "a new launch starts at once", since `braid launch` refuses with exit 3; say that the limit is reached and no launch starts until the reset;
  - a monthly window reads "of the month's budget", not "session's" (find where the kind maps to session; the thresholds keep mapping monthly to `session`);
  - the words of a gap follow the window's band, so at a band's edge the pill and the words never disagree ("over pace" beside "on pace (5 points over)").
- Docs: `docs/cli.md` ("Seeded once"), `docs/decisions.md` D0135.1, and `docs/board.md` where the seed's write is described.
- Shared: `readMachineLimits`, `limitsHere` and `machineProjects`, used by `braid limits`, `braid launch`, `braid pace`, the board's pause and resume, and the pace view.

## Already decided

- The seeding rule stays: the lowest "% left" among the projects that set the key (the user, 2026-12-22). A `limits.json` that exists is never re-seeded or rewritten by the board.
- Not saving, the meanwhile values and the notices are the PM's decision after the live check, 2026-12-23.
- This is on the way to `main` in #690: keep the change small and change nothing else.

## Out of scope

- The gate (0135/C), the format of `limits.json`, the pace's rules.
- The limits panel's sideways scroll on the phone when a provider has no cache file: a leftover.

## Failure modes

- A guess saved for good; a project skipped in silence; a notice at every refresh; a healthy project left without its pause; a listed project that is gone blocking `braid limits` or `braid launch` in another one.

## Plan

1. `machine-limits.ts`: one `unreadableWhy` per project, caught so nothing throws; no save and no `set` while one is in the way; one note per project.
2. `paceTick` warns, `braid limits` notes; `linesOf` (pace and steerer) skips a project it can't read.
3. The three texts, tests (the new ones shown failing first), docs, gate.

## Completion

- [x] While a listed project is unreadable `limits.json` is not written, and after the repair the next tick saves 2%
  Proof: tests of `paceTick` on a temporary home where the only project that says 2% has a typo in `limits:`, a missing folder, a `BRAID.md` in a merge conflict; each asserts no file and one warning naming the project, then the repair and 2% in the file. All fail before the change. Also a `paceTick` test with a corrupt `projects.json` (no file, one warning), then repaired and 2% saved; it fails before the change.
- [x] `braid limits` names the project in the way and why, and `braid limits set` never saves a guess for the other key
  Proof: tests of the text, of `--json` and of the refusal; the file's absence is checked after it.
- [x] An unreadable project doesn't stop the pause of the others, with and without `limits.json`
  Proof: steerer tests at 99% used with a second project whose `BRAID.md` can't be opened (a directory in its place) and one whose folder is missing; the healthy project is paused. The case without `limits.json` fails before the change.
- [x] The three small texts are true, or are named under `For later items:` with why
  Proof: view tests: limit reached with no agents, a monthly window, a gap of -5.3.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
