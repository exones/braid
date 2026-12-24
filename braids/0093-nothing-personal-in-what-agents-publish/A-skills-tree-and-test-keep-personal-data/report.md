Personal data now blocks a review, the tree is clean of this machine's identifiers, and a test fails when a path into the user's home folder comes back.

- **Skills.** braid-reviewer has a "Private data" check that always applies and lists the kinds of data; a hit anywhere in the PR's text or diff is in the blocking bar. braid-worker and braid each have one line pointing to it.
- **Test.** `test/banned-words.test.ts` also fails on a home folder path with the user's name, in every slash form. It holds only the name's SHA-256; made-up and longer names pass.
- **Tree.** The home folder path became `~` in the same way everywhere, run files included. The machine name, the account, two tailnet addresses, the real name and a note about an email became neutral words or went.

Validation: the counting script on this branch gives 0 for each kind cleaned; the gate passes. Details under Verified.

Edits that are more than a word:
- 0141's `run/measure.mjs` is a script that runs, so its default Chrome folder is now `join(homedir(), …)`.
- Six image embeds in two 0086 reports became list lines with the path as code: the docs gate looks an image's target up as a file, and `~` isn't one.
- `test/hold-record.test.ts` used the OS user name as its example; it is now a made-up name, with a matching longer word that must pass.
- 0168's scrub test held a made-up address outside the neutral range; it is now one inside it.

Device names: three of the 45 tailnet device names have hits, apart from the machine's own. The one in 344 files hits only bytes inside images and PDFs, 0 in text, so no sampling was needed. The two single hits, one in `epics/` and one in braid 0073, were read: a project name and a product name, neither used as a device. They stay.

Docs checked: `docs/decisions.md` updated (D0093.1). Unchanged, nothing made untrue: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

Tests: the picker suggested the two changed test files; both ran. Added `test/launch.test.ts` and `test/facts.test.ts`, which name skill files. No suggested test was left out; the Pester suites and the rest run in CI.

Decisions: none by the user during this strand. Own: the three edits above that go beyond a word swap in `run/measure.mjs`, the 0086 reports and the hold test, each because `~` or the name didn't work there.
For later items: CI doesn't run `test/banned-words.test.ts` on a PR that changes only `braids/` or `epics/`: the light check in `.github/workflows/ci.yml` runs only `scripts/Test-PlanDocs.ps1`, and a push to `main` with only such files starts no CI. A home path in such a PR (a hand-off, a log) shows up at the next full run, on someone else's PR. Running this one test file in the light check would close that; it needs Node there, but no install.
Needs the user: `process`: this PR changes three braid skills (the rule the user asked for on 2026-12-01, in the plan approved on 2026-12-21); the merge into `main` is the user's.

## Impact

- components: the braid, braid-worker and braid-reviewer skills; every review now also checks for private data.
- data: 81 past files in `braids/` and `epics/` have changed words, same line counts. No code, script or test reads them: `git grep` for their folders and file name in `src`, `test`, `scripts` and `docs` finds three doc links to 0084's mockups and screens, which didn't change, and a made-up path in one test.
- install: the changed skills reach other projects at the next `scripts/Install-Skills.ps1`.
- docs: `docs/decisions.md`, D0093.1.
- client communication: news of the skill change to running coordinators and the PM after the merge into `main`.

## Verified

- No identifier left: `node ~/.braid/artifacts/braid/0093/count.mjs <ref>` (`git grep -i -P` per kind, the values read from the machine), files with hits before (ea4e75f4) and on this branch: hostname 2 → 0; home folder path 77 (160 lines) → 0; OS user name outside the public owner name 79 → 0; tailnet addresses 3 → 0; real name 1 → 0; git email 0 → 0.
- Device names: the same script, 45 names read; the count without binaries, `git grep -I -l -i -P "<device name>" HEAD`, is 0 for the one in 344 files.
- The new test fails on the old tree and passes on the new: `node --test test/banned-words.test.ts` before the cleanup gave 4 pass, 1 fail, naming 160 lines in 77 files, the same as the counting script; after it, all pass in the gate run below. Its planted cases use a made-up name's hash.
- Run files stay valid: a script over the 81 changed files compares line counts with ea4e75f4 and parses each changed JSON and JSONL file: 12 JSON and 4 JSONL parse, 0 problems.
- 0168's scrub test after its address changed: 3 tests, 3 pass. `node --check` passes on 0141's `measure.mjs`.
- What CI runs on a `braids/`-only PR: read in `.github/workflows/ci.yml`, the "Decide fast path" step and the steps with `skip != 'true'`.
- Gate: `npm run verify -- -Tests test/banned-words.test.ts,test/hold-record.test.ts,test/launch.test.ts,test/facts.test.ts`: exit 0, docs gate passed, 59 tests, 59 pass, 0 fail, 11 min on a busy PC. The 0086 list markers, this report, the brief and the log came after it; `braid check --changed` covers those.

## Assumed or not checked

- inferred: no screenshot shows an identifier. Windows OCR read all 392 tracked PNG files and a search of its text found no user name, real name, email or private address; OCR can misread small text, and 38 images gave almost none.
- not checked: the text drawn inside the one tracked PDF, and what 0141's `measure.mjs` does when run (only its syntax).
