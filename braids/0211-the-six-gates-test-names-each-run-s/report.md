The stand-in in `test/gate.test.ts` (`SLEEPER`) now names its `ran-` and `part-` records with one `randomUUID()` per run instead of its process id. Three runs share a project folder, so a process id that Windows handed out again made a later run overwrite an earlier record, and six good runs left five. The count of six and every other assertion are unchanged, and `src/` isn't touched.

The cause of the failed run on `main` stays inferred: the reuse of a process id wasn't observed. What is measured is that two runs with the same id left one record before and leave two now. Attempt 2 of run 51974808449, on the same code on `main`, passed `verify windows part 2 of 3`, the job that had failed in attempt 1 (https://github.com/exones/braid/actions/runs/51974808449/job/160707789532). That fits a chance failure; it doesn't prove the reused process id.

No other helper or test in `test/` names its record by process id alone when several processes write to one place: `FAKE` writes the id as the content of `started`, and the other hits are temporary-file names, a single child's id file, or ids stored as data.

Docs from `BRAID.md` `docs`, all unchanged (a test's record names are described in none): `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Decisions: none
For later items: none
Needs the user: none

## Impact

no impact outside its own code

## Verified

- Two stand-ins with the same process id left one record before and leave two after: `node braids/0211-*/run/same-pid.mjs <gate.test.ts>`, which runs the file's own `SLEEPER` twice with `process.pid` forced to 4242.
  - On the file at c5aa1595: `2 runs, 1 record(s): ran-4242`
  - On the changed file: `2 runs, 2 record(s): ran-9250647d-f66c-4426-a38d-cf561b1aee5d ran-d1dcdad1-8a3f-4395-9b78-e1c08fd416d1`
- The test still catches a gate that didn't run. Temporary line added to `SLEEPER` after `await sleep(500);`, so that one of the six runs ends with 0 without its record: `try { writeFileSync("../skip", "", { flag: "wx" }); (await import("node:fs")).unlinkSync("ran-" + id); process.exit(0); } catch {}`. Then `npm run build` and `braid gate -- npm run test -- test/gate.test.ts`: exit 1, `tests 15, pass 13, fail 1, skipped 1`, the failing test "six gates of two projects: …" with `5 !== 6` at `assert.equal(times.length, 6)`. The line was taken out again; the committed diff doesn't have it.
- The changed file passes on Windows: the same command without that line: exit 0, `tests 15, pass 14, fail 0, skipped 1`, with `✔ six gates of two projects: at most two run at a time, the others name the holders, and all finish`.
- The worker gate passes: `braid gate` (`npm run typecheck`): exit 0. It is a type check and has no test counts.
- No other record named by process id alone: `rg -n "process\.pid|\.pid\b" test` and `rg -n '\$PID\b|\$\{PID\}' test scripts`, hits read.
- CI is green on Windows and Ubuntu at 35fb60c1, with this test run (https://github.com/exones/braid/actions/runs/51979184979):
  - `verify (windows-latest)`: success, https://github.com/exones/braid/actions/runs/51979184979/job/160711477515
  - `verify (ubuntu-latest)`: success, https://github.com/exones/braid/actions/runs/51979184979/job/160711477907
  - Windows log, job `verify windows part 2 of 3` (https://github.com/exones/braid/actions/runs/51979184979/job/160711477909): `✔ six gates of two projects: at most two run at a time, the others name the holders, and all finish (3269.4089ms)`
  - Ubuntu log, job `verify (ubuntu-latest)`: `✔ six gates of two projects: at most two run at a time, the others name the holders, and all finish (2745.117887ms)`

## Assumed or not checked

- inferred: the failed run on `main` came from a reused process id; the run itself wasn't reproduced.
