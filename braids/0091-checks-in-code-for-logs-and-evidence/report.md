# 0091: Checks in code for logs and evidence

## What changed

- `braid check` reports each box under `## Completion` whose next line isn't its `Proof:` line (two spaces further in than the box), naming the brief file, line and box. Brief braids from the cutoff and their strands only.
- `braid accept` refuses a `report.md` at the PR's head that lacks `## Verified` or `## Assumed or not checked`, or has nothing under one, naming what is missing, before anything is recorded or merged.
- The cutoff is braid 0091 (`EVIDENCE_FROM` in `src/braids/evidence.ts`), moved by `evidence-from: <4 digits>` in `BRAID.md`. Any other value is a `braid check` error on `BRAID.md` (the default then applies there), and `braid accept` refuses on it.
- `parseSections` is now built on a new `sectionLines` in `src/braids/brief.ts`, so both checks read headings and code fences the same way. One side effect: section text of a CRLF brief now has LF line ends.
- After review: code fences may be indented; a line like ```` ```npm test``` passes ```` is inline code, not a fence; a fence closes only at its own character, at least as long. This is the shared section parsing, so `braid view` and `braid autonomy` read it too.

## Why

0090 defined the two markers; the user asked that code check only their shape, never whether a claim is true.

## Worth knowing

- `braid check` errors also make a project read "not ready" on the board. Another project already past 0091, with briefs that lack proof lines, needs `evidence-from` (or the proof lines) after updating the CLI.
- A merged strand accepted afterwards is not checked: there is nothing left to refuse.
- The cutoff default stays 0091 (the coordinator's decision after review); the effect on other projects goes to the PM and the user at the handover.
- 0086 and 0089 are held and touch board code only; no overlap seen.

## Docs

Updated: `docs/braids-format.md`, `docs/cli.md`, `docs/getting-started.md`, `docs/decisions.md` (D0091.1), `docs/decisions-history.md`, CLI help (`src/cli.ts`).
Unchanged: `README.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Decisions: an invalid `evidence-from` refuses `braid accept` too, rather than falling back to 0091; a checkbox in a code fence under `## Completion` is an example, not a box, for the proof check.

For later items: none.

Needs the user: none.

## Verified

- The new tests fail before the change and pass after: `node --test test/evidence.test.ts` gave 10 pass, 0 fail. At 1521ceae's first run (9 tests), with `src` stashed and rebuilt: 2 pass, 7 fail (the 2 are the cases that expect no error).
- The review's fence cases (indented fence, inline triple backticks, a four-backtick fence): the new test fails with `src/braids/brief.ts` as at 1521ceae (9 pass, 1 fail) and passes now.
- Section parsing is unchanged on this repository: `parseSections` against the version on `main`, over 989 Markdown files in `braids/`, `epics/`, `docs/` and `.agents/` (line ends normalised): 0 differ.
- `braid check` fails on a known bad case: with the first `Proof:` line of this brief removed, `node dist/cli.js check` exited 2 naming `brief.md: line 94` and the box; restored afterwards.
- `braid check` on this repository: `node dist/cli.js check` printed `braids OK: 86 braids, 222 strands`.
- Gate: `npm run verify` on Windows exited 0: 1017 tests, 1016 pass, 0 fail, 1 skipped, tests took 353 s.

## Assumed or not checked

- assumed: older CLIs ignore `evidence-from`, because `BRAID.md` keys are read one by one and not validated against a list (read in the code, no older install was run).
- inferred: this PR's own `braid accept` will run the report check once the coordinator runs it with this build; the installed CLI may be older.
