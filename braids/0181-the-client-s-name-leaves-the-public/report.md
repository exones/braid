**0181: The client's name leaves the public repository's current files**

The name of a client of another project is gone from every current file on `main` (this PR), `braid-inbox` and `braid-requests`, and a test fails the gate if it comes back. At the user's widened word (2026-12-20, "as much as possible"), the details of that client's work went too. Git history, old PR texts, issues and forks are untouched.

## What changed

- The name is "Client A" (or `client-a-v5` for the programme slug, `acme` in tests) in 19 files on `main`; `lessons-<name>.md` is now `braids/0126-braid-experimenter-trustworthy/lessons-client-a.md` with its links fixed. `test/stats.test.ts` and `test/trace-messages.test.ts` use "acme".
- The client's work details were rewritten neutrally, each lesson kept: 0090 `background.md` (the example log entries, the "slips" section, the other project's evidence practice; data set, component and database names, commit, timings and memory figures gone) and `brief.md`; 0085, 0086, 0077/E and `docs/decisions.md` D0086.2 (the source named as "another project's PM"); 0168's `redactions.txt`; the three 0159 `git status` run files (paths replaced by placeholders, same line counts); the two 0141 board-answer dumps (189 thread titles of the client's programme replaced by `<title removed>` in both files alike, so before and after still compare equal).
- `braid-inbox` (one commit, 21 notes) and `braid-requests` (one commit, 5 requests): only text fields changed, JSON still valid. The four notes that named a person and the project's folders now say "a colleague" with no folder paths (also six more notes with the same "Why:" lines).
- New check `test/banned-words.test.ts`: reads every tracked file and file name, splits it into words, and compares the SHA-256 of each lowercased word with a list. A hit names the file and line (line 0 is the file name). It keeps only the hash.
- Brief: a line in "Already decided" and a Completion box for the widened scope.

## How someone adds a second word

Add the SHA-256 of its lowercase form to the `BANNED` set in `test/banned-words.test.ts`: `node -e "console.log(require('crypto').createHash('sha256').update('word').digest('hex'))"`. Matching is by whole word (letters only), any case, in file contents and in file names. The test also holds a planted-copy case with a made-up word, so the matcher is tested without holding any real word.

## Docs

None affected: no behaviour or command changed. `docs/decisions.md` D0086.2 only lost the client's request ids.

## Impact

- data: `braids/` text on `main` and both record branches rewritten; one file renamed. Old briefs read as before; `braid check` passes.
- docs: `docs/decisions.md` D0086.2 reworded.
- upgrade: nothing to migrate.

## Verified

- No hit of the name on the PR head or either record branch, and no file name holds it: `git grep -c -i -I -P '(?<![a-z])<name>(?![a-z])'` on the working tree, `origin/braid-inbox` and `origin/braid-requests` lists no file (0 of 0 files each; 2026-12-20 after both pushes); the long form has no hit; it is the check's second hash, so the test catches it too.
- A search of the dropped detail names (data set, component, database, person names) on the three branches is empty (the same command with those words; run before the PR).
- The check fails on a planted copy and passes on the clean tree: `node --test test/banned-words.test.ts` passes 3 of 3; separately, I appended the name to a tracked file, and the test failed naming `LICENSE:23`, then I restored it.
- The check holds only a hash: the test file contains the 64-hex hash and no word of it; a search of the PR diff for the name is empty.
- `braid requests` and `braid inbox` read every record: before and after, `braid requests` printed 7 lines and `braid inbox` 346 lines; the only differences are the reworded notes (no record lost, no error).
- Gate: `npm run verify -- -Tests test/banned-words.test.ts,test/stats.test.ts,test/trace-messages.test.ts` (picker suggested exactly these 3 of 167 files; docs-gate passed, text=2809): 21 tests, 21 pass, 0 fail, 35 s. No other test reads the rewritten files (`rg` for their names in `test/`, `scripts/`, `src/`, `.agents/` found nothing).

## Assumed or not checked

- not checked by the test: `braid-inbox` and `braid-requests`. The banned-words test reads only the checked-out branch's tracked files; those two branches were searched by hand (see Verified) and nothing guards them afterwards.
- assumed: the full suite passes; CI runs it (the gate is the quick one).
- not checked: "another project" and its own project label, `everix4` and the "everix" mentions in other braids (the provider `Claude_Everix`, the other project's paths and PM names in 0073, 0075, 0077/M, 0078, 0083, 0084, 0085 and others) are not the client's name and were left; the user may want a second pass for them.
- not checked: the commit messages and PR texts of the past, by decision.

For later items: a second word list is one line in the test; a decision whether the other project's own name and paths should leave too.

Needs the user: none.
