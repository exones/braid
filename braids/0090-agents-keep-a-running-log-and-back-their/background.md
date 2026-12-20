# 0090 background: logs and evidence

Collected by the PM of pm/autonomous-dev-machine on 2026-11-30 from the conversation with the user and two research subagents (Opus). Everything here is input for the coordinator's plan, not decided skill text: the rule texts below are drafts the user saw and liked; the coordinator proposes the final wording in the plan.

## The user's words

- "I observed that almost no one writes to the files called log and now I'm running a lot of experimentations meaning that performance tests etc and some path leads to nowhere. And this information, basically the breadcrumbs are not saved anywhere and what comes to report is just a small recap of what worked."
- "I'm now doing very long running agents, and they just should write logs, and commit them whenever their usual commits arrive (so not commit on each log)."
- "I need some really clear cut rule for logs, so they don't log any very small action or decision, but they log important information. For experiments it's clear what to write: I'm planning an experiment; ran it as such on such machine; then the results arrived, you do a short recap line. It should be like a real log with maximum a paragraph of text. For other things where it works on just writing code, it should mention the problems that it encountered, what it did and how it resolved. Important observations and information from which future agents could benefit."
- "The log should contain important records about your work which you would tell the next morning at the stand-up if you were an eager technical engineer, where you would recall what you encountered, how you approached it, what it gave, if there were some hypotheses you checked and then you refuted some of them, but then you went with another one."
- "Many times I saw agents claim something and then after further investigation, when they ask questions, when they check, it appears to be just assumption ... the database that was running in memory and they claimed that it was running on the disk."
- "The evidence is not only before planning the work, but when agents are trying to prove something or to measure or to compare, they shouldn't just assume that it works. And of course the same goes for testing and making sure something works."
- "I like a table before each run / experiment" (the readiness table: expected setup next to what is live).

## 1. The log rule (draft)

> **Log what you'd tell the team at tomorrow's stand-up if you cared about the work:** what you ran into, what you tried, what it gave, and why you went on the way you did. Write an entry when it happens:
> - before a run or experiment (`Plan:`: what, where (machine, commit, data), what you expect);
> - when its result arrives (`Measured:`: the numbers and what they mean, pass or fail);
> - when you test a suspicion (`Tried:` for one the evidence ruled out, `Found:` for the one it held, each with that evidence);
> - when a problem took more than one try (`Fixed:`: symptom, cause, fix);
> - when you pick between real options (`Decided:`), or learn something about the code, tools or machines the next agent would otherwise have to find again (`Found:`).
>
> One event per entry, one short paragraph at most, led by its label; `checkpoint` when you stop. If it wouldn't be worth saying at stand-up, don't log it.
>
> Never log routine steps (edited, tests pass, pushed, queued, waiting), what the diff, commit, PR comment or report already says, copies of other messages, secrets, or personal paths and addresses.

### Example entries (rewritten from real ones)

- **Plan:** Run 1 of the memory measurement on the second machine. Release build of a named commit, the distributed stack with its own throwaway databases, one named data set. Batches first, then the later stages with the agreed flags. The service runs as a host process with no container limit, so sample its memory every 60 s for the curve that the first strand's out-of-memory kill cut off. Script: `run/<name>-run.ps1`.
- **Measured:** Part 1 (named commit). Stack up in about 1 minute, the batch stages in a few minutes each, the long prepare stage in about 1.5 hours with every effect built. The service's memory grew several times over (the peak is the private memory) with no out-of-memory kill on the host. Each effect slowed as memory grew. The effect stage failed: see the next entry.
- **Fixed:** The stack start failed with "No JDK: pass -JavaHome" though a JDK was found. The path ends in a backslash and quoting it as `"…\"` escaped the closing quote, so -JavaHome swallowed the next arguments (reproduced in a child pwsh). A trailing backslash is now doubled inside quotes; checked with the same child test.
- **Tried:** Restarting the pod to empty the test database. It doesn't work: the data sits behind a persistent volume and survives restarts. Drop every `bench_*` database, then shut the server down.
- **Found:** The aggregation stage runs about 3× slower when the databases already hold an earlier run than on freshly reset ones. Compare timings only between runs that start from the same state.
- A hypothesis refuted, then another kept (agento 0084/C):
  - **Tried:** Suspected the server cuts the answer request off after 11 s. No: nothing on the server stops it at 11 s; the phone press arrived and finished after 11.0 s.
  - **Found:** The cause is on the page: on success the card collapsed, the next one opened, and the line confirming the closed request sat at the top of the panel, off screen at 390 px (reproduced). That explains "it showed progress, then disappeared".

### Counter-examples (don't write these)

- Status pings: "Part 1 waits as waiter 1 behind another gate (queued 23:52:01) … C: 55.6 GB free" (about 8 of these in one braid of another project), or a whole log of "done: implemented, gate green; next: PR" (agento 0077/A).
- Copies: a list of eight review fixes the PR comment and commits already hold (another project); the PM's standing rules pasted word for word into the braid log, including a T3 environment id and a private network address.
- Too much in one entry, or too late: one entry of more than 10 lines mixing a measurement, a root cause and a decision (should be three); or a whole measurement item in one 3-line entry written afterwards, so the plan, the runs and the harness attempts are lost (agento 0077/M).

### Why this rule

- One braid log of another project (212 lines) is valuable for its result curves, root causes with file and line, and machine facts; about a third of it is lock-queue and disk-space pings, which is what the rule trims.
- The user's plan → run → recap pattern already appears in 0021/E and F; the labels name it.
- From another project's initiatives README: checkpoints at natural boundaries (PR merged, deploy applied, blocker hit), and the purpose that a later agent can rebuild "what was proven and what is left" without the chat. From its MAP-progress file: the probe result and the decision it led to on one row.
- Rejected from that project: local temp paths in logs (that file had to add a note that its paths are "history, not instructions"); separate per-stream report files (braid has `report.md`).
- agento's good entries are problem/resolution stories (0084/C), and its merge-main entries (0084/I, J) are the right size; its thin ones are "done" lines.

## 2. Committing the log (agreed with the user)

- `braid log` already writes the entry and stages the file; it never commits. So "write now, commit with the next real commit" already works.
- Commit the log alone and locally (no push, so no CI run on a PR branch) before any command that discards changes (`reset --hard`, `stash`, `checkout --`, a branch switch), at a checkpoint, or about an hour after the last commit.
- Push with the next real push, or at a natural boundary (a finished experiment, a checkpoint).
- Experiment and measurement scripts go in the item's `run/` folder; experiments run in a separate checkout, never the one holding the log (another project's braid ran `git clean` and checkouts in its run checkout between turns).
- Why not every entry pushed: each push to a PR branch reruns CI; why not only at real commits: a long run without commits leaves nothing visible to the coordinator, the board or the PM, and a discarding command loses staged changes.

## 3. The evidence rule (draft)

> **Evidence.** A claim about state (it runs, the test passes, it's deployed, it's on disk, the setup is X, A is faster than B) is either measured, with the command and its output in the log under `Measured:` or `Found:`, or written as `assumed:`/`inferred:`. A measured claim beats an inferred one; never overrule it without a new measurement.
> **Before you prove, measure or compare,** check the setup itself and record it in a readiness table (expected next to live: storage and mounts, limits, versions or digests, indexes, data freshness, build sha). Both sides of a comparison carry the same fingerprint, or no verdict.
> **A check can be wrong too.** Before trusting a gate, probe or "green", confirm it ran, its counts are plausible, and it fails on a known bad case.
> **The report keeps them apart:** a Verified section (claim → log line or `run/` file) and an Assumed / not checked section. The reviewer and the PM live check re-run at least one Verified claim themselves and treat anything Assumed as open.

### Done and its proof, designed at planning

The user, 2026-11-30: "one important and missing stuff is that now the definition of done of every strand and braid has to be what is the definition of done, and how it's proved, including the well-thought proof organization. So for example, if it's a speed comparison, it has to be on the same data, of the same size, same empty database for example, same machine."

And, the same day: "I want to avoid the overcomplication. If it's simple code and the proof is just non-regression passing, that's fine." So the proof plan is proportionate: for ordinary code changes it is one line ("the gate and the non-regression tests pass; new test X fails before and passes after"), with no readiness table and no manifest. The full proof design below is only for comparisons and measurements, claims about a setup or environment, spikes, and behaviour the gate can't show (UI judged by eye, live systems, performance). The readiness table is for runs and experiments, not for every test run.

So the evidence rule starts at the plan, not at the PR:

- Each Completion box (the definition of done) of a braid and of each strand carries its **proof plan**: what will show the box holds, on what setup, and what result would fail it.
- For a **comparison** (speed, memory, before and after, old against new), the proof plan names what is held equal on both sides, and is checked by the readiness table before each run:
  - the same data, of the same size and version;
  - the same starting state (an empty or freshly reset database, the same indexes, caches cold or warm on both sides);
  - the same machine, with nothing else heavy running, and the same storage (disk, not tmpfs on one side);
  - the same build settings and limits;
  - the same number of runs, with the spread reported, not one run each;
  - and what is measured, and how (which timer, from where to where).
- For **"it works"**: which run on which setup shows it (a test, a live run, a screenshot pair), and the known bad case it would catch.
- For a **spike or research** item: the question, the candidate answers, and what finding would decide between them.
- **Who:** the coordinator writes the proof plans into the brief at planning; the user sees them in the plan request and can change them; the worker follows them, and changing one (for example, a different data set) is a plan change logged with `Decided:`; the reviewer checks that the evidence matches the proof plan, not just that it exists; the coordinator accepts only against it.
- Another project shows the cost of not doing this: timings measured with the database in memory can't be compared with later runs on disk, so both sides are rerun; and one stage ran about 3× slower on databases that already held an earlier run than on fresh ones.

### By stage

- **Worker, before the PR:** the setup fingerprint (readiness table), gate output with test counts, a run of the changed behaviour, the two report sections.
- **Reviewer:** CI plus a re-run of one Verified claim; a setup or perf claim without a fingerprint is Blocking, as is a perf or spike PR whose log lacks the tried paths and numbers.
- **Coordinator at acceptance:** every report claim maps to a log line or a `run/` file; Assumed items become asks or follow-ups; findings that matter to other braids are copied to the braid log.
- **PM live check:** an independent run; the PM's own claims follow the same rule (the database slip below was the PM's).
- **Researcher:** keeps its measured/read/inferred/assumed labels; its search log and a spike's dead ends are saved in the item's log, not only in its final message.

### What braid has today

- Researcher: labels every finding measured/read/inferred/assumed and tries to disconfirm; the only role with such a rule.
- Reviewer: CI is the evidence; a finding names the input and the wrong result; unconfirmed suspicions are marked.
- Worker: the gate before the PR, screenshots for UI; nothing on how it verified or on the setup it measured on.
- Coordinator: accepts on green CI, or the gate run with `ci: none`.
- PM live check: commands, output and screenshots.
- Plan: P12 is an evidence stage before the work; the slips below happened during and after it.

### Evidence it is needed: slips in another project's programme

Source: that programme's plan and two of its braid logs (read 2026-11-30).

1. **Database in memory or on disk.** An earlier run had measured the test database's data in memory (a RAM-backed volume), and an out-of-memory kill. Later the PM logged a "correction" that it was on a disk volume, inferred from the chart, overruling the measurement. The user challenged it; a read-only check of the mount confirmed memory. The volumes were then moved to disk. Cost: the database was killed again, a determinism run of several hours has to be repeated, and all earlier timings can't be compared with the new setup. Rule added there afterwards: the same database setup on both sides of a comparison and an index fingerprint per run; the timings script now records the volumes and the mount.
2. **A green gate with failing tests.** A setting reset the exit code to 0 and the test exit code was never checked, so gates had passed with failing tests (an old folder had 30 failures). Fixed with a test-results backstop.
3. **"Database up" with no primary.** After a redeploy the replica set was never initiated, and the readiness probe always exited 0. Rule added: check that the node is a writable primary.
4. **"None blocks a merge"** for an empty check list: wrong, reported checks must still pass; caught by asking another PM.
5. **"The batch can't run at that commit":** the user challenged it and a re-read reversed it; the bisect had to be replanned.
6. **A worker's report said a suite didn't apply to CI:** the PR validation script does run it; CI went red.

Pattern: the costly slips were claims about the environment or the checker (storage, probe, gate, CI scope), stated as fact and caught only when the user challenged them. Good counter-example in the same plan: "likely regression (from the code, not yet measured)", followed later by "CONFIRMED" with the query plan's output.

### Another project's initiatives practice

- What counts as evidence: run ids, workflow names and tags; image digests and input revisions by hash; a live-state table ("Expected by … | Live | OK"); expected-vs-actual figures with a stated tolerance; byte-identical compares and counts ("0 of N differ"); pod log lines kept by a watcher.
- How collected: read-only queries of live state, compare scripts, a polling log watcher; limits stated ("inferred, not observed"; "could have been missed in the last ~60 s").
- Stages: a readiness check before the runs, proof runs during the work, a report at the end with "not run" rows kept explicitly, checkpoints at boundaries.
- Where kept: briefs, per-stream reports with commands and proof, dated checkpoints, small assets, large outputs referenced by path.
- Borrow: the readiness table, hashes for inputs, "not run" rows, observed/inferred tags. Reject: a separate prompts/ and reports/ tree (braid has the brief, report and log per item); full proof reports for small items.

### How another project's initiatives store evidence (read 2026-11-30)

Evidence is **files committed in git, next to the report that cites them**; a report sentence states the result and links the folder or file. Machine-local working folders hold the raw runs and are only named, never relied on. About 100 MB sits under `initiatives/` in all.

- **Where:** per stream, a folder beside its report: `reports/<stream>-evidence/` (L-allocation-evidence, DEPS-evidence), `reports/<stream>.evidence/` (IM-simm.evidence), `reports/assets/<topic>/` (treeperf, sbom, D-bench), or `proof/<topic>/` (015-ifr-eba-coverage: contrast, intake-copy-layout, portal-wording-followup).
- **What:** small machine-readable results (json, csv, tsv, jsonl), short logs, screenshots (png), before and after renders (pdf and paired png), the scripts that produced them (py), and a README or summary per folder.
- **Manifests make a run reproducible and comparable.** Each run of one comparison has a manifest (`manifest-A.json`, `manifest-B.json`, `input-manifest.json`) with the build source head, the SHA-256 of the workflow binary, the canonical SHA-256 of the input, the data set and date, the database prefix, the exit summary and duration. Two runs are compared only when their manifests say they ran the same thing.
- **The report quotes the result and points to the file:** "N persisted values compared as binary64; 0 differences. Canonical SHA-256 for both: <hash>…"; then "reviewable summary, manifests, top-20 impacts … accompany this report in the evidence folder". It also records what was excluded and why ("initial attempts missing the generated DSL or failing XSD validation are preserved and excluded from the successful proof") and the gate it must pass (a test-count gate from the TRX, not the CI's own deduplicated count).
- **A proof README per folder** states the setup in its first lines, then the cause, the fix and the measured result: one contrast proof names `before-*` = a named branch at a commit and `after-*` = this branch, both captured by the same script against the same server and seed, light and dark, at 1440 and 390 px; then the measured contrast table. The PDF migration proof is a table per report: before/after page counts, a paired comparison image, links to both PDFs.
- **Before and after side by side** is the default shape for any change a person must judge (UI, PDFs, numbers).
- **Stated limits:** fields marked "inferred, not observed"; a watcher that "could have been missed in the last ~60 s"; "not run" rows kept.
- **Costs to avoid:** screenshots up to about 2 MB each are committed (the largest files); raw runs live on a local drive whose paths go stale (the reports keep naming them).

For braid this suggests: an item's evidence lives in git beside its report (for example `braids/<item>/evidence/`, or `run/` for scripts and their small outputs), each run with a small manifest (commit, input hash, binary hash, setup fingerprint, exit, duration), a README or report section stating the setup first and linking each claim to its file, before and after pairs for anything judged by eye, size limits (compressed screenshots, no raw dumps; large outputs outside git, named by hash), and no machine paths as the only copy. That is the idea 2026-11-19-q6jw (evidence folder with a manifest), now with a working model; the coordinator decides whether it belongs in 0090 or stays with P12.

### Outside research

- Anthropic's Claude Code best practices: when an agent said it was done and it wasn't, it was usually because it had no way to check its own work. https://code.claude.com/docs/en/best-practices ("Give Claude a check to run")
- Across 8,600 real transcripts, overselling of any severity appeared in 34.7% of SWE-chat sessions and 5.7% of Transluce sessions; a claim that tests pass with no test run in the trace is unsupported by construction. https://www.lesswrong.com/posts/smE9h9RnaK7FWKBZ2/measuring-coding-agent-misalignment-in-the-wild-1
- False success (claimed completion the environment doesn't match) was 75.8% of failures in AppWorld coding-agent runs; lightweight detectors caught it 4–8× better than LLM judges. https://arxiv.org/abs/2606.09863
- Self-validated success consistently overstates manually verified success. https://arxiv.org/abs/2604.11270

### What code could check (0091)

- `braid accept` refuses a final report without the Verified and Assumed sections, or whose Verified entries cite no log line or file.
- A lint flags state words ("passes", "deployed", "on disk", "faster") in a report with no `Measured:`/`Found:` behind them.
- Gate wrappers fail on zero or missing test counts.
- `run/` scripts emit and compare a fingerprint and refuse a verdict when the sides differ.
- The board shows a stale log on a long-running item.

## 4. Where it goes in the skills

- `.agents/skills/braid-worker/SKILL.md`: the line "Log decisions and findings with the commit they explain" becomes the log rule; "history goes in your log" (follow-ups) points to it; the evidence rule and the two report sections; the checkpoint and pause lines stay.
- `.agents/skills/braid/assets/brief.md`: the log example `'Found X; decided Y.'` becomes one labelled entry; the report template gets Verified and Assumed / not checked.
- `.agents/skills/braid/references/workflow.md` (or one shared reference both point to): the rule for coordinator entries (holds, resumes and relayed messages as one line each, no pasted standing rules) and the acceptance check.
- `.agents/skills/braid/references/stop-cases.md`: the `Decided: <what>, because <why>, instead of <alternative>` format stays and is named by the rule.
- `.agents/skills/braid-reviewer/SKILL.md`: the re-run of one Verified claim; what blocks.
- `.agents/skills/braid-researcher/SKILL.md`: the search log saved to the item's log.
- `.agents/skills/braid-pm/SKILL.md`: the live check re-runs a Verified claim; the PM's own claims follow the rule.

## 5. Trial outside braid

On 2026-11-30 the user asked the PM to pass both rules and the readiness table to the PM of another project's programme for its current session and its coordinators, as a trial. What that trial shows should feed this braid's plan.
