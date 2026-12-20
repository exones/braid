---
id: '0181'
title: "The client's name leaves the public repository's current files"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The braid repository is public, and the name of a client of another project appears in it. The user would rather it didn't (2026-12-20) and chose to clean the current files and leave the history alone. After this story no current file on `main`, `braid-inbox` or `braid-requests` holds the name, and a check fails the gate when a new one brings it back.

The name is the last part of the file name `braids/0126-braid-experimenter-trustworthy/lessons-<name>.md`. This brief doesn't write it. Neither may anything this story adds: no commit message, PR text, report, log, test or code may spell it.

Expected size: about 40 files touched, most a word or two; one new check with its test.

## Start here

- Find every hit, as a whole word in any case, on the three branches: `git grep -n -i -I -P '(?<![a-z])<name>(?![a-z])' origin/main origin/braid-inbox origin/braid-requests`. On 2026-12-20: 21 files on `main` (braids 0077, 0085, 0086, 0090, 0126, 0141, 0159, 0168; `docs/decisions.md`; `test/stats.test.ts`; `test/trace-messages.test.ts`), 15 notes on `braid-inbox`, 5 requests on `braid-requests`. A substring search also hits `isFile` and the like; those are not hits.
- The same search for the long form of the name (the check's second hash), on the three branches.

## Change

- Replace the name with "Client A", and the other project's programme slug `<name>-v5` with `client-a-v5` (in JSON and run output as well). Keep the meaning: "the Client A PM", "Client A's v5 programme". Rename `lessons-<name>.md` to `lessons-client-a.md` and fix the links to it.
- Tests: use a made-up name (for example "acme") where a test needs another programme.
- In the four `braid-inbox` notes that also name a person and that project's local folders, replace the person with "a colleague" and drop the folder paths.
- `braid-inbox` and `braid-requests`: one commit each, pushed straight to the branch (that is how they are written). Change only text fields (`text`, `context`, option texts, notes); keep the JSON valid and every other field as it is. Run `braid requests` and `braid inbox` afterwards to show both still read.
- The check: a test (or a gate step) that reads every tracked file and fails when a word matches. It holds only a SHA-256 of the lowercased word, never the word, and names the file and line it found. Its test proves it fails on a planted copy and passes on the cleaned tree. Say in report.md how someone adds a second word.

## Already decided

- The user chose this (2026-12-20, "ok A"): current files only. No history rewrite, no force-push, no change to PRs, issues or forks.
- A fast-lane fix during the programme's full stop, at the user's word.
- The user, 2026-12-20 (via the PM): "I would remove it as much as possible indeed". Beyond the name, the details of that client's work leave the current files too: run plans, data set and component names, figures, setups, people and local folders, in `main`, `braid-inbox` and `braid-requests`. Neutral wording keeps the lesson each passage illustrates. Mentions of "another project's PM" as the source of an idea stay. Still no history rewrite.

## Out of scope

- Git history, old PR texts and titles, forks, and the other project's own repository.

## Completion

- [x] No current file on `main` (after the merge), `braid-inbox` or `braid-requests` holds the name or its long form
  Proof: the search from "Start here" on the PR head and both record branches prints nothing; its command and the empty output are in report.md, without the name.
- [x] The new check fails on a planted copy and passes on the cleaned tree, and holds only a hash
  Proof: its test; a search of the PR's diff for the name is empty.
- [x] `braid requests` and `braid inbox` still read every record
  Proof: their counts before and after in report.md.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
- [x] The details of that client's work are gone from the current files, with each passage's lesson kept
  Proof: a read of the rewritten passages in the PR diff (0090 `background.md` and `brief.md`, the 0159 run files, the run notes of 0141 and 0168, the inbox notes and requests); a search of all three branches for the dropped names (the data set, component, database and person names) is empty, its command and empty output in report.md without the names.
