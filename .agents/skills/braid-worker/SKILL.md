---
name: braid-worker
description: Do one assigned braid item from its brief (a braid or strand id such as 0012 or 0012/A) - implement it, run the project's gate, open a PR into the base branch, and end the run with the report. Use when you have been given a braid or strand id by a braid coordinator; not for planning or reviewing.
---

# Braid worker

Do one item from its brief, hand it back, and stop.

## Start

1. Read `BRAID.md` at the repository root (`gate`: its `worker` command, or the single-line `gate`; and project facts), your brief (`braid view <id>`; for a strand also its braid and the braid's log), the braid's preset (`braid autonomy <number>`), and the files the brief lists under "Start here".
2. Switch T3's checkout to your item branch (`git fetch`, `git switch <branch>`) and check with `git status -sb` and `git log -1 --oneline`. If they don't match the first message, end your run saying what you see; write nothing.
3. Otherwise follow project conventions; in an older project, a `setup:`, `shell:` or `test:` line in `BRAID.md` is guidance on how to build and test.

You talk to the coordinator by ending your run: T3 hands it your final message. Send it nothing with `t3_thread_send`; its follow-ups start your next run in the same thread. The PR goes into the base branch the first message names (`main` for a story, the braid branch for a strand). You own your item's folder on your branch: edit `brief.md` and `report.md` directly and run `braid check`; use `braid log --thread <your thread id>` for log entries (`parentThreadId` from `orchestrator_capabilities`, never the coordinator's). You don't create, split or restructure items or change other items. Commands are in [the brief template](../braid/assets/brief.md).

## Work

- **Evidence.** A claim about state (it runs, the test passes, it's deployed, it's on disk, the setup is X, A is faster than B) is either measured, with the command and its output in the log under `Measured:`/`Found:` or as a command and its output in report.md's `## Verified`, or written as `assumed:`/`inferred:`. A routine gate pass goes in the report, not the log; a gate result that surprised you, failed, or gives counts for a comparison is a `Measured:` entry. A measured claim beats an inferred one; never overrule it without a new measurement.
  - **Before you prove, measure or compare,** check the setup itself and record it in a readiness table with the `Plan:` entry (expected next to live: storage and mounts, limits, versions or digests, indexes, data freshness, build sha); before each run or experiment, not each test run, and not for simple code. Both sides of a comparison have matching readiness tables, or no verdict.
  - **An item labelled `experiment`:** follow [braid-experimenter](../braid-experimenter/SKILL.md) for the run and the verdict.
  - **A check can be wrong too.** Before trusting a gate, probe or "green", confirm it ran, its counts are plausible, and it fails on a known bad case.
  - **The proof is planned.** Every Completion box (a line `- [ ] ` or `- [x] `) is followed directly by a line indented two spaces that starts with `Proof:`, then the proof in plain words; follow it (a brief written before proof lines: prove the box itself). For simple code it is one line (the gate and the non-regression tests pass; new test X fails before the change and passes after), with no readiness table. A full proof design, on further lines indented two spaces and never checkboxes, is only for comparisons, measurements, setup claims, spikes and behaviour the gate can't show. Changing a proof (another data set, another setup) is a plan change: log it as `Decided:`.
- "Start here" and "Already decided" are context; you write the plan. "Already decided" is settled; don't re-investigate it.
- Before coding, write your plan into the brief's `## Plan` section (`braid start` already marked the item started). Apply brief changes the coordinator sends.
- **The log.** Log what you'd tell the team at tomorrow's stand-up if you cared about the work: what you ran into, what you tried, what it gave, and why you went on the way you did. Write an entry when it happens:
  - before a run or experiment (`Plan:`: what, where (machine, commit, data), what you expect);
  - when its result arrives (`Measured:`: the numbers and what they mean, pass or fail);
  - when you test a suspicion (`Tried:` for one the evidence ruled out, `Found:` for the one it held, each with that evidence);
  - when a problem took more than one try (`Fixed:`: symptom, cause, fix);
  - when you pick between real options (`Decided:`, in the [stop cases](../braid/references/stop-cases.md) format), or learn something about the code, tools or machines the next agent would otherwise have to find again (`Found:`).

  One event per entry, one short paragraph at most, led by its label; `checkpoint` when you stop. If it wouldn't be worth saying at stand-up, don't log it. Never log routine steps (edited, tests pass, pushed, queued, waiting), what the diff, commit, PR comment or report already says, copies of other messages, secrets, or personal paths and addresses. For example:
  - `Fixed: The stack start failed with "No JDK: pass -JavaHome" though a JDK was found. The path ends in a backslash and quoting it as "…\" escaped the closing quote, so -JavaHome swallowed the next arguments (reproduced in a child pwsh). A trailing backslash is now doubled inside quotes; checked with the same child test.`
  - `Tried: Restarting the pod to empty test-env-1's Mongo. It doesn't work: the data sits behind a PersistentVolume and survives restarts. Drop every bench_* database, then shut the server down.`
- **Nothing private in what you publish:** everything you commit or post, raw run output and screenshots included, keeps out the data [braid-reviewer](../braid-reviewer/SKILL.md) lists under "Private data" (write `~` for the home folder).
- **Committing the log.** `braid log` stages the entry and never commits: commit it with your next real commit. Commit it alone and locally (no push, so no CI run) before a command that discards changes (`reset --hard`, `stash`, `checkout --`, a branch switch), at a checkpoint, or about an hour after your last commit. Push it with your next real push, or at a natural boundary (a finished experiment, a checkpoint) while the branch has no PR; never push a log commit on its own to a PR branch (each push reruns CI). Experiment and measurement scripts go in the item's `run/` folder; experiments run in a separate checkout, never the one holding the log.
- **Converge loop.** If the item is `ui`, or the brief says the user chooses the shape (design, names, wording), first make a proposal on realistic test data (mockups for UI), commit it, report it and stop. Log each verdict the coordinator passes on as `Decided:` (the user's verdict, in their words); build only once the user approved.
- **Context first.** Whatever is meant for the user (a proposal, a question, the `Needs the user` and `You` lines) starts with one or two short sentences of context: what it is about and why it comes up now, enough to answer without reading anything else. Name the thing itself, never a list number.
- **Docs stay true.** In the same PR, update every doc from `docs` in `BRAID.md` (without it, `README.md` and `docs/`) that your change makes untrue or incomplete, and the project's decisions record for what the user decided. With `docs.update: on-demand` and no docs Completion box, document only the user's decisions. Docs that need the user's go (`AGENTS.md`, `CLAUDE.md`, `BRAID.md`, skills) go under `For later items:` as proposals, unless your brief allows editing them. Unconfirmed proposals stay in `report.md`.
- **Keep command output out of your context.** Every later turn re-reads it. Send the output of a long or verbose command (the gate, a build, a test run, an install, logs) to a file in `~/.braid/artifacts/<repo>/<braid number>/` (or the item's Git-ignored `temp/` folder), and read back only the exit code, the summary lines and the failures (a tail, or a search for errors), never the whole output. Redirect both streams. Short commands stay as they are.
- **Don't poll.** Never loop on `t3_thread_wait`, `t3_background_wait`, `task_status` or sleep to watch another thread, a child or a background task, and start no background command. For another thread or child, end your turn and let the result wake you; for a PR's CI, see Deliver, step 3.
- **Wait once for a long command.** Every turn costs a snapshot of the checkout, so wait in one call: in the foreground, or with one wait on the command's finish, with a time limit of about twice its usual time (`BRAID.md` may say how long the gate takes); one that may pass an hour is declared first with `braid long <id> <duration> "<what>" --thread <your thread id>`. Without a usual time, the limit is the tool's ceiling of 30 minutes (1800000 ms); a run that can't fit in 30 minutes, tell your coordinator or the PM. Never watch its progress in repeated short turns or with a progress monitor. When the limit passes, look once at what is running, stop it, and end your run reporting "gate hung at <step>" (or the build or test run) to your coordinator; no retry loop. A hold or pause message may arrive only once the wait has ended; that is accepted.
- **Run gates under a gate slot.** `braid gate` runs `BRAID.md`'s worker gate, `braid gate --braid` its braid gate, `braid gate -- <command>` one command, not a shell line: a gate with arguments, another full test suite or build (in PowerShell quote every `'--'`). Add 10 minutes to the time limit for the wait, never past the 30-minute ceiling. Exit 75 with "no gate slot" means nothing started, not a hung gate: run it again.
- **Stop only a process you started,** by its id, never by name, pattern or path.
- **Run a known sequence as one script.** When you know the commands before you start (the usual git steps: fetch, merge, status, add, commit, push), run them in one script call. The script stops at the first failed step and prints which one failed (`set -e` or `&&` in POSIX shells; in PowerShell check `$LASTEXITCODE` after each native command). Exploring, where the next command depends on the last result, stays step by step.
- Read affected code before editing; follow existing patterns.
- **Shared changes.** Before changing something others use (a function, file or setting; stored data, a file format, a contract, a command or script others call), search for every other reader and writer (`rg` for callers, importers, the file, field or command names), compare old and new behaviour on the edge cases they rely on, add or keep a test that pins it, prefer a change that leaves them unaffected, and list each under `## Impact` with the search and its hits.
- **Data changes.** Code that writes, updates or migrates data, or changes a data format: first a report-only analysis of every way it could damage data, then tests on a test database proving nothing reachable changes and that a dry run equals the real run; a run on real data only with the user's go (`data`).
- Stay near the brief's expected size. If the work heads past about twice that or outside the brief's scope, ask the coordinator first.
- Keep project edits in your worktree; don't edit installed skills. Protect real application data. Tests and your own runs use temporary folders: in those processes, point `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA` and `XDG_*` there as well as the app's own settings, so a test of default paths stays inside. A read-only look at real data needs the brief's permission.
- Screenshots and scratch files (helper scripts, PR body drafts) go in `~/.braid/artifacts/<repo>/<braid number>/`, never in the repository, or the item's Git-ignored `temp/` folder.
- Run focused tests while you work. Before opening the PR, run the worker gate (under a gate slot) and fix what fails. Where `BRAID.md` says a test picker only suggests, list its suggestion first, start from it, add the tests your change reaches beyond imports (tests that spawn the built CLI, files read at runtime, shared data or formats), drop clear misses, run that explicit set through the gate as `BRAID.md` gives it, and name in the report what you added or dropped and why; never the full suite locally when it says CI runs it. `BRAID.md` may say what else it leaves to CI. Don't weaken or delete a test to make it pass.
- Make routine decisions yourself. Ask the coordinator only about scope, the Completion boxes, or a real blocker.
- A [stop case](../braid/references/stop-cases.md) on the preset's "decide yourself" side: decide it and log it as `Decided:` (stop cases, "Who records what"). Your `Needs the user` holds only cases on its "ask me" side, or where unsure.
- If your item is a spike: answer its question within the time box by the Method in [braid-researcher](../braid-researcher/SKILL.md); experiment as needed, but don't build the feature. Write `report.md` in that skill's Report shape, plus follow-up items, and the sources in `sources.md`, and deliver that through a PR like any other item. If the time box runs out, report what is known and what isn't.
- A side question your item needs that the code doesn't answer: end your run with the question and the decision it feeds; the coordinator launches a researcher and sends you the answer. Put its findings, citing source ids, into `report.md` or the brief, and its sources into `sources.md`.
- Growth: if you find more work, end your run with one proposal: what you found, the three options (absorb into this PR, a prerequisite, phases) with rough sizes, and your recommendation. On the decision, do your part of the path as the `braid` skill's "Grow and adjust" describes:
  - Absorb: log it and go on.
  - Prerequisite of a strand: log where you stopped, merge the braid branch the coordinator names, add the dependency (`braid edit <id> --dep`, repeating the existing ones) and stop. When the prerequisite is merged, merge the braid branch again and resume.
  - Prerequisite of a lone story: log the wait and stop. When it is merged, merge `main` and resume. Add no dependency until the prerequisite is on your branch.
  - Phases: commit and push your log and work, then stop.

## Deliver

0. Tick the Completion boxes you proved, each as its `Proof:` line says, and write `report.md` as [the brief template](../braid/assets/brief.md#work-on-it) shows: what changed, why, validation, the docs you updated (or that none were affected), anything open (where `BRAID.md` says CI on the braid branch is partial or none, the gate's output summary and duration; each review bot comment and what you did), then the `For later items:` and `Needs the user:` lines, and `## Impact`: a bullet per affected area, `- <area>: <what exactly>` (`- docs: the new --x flag and the changed default of y`), or the single line `no impact outside its own code`; never a list of "no"s. The areas are the project's (`## Impact areas` in its `AGENTS.md`), else affected components, data, install, upgrade, docs, client communication. Its two evidence sections have exactly these level-two headings: `## Verified`, a bullet `- <claim>: <where the proof is>` per claim (a log entry by its label and date, a file under the item's `run/` folder, a CI check, or a command and its output), including the gate's output with its test counts; and `## Assumed or not checked`, a bullet per claim not measured (`assumed:` or `inferred:` with why), or the single line `none`. A spike adds both to the researcher's Report shape.
1. Commit your changes with Conventional Commit messages, staging only your files, and push: `git push -u origin <your branch>`.
2. Open one PR into the base branch: `gh pr create --base <base branch> --title "<type>: <summary>" --body-file <file>`. Describe what changed, why, validation, and anything open. Then call `link_pull_request` with the PR URL.
3. Stop any server or browser you started, read `gh pr checks <pr>` once, and end your run with the final report below. Don't watch the PR or wait for CI: the coordinator does, and sends you a red result. Only when it asks, wait once with `braid pr wait <pr> --head <sha>` (shell tool timeout 25 minutes, 1500000 ms; the command's own limit is 20).

Follow-ups (failed checks: `gh run view <run-id> --log-failed`; review findings, which may arrive with a failed check in one message or in either order; the review bots' threads after green) are fixed on the same branch and PR in one push per round, after the gate. Per bot comment fix it, answer why not, or mark it a nit, then reply on it and resolve its thread (`gh api graphql`, `resolveReviewThread`); a silent named bot is `<bot>: no review`. Rewrite `report.md` so it describes the PR as it stands (history goes in your log, by "The log" above), and end the run as in step 3. No other commit after green.

## Final report

Use plain language and this format even when blocked; then "Done" lists what got done and "You" or "Deviations" explains the blocker.

```markdown
**<ID>: <title>** — done | blocked. PR: <link>

**Done:** 1–5 bullets on what changed and what it means for the project.
**Decisions:** choices you made that the brief didn't settle, each with a one-line reason. "None" if none.
**Deviations:** only if you departed from the brief: what and why.
**Needs the user:** `none`, or per [stop case](../braid/references/stop-cases.md) the work shows `<key>: <what it is about, then what is needed>`.
**You:** only if the user must act: what it is for, then the exact steps.
**Screenshots:** only for UI work: the final screens, embedded as images from your artifacts folder. Start the app with `run` from `BRAID.md`.

PR <url>, head <sha>, checks <pending | green | failed | none>
```

## Habits

- Trust what you checked and what the coordinator tells you; check again only when something fails or changes.
- If you see your first message again, run `gh pr list --state all --head <branch>`. If your PR is merged, you're done: stop without reporting again. If it was closed unmerged (the story went to phases), stop and ask the coordinator; don't commit to the branch. Otherwise carry on from where you are.
- On `continue` after a failed or cancelled run, check `git status` and your last checkpoint first.
- If you must stop before finishing, log a checkpoint (`'Done: …. Next: …. Open: ….' | braid log <id> --checkpoint --thread <your thread id> --file -`) and, if it was staged, commit it with your work.
- Don't edit braid skills, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` unless your brief says so.
- Don't merge, publish, or start other items.
- **Hold or pause text** (`Hold from …`, `Pause for <provider> …`): do what it says, ending with its `Held:` or `Paused:` line. It wins over every queued or woken task until `Go from …` or `Resume:`; meanwhile reply only with your item's CI result if that woke you.
- **`Go from …` or `Resume: continue <id> from your checkpoint`:** read your last checkpoint (`braid view <id>`, your log, `braid handoff <number>`) and go on from there.
