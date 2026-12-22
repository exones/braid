# 0078/H report

## What changed

- `docs/decisions.md` holds the rules of today: 109 rows (108 kept ids and the new D0078.1), then working defaults, scope changes and distribution as before. Its head says how new decisions are numbered (`D<braid>.<n>`) and what to do with a replaced rule.
- New `docs/decisions-history.md`: "Superseded decisions" (D66, D87, and the note on D12 to D27), "Former wording" (24 rows as they read before this change, verbatim), and the dated decision log.
- 24 rows had their current text rewritten because they carried a supersession chain or said something a later decision had replaced: D28, D31, D32, D40, D43, D45, D46, D47, D57, D68, D69, D70, D71, D75, D77, D82, D86, D88, D90, D91, D96, D99, D100, D117. All other rows are byte-identical.
- D47, D57 and D68 no longer describe auto mode as current, each with a dated note (idea 2026-11-20-gj9u).
- D96 says a new request code always holds a letter (0078/P). D84 already had its note.
- D0078.1 is new: a preset is read as the PR's base has it (the item 0078/D left for this one).
- D45's row had an unescaped `|` that broke it in the table; gone from the current row, escaped in the former one.

## Why

Idea 2026-11-24-vwv0: an agent had to read supersession chains and a dated log to find today's rules, and two braids could take the same decision number.

## Worth a reviewer's look

The rewritten rows are the only place meaning could have moved: compare each with its former row under "Former wording". D43, D70, D71, D77 and D90 are rewritten almost whole, because most of their old text no longer held.

## Not achieved: the file is still large

`docs/decisions.md` went from 143 thousand to 116 thousand characters. The history is out; the rest is long current rows and their reasons. Making it much shorter means rewording what decisions say, which the brief puts out of scope.

## Merging main

`main` has added D121, D122, D123 and D-t3-stop, edited D101 and D108, and added log lines since this braid branch last took it. On the merge: the new rows and the two edits go into `docs/decisions.md` (D101 and D108 are untouched here), the new log lines into `docs/decisions-history.md` under "Decision log". D121 replaces part of D101, so D101's former row should then go under "Former wording".

## Validation

- `npm run verify` at 79ab235d: exit 0 (876 tests, 875 passed, 1 skipped, 0 failed; tests took about 14 minutes). Later commits change only `braids/`.
- Docs gate: passed (`frozen=1`, the one excluded closed record).
- Link check run by itself over all 983 tracked Markdown files: 5 issues, all in that excluded archive file. The two decisions files hold 110 links, none broken; 23 links from other files to them resolve.
- A one-off script check: every old id is in the current or the superseded table, every old row is verbatim in one of the two files unless rewritten (then under "Former wording"), and the old log is in the history unchanged. Nothing linked to a `decisions.md#...` anchor before this change, and no id was renumbered.

## Docs

`docs/decisions.md` and `docs/decisions-history.md` only. README and `docs/autonomy.md` links stay true. `docs/roadmap.md` names D87, which is now found in the history. No skill names a decision id.

Decisions: partly superseded rows keep their id with the current text and the former row in the history; only D66 and D87 leave the table; added D0078.1.

For later items: the coordinator or the final merge of `main` places D121 to D123 and D-t3-stop as above; 0078/I could add the history file to the README's docs table. Leftover: shorten the current rows (needs the user's go, since it rewords decisions).

Needs the user: `none`
