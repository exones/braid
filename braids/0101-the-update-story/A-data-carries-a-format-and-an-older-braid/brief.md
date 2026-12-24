---
id: '0101/A'
title: "Data carries a format, and an older braid never damages newer data"
status: Planned
labels: ["kind:story", "tier:L", "ask:data", "ask:architecture"]
dependencies: []
order: 10
---

## Goal

Two machines on one repository can run different braids without losing anything: the older one keeps what it doesn't know, and when it can't handle the data at all, it stops writing and says which version to install.

Expected size: about 450 lines in 12 files, more than half of them tests and fixtures.

## Start here

- `src/braids/gitbranch.ts` (`writeBranchG` and both its drivers): every write to the record and the inbox goes through it.
- `src/braids/requests.ts` (`parseRecord`, `toFile`, `mergeRecord`), `src/braids/lifecycle.ts` (`eventOf`, `mergeLifecycle`), `src/braids/holdrecord.ts`, `src/braids/snooze.ts`, `src/braids/handoffs.ts`: what each does with a field, an event or a file it doesn't know.
- `src/projects/list.ts`, `src/pace/state.ts`, `src/braids/machine-limits.ts`, `src/trace/db.ts`: files that already carry a version and refuse a newer one; the wording to follow.
- `docs/braids-format.md`: the formats.

## Change

- **A mark on the record branch**, `braid.json` at its root: `format` (a whole number; no file means 1) and `newest` (the highest braid version that has written here). It goes along with an ordinary write when its content changes, never as a commit of its own. Two versions merge to the higher of each.
- **One check before every shared write** (record, inbox, plan branch): `format` above what this braid knows: nothing is written, locally or on origin, and the message is one line, "this project's data was written by braid X; this is Y. Run braid update". Reads go on and show the same line once.
- **Keep what isn't known.** Requests, lifecycle, holds and snoozes: a field or event this braid doesn't know is kept when the file is rewritten or merged, and doesn't make the file unreadable.
- **The board** under that check does nothing that relies on writing the record (wakes, reminders, holds), since the record is its memory of what it did; it shows the line instead.
- **Local files that hold state** (not caches): a newer version is refused and left as it is, as `projects.json` does today. List which ones, and add a check only where today's reader would overwrite the file.
- **Fixtures**: `test/fixtures/formats/1/` holds one of each shared and local file as this version writes it, with made-up content. A test reads them all. They are never edited; a later format adds a folder.
- `docs/braids-format.md`: one table of every format: file, where, shared or local, cache or state, what a newer one does.
- Shared: `gitbranch.ts`'s writer and the parsers above, used by every request, hold, snooze, lifecycle and inbox command and by the board.

## Already decided

- Format 1 is today's data, all of it that braid already wrote, here and in other projects: it still loads. This strand doesn't raise the format.
- What raises the number: a change after which an older braid would read something wrong or act wrongly although it keeps what it doesn't know. A new optional field or event doesn't.
- Briefs and `BRAID.md`: an unknown key in a brief is already refused by name. That stays; only the message adds "or update braid".
- `newest` is text another machine wrote: only a plain version number is accepted and printed; it never decides what is installed.
- No older braid is supported here: copies installed before this strand don't know the mark.
- Related work: see the braid's brief; 0189 owns how local files are written.

## Out of scope

- Raising the format, a migration framework, showing that a machine is behind (0101/D), per-file version numbers.

## Failure modes

- An old and a new braid write at the same moment: the old one's push is refused, it fetches, and must check the mark again before it writes on top.
- Offline writes made before the format was raised elsewhere: they stay local and are named; they are not merged by the old braid.
- A mark that can't be read (broken JSON, a format that is no number): writes stop with the file named; it is never taken for 1.
- The record branch missing, or just moved from its old name (0191).
- A hold of a newer format must still hold: what can't be read reads as held, as today.
- An older board that can't record its wakes sends the same message again and again.

## Completion

- [ ] An older braid's rewrite or merge of each shared file keeps every field and event it doesn't know
  Proof: a test per file kind with one unknown field and one unknown event, through a write and through a merge of two clones; each fails before the change.
- [ ] With a higher `format`, every command that writes shared data changes nothing locally or on origin and prints the line; reading commands work
  Proof: a test over every writing command with a bare origin, comparing all refs before and after; one where the format is raised between the fetch and the push.
- [ ] The board on such a project sends no wake, reminder or hold and shows the line
  Proof: a test with a due wake and a due reminder over several reads: nothing sent, nothing written.
- [ ] The mark is written with an ordinary write only, and once per version
  Proof: a test counts commits; 0097's git process count tests pass with their numbers unchanged.
- [ ] The files as this version writes them are frozen as fixtures and read by a test
  Proof: the test compares the list of fixtures with the format table's rows, and fails when a row has no fixture.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
