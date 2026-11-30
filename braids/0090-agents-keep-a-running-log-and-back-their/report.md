Skill and docs text only, plus one regression test. Every braid agent now backs a claim about state with evidence, every Completion box says how it will be proved, and the log keeps the breadcrumbs instead of a recap.

- `braid-worker`: "Work" opens with the evidence rule (background.md section 3: measured or `assumed:`/`inferred:`, the readiness table before proving, measuring or comparing, a check can be wrong too, follow the `Proof:` line). "The log" replaces "Log decisions and findings with the commit they explain": the stand-up framing, the labels, one event per entry, the never-log list, two examples. "Committing the log" adds section 2's commit rule and the `run/` folder. "Deliver" step 0 names the two report headings exactly; the follow-ups' "history goes in your log" points to "The log".
- Brief template: the evidence rule and the proof-line marker at the top of Completion (one line for simple code, the full design only for comparisons, measurements, setup claims, spikes and what the gate can't show), a `Proof:` line under every template box, the log example as one labelled entry, and `report.md` with `## Verified` and `## Assumed or not checked`.
- braid skill: "Plan" step 5 "Done and its proof, designed at planning"; step 6's plan request shows the proof lines; "Accept and hand over" step 4 is now "Evidence and capture".
- One or two lines each in `braid-reviewer` (re-run a Verified claim, judge against the proof line, two new Blocking cases), `workflow.md` ("Checks and reports": the report sections, the coordinator's log entries), `braid-researcher` (a spike's search log and dead ends in the item's log, the two sections), `braid-pm` (the live check re-runs a Verified claim; the PM's own claims follow the evidence rule). `stop-cases.md` is unchanged; the log rule names its `Decided:` format.
- `test/done.test.ts`: indented `Proof:` lines and proof-design lines are not counted by `openBoxes`.

Docs: `docs/braids-format.md` updated (the `run/` folder, "Completion boxes and proof lines", a new "report.md" section, log labels and a labelled example entry); `docs/decisions.md` adds D0090.1, with its line in `docs/decisions-history.md`. Checked and unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, docs/development.md, docs/roadmap.md, docs/npm-distribution.md, the CLI help (no behaviour changed).

Decisions: Mine, logged as `Decided:`: the report's `Decisions:`/`For later items:`/`Needs the user:` lines sit before the two headings; the log push rule allows a push at a natural boundary only while the branch has no PR; the acceptance check folds into "Accept and hand over" step 4, so no steps are renumbered.
For later items: The log file for a delegated-task thread id is named `log-2026-11-30-command3.md`: the id holds `%3A` rather than `:`, so "the first 8 characters after its last `:`" takes `command%3A` → `command3`, which is the same for every delegated task (src: the log file naming). A gap for a later item, outside 0090's scope.
Needs the user: process: this PR changes the braid skills (`.agents/skills/`), which the brief allowed; the user merges it after the PM's live check.

## Verified

- Evidence rule first in `braid-worker` "Work" ("**Evidence.** A claim about state…"), in the braid skill "Plan" step 5 ("**Done and its proof, designed at planning.**"), at the top of the template's Completion ("Each box is done and how it will be proved."): the diff of those three files.
- Markers written exactly in the template, `braid-worker` and `docs/braids-format.md`: log entry `Measured:` (markers in place, 2026-11-30).
- A brief with proof lines passes `braid check`, and only boxes are counted: log entry `Measured:` (2026-11-30): `braids OK: 86 braids, 222 strands` on this braid's own brief; test "Proof: lines and a proof design under a box are not counted as boxes" passes (`node --test test/done.test.ts`: 15 tests, 15 pass).
- Log rule and commit rule replace the old line in `braid-worker`, template log example is one labelled entry: the diff of `.agents/skills/braid-worker/SKILL.md` ("**The log.**", "**Committing the log.**") and `.agents/skills/braid/assets/brief.md` (`'Found: the parser drops…'`).
- Stage lines: `braid-reviewer` ("Evidence: re-run at least one claim…", Blocking bar), braid skill "Accept and hand over" step 4 ("**Evidence and capture.**"), `workflow.md` ("**Logs.** Every role's log follows…"), `braid-researcher` Method step 8 ("A spike worker also puts its search log…"), `braid-pm` live check ("Re-run at least one claim…", "Your own claims…").
- `braid log` stages the entry and doesn't commit: `git status --short braids/` after the first `braid log` showed `A  …/log-2026-11-30-command3.md`.
- This braid's log is labelled entries only: `log-2026-11-30-command3.md` in the PR.
- The gate passes: log entry `Measured:` (the gate, 2026-11-30): `npm run verify` exit 0 in 1,077 s, 1,004 tests, 1,003 pass, 0 fail, 1 skipped.

## Assumed or not checked

- inferred: `braid facts` and `braid recap` still read `Needs the user:` and `For later items:` from a report with the new headings, because `field()` in `src/commands/facts.ts` looks the label up by line, not by section; not run on such a report.
- not checked: the new test guards current behaviour, so there is no failing-before run (no code changed).
