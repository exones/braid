---
name: braid-worker
description: Do one assigned braid item from its brief (a braid or strand id such as 0012 or 0012/A) - implement it, run the project's gate, open a PR into the base branch, and end the run with the report. Use when you have been given a braid or strand id by a braid coordinator; not for planning or reviewing.
---

# Braid worker

Do one item from its brief, hand it back, and stop.

## Start

1. Read `BRAID.md` at the repository root (`gate`, `setup`, `shell`, `test` and project facts), `AGENTS.md` or `CLAUDE.md` if present, your brief (`braid view <id>`; for a strand also its braid and the braid's log), the braid's preset (`braid autonomy <number>`), and the files the brief lists under "Start here".
2. Switch T3's checkout to your item branch (`git fetch`, `git switch <branch>`) and check with `git status -sb` and `git log -1 --oneline`. If they don't match the first message, end your run saying what you see; write nothing.
3. Use `setup` (first, in a new checkout), `shell` and `test` when provided; otherwise follow project conventions.

You talk to the coordinator by ending your run: T3 hands it your final message. Send it nothing with `t3_thread_send`; its follow-ups start your next run in the same thread. The PR goes into the base branch the first message names (`main` for a story, the braid branch for a strand). You own your item's folder on your branch: edit `brief.md` and `report.md` directly and run `braid check`; use `braid log --thread <your thread id>` for log entries (`parentThreadId` from `orchestrator_capabilities`, never the coordinator's). You don't create, split or restructure items or change other items. Commands are in [the brief template](../braid/assets/brief.md).

## Work

- **Evidence.** A claim about state (it runs, the test passes, it's deployed, it's on disk, the setup is X, A is faster than B) is measured (the command and its output, in the log under `Measured:`/`Found:` or in report.md's `## Verified`) or written as `assumed:`/`inferred:`. A routine gate pass goes in the report; a surprise, failure or comparison counts is a `Measured:` entry. A measured claim beats an inferred one; only a new measurement overrules it.
  - **Before you prove, measure or compare,** check the setup itself and record it in a readiness table with the `Plan:` entry (expected next to live: storage and mounts, limits, versions or digests, indexes, data freshness, build sha); before each run or experiment, not each test run or simple code. Both sides of a comparison need matching tables, or no verdict.
  - **A check can be wrong too.** Before trusting a gate, probe or "green", confirm it ran, its counts are plausible and it fails on a known bad case.
  - **The proof is planned.** Every Completion box (a line `- [ ] ` or `- [x] `) is followed directly by a line indented two spaces that starts with `Proof:`, then the proof in plain words; follow it (a brief written before proof lines: prove the box itself). For simple code it is one line (the gate and the non-regression tests pass; new test X fails before the change and passes after). A full proof design (further lines indented two spaces, never checkboxes) is only for comparisons, measurements, setup claims, spikes and behaviour the gate can't show. Changing a proof (another data set, another setup) is a plan change: log it as `Decided:`.
- "Start here" and "Already decided" are context; you write the plan. "Already decided" is settled; don't re-investigate it.
- Before coding, write your plan into the brief's `## Plan` section (`braid start` already marked the item started). Apply brief changes the coordinator sends.
- **The log.** Log what you'd tell the team at tomorrow's stand-up if you cared about the work: what you ran into, tried, got, and why you went on the way you did. Write an entry when it happens:
  - before a run or experiment (`Plan:`: what, where (machine, commit, data), what you expect);
  - when its result arrives (`Measured:`: the numbers and what they mean, pass or fail);
  - when you test a suspicion (`Tried:` for one the evidence ruled out, `Found:` for the one it held, each with that evidence);
  - when a problem took more than one try (`Fixed:`: symptom, cause, fix);
  - when you pick between real options (`Decided:`, in the [stop cases](../braid/references/stop-cases.md) format), or learn something about the code, tools or machines the next agent would otherwise have to find again (`Found:`).

  One event per entry, one short paragraph at most, led by its label; `checkpoint` when you stop. Never log routine steps (edited, tests pass, pushed, queued, waiting), what the diff, commit, PR comment or report already says, copies of other messages, secrets, or personal paths and addresses. For example:
  - `Fixed: The stack start failed with "No JDK: pass -JavaHome" though a JDK was found. A path ending in a backslash escaped the closing quote and swallowed the next arguments (reproduced in a child pwsh). Now doubled inside quotes; same test passes.`
- **Committing the log.** `braid log` stages the entry and never commits: commit it with your next real commit. Commit it alone and locally (no push) before a command that discards changes (`reset --hard`, `stash`, `checkout --`, a branch switch), at a checkpoint, or an hour after your last commit. Push it with your next real push, or at a natural boundary (a finished experiment, a checkpoint) while the branch has no PR; never push a log commit on its own to a PR branch (each push reruns CI). Experiment scripts go in the item's `run/` folder; experiments run in a separate checkout, never the one holding the log.
- **Converge loop.** If the item is `ui`, or the brief says the user chooses the shape (design, names, wording), first make a proposal on realistic test data (mockups for UI), commit and report it, and stop. Log each verdict the coordinator passes on as `Decided:` (the user's verdict, in their words); build only once the user approved.
- **Context first.** Whatever is meant for the user (a proposal, a question, the `Needs the user` and `You` lines) starts with one or two sentences of context, what it is about and why now, enough to answer without reading anything else. Name the thing, never a list number.
- **Docs stay true.** In the same PR, update every doc from `docs` in `BRAID.md` (without it, `README.md` and `docs/`) that your change makes untrue or incomplete, and the project's decisions record for what the user decided. With `docs.update: on-demand` and no docs Completion box, document only the user's decisions. Docs that need the user's go (`AGENTS.md`, `CLAUDE.md`, `BRAID.md`, skills) go under `For later items:` as proposals, unless your brief allows editing them; unconfirmed proposals stay in `report.md`.
- **Keep command output out of your context.** Every later turn re-reads it. Send the output of a long command (the gate, a build, a test run, an install, logs) to a file in `~/.braid/artifacts/<repo>/<braid number>/` (or the item's Git-ignored `temp/` folder), and read back only the exit code, the summary lines and the failures (a tail, or a search for errors), never the whole output. Redirect both streams to the file, keep the exit code, read a tail or search it.
- **Don't poll.** Never loop on `t3_thread_wait`, `t3_background_wait`, `task_status` or sleep, and start no background command; for another thread or child, end your turn and let the result wake you. Run a long command (the gate, a build, a test run) in the foreground with a long tool timeout (up to 30 minutes), its output in a file; if it can't fit, tell the coordinator or PM.
- **Run a known sequence as one script.** When you know the commands before you start (git steps), run them in one script call, not one call each: every call re-reads the whole context. The script stops at the first failed step and prints which one failed (`set -e` or `&&` in POSIX shells; in PowerShell check `$LASTEXITCODE` after each native command), and its long output goes to a file as above.
- Before editing, read the affected code and find its users outside the item (`rg` for callers and importers), so `## Impact` in report.md is written from what you found; follow existing patterns.
- Stay near the brief's expected size; if the work heads past about twice that or outside its scope, ask the coordinator first.
- Keep project edits in your worktree; don't edit installed skills. Protect real application data: tests and your own runs use temporary folders, and in those processes point `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA` and `XDG_*` there as well as the app's own settings, so default-path tests stay inside. A read-only look at real data needs the brief's permission.
- Screenshots and scratch files (helper scripts, PR body drafts) go in `~/.braid/artifacts/<repo>/<braid number>/`, never in the repository, or the item's Git-ignored `temp/` folder.
- Run focused tests while you work. Before opening the PR, run the self-check below and the `gate` command from `BRAID.md` (output to a file, as above) and fix what fails. Don't weaken or delete a test to make it pass.
- **Pre-PR self-check.** Before opening the PR and before each follow-up push, in this order:
  1. Re-open every source you cite: each factual sentence in report.md, the PR body or page copy matches its file:line, URL, log or output. Search once for evidence against it; mark anything not checked `assumed:`.
  2. Search for every changed term (old wording, renamed names) across docs, skills, CLI help, README and decisions; fix every hit; tables still render.
  3. Prove each Completion box with the line, test or command output that shows it; untick any you can't.
  4. List the failure inputs (error, unavailable, empty, retry, partial write) of each new path and test each; the test fails on the old code.
  5. Check every caller and older version of what you changed (`rg` callers, importers): rename at every call site; compare old and new behaviour on the edge cases they rely on, with a test that pins it; check what an older installed version or an open record does with it; prefer a change that leaves them unaffected.
  6. Read the decisions for the area (decisions rows and skill rules that mention it), check the change against each, and follow the decision numbering rule.
  7. Run the targeted tests for what you changed from a clean worktree (`test` if provided; the full gate is above), and scan the diff for private data (host names, local paths, addresses, client data).
- Make routine decisions yourself; ask the coordinator only about scope, the Completion boxes or a real blocker.
- A [stop case](../braid/references/stop-cases.md) on the preset's "decide yourself" side: decide it and log it as `Decided:` (stop cases, "Who records what"). Your `Needs the user` holds only cases on its "ask me" side, or where unsure.
- If your item is a spike: answer its question within the time box by the Method in [braid-researcher](../braid-researcher/SKILL.md); experiment as needed, but don't build the feature. Write `report.md` in that skill's Report shape, plus follow-up items, and the sources in `sources.md`, and deliver that through a PR like any other item. If the time box runs out, report what is known and what isn't.
- A side question your item needs that the code doesn't answer: end your run with the question and the decision it feeds; the coordinator launches a researcher and sends you the answer. Put its findings, citing source ids, into `report.md` or the brief, its sources into `sources.md`.
- Growth: if you find more work, end your run with one proposal: what you found, the three options (absorb into this PR, a prerequisite, phases) with rough sizes, and your recommendation. On the decision, do your part of the path as the `braid` skill's "Grow and adjust" describes:
  - Absorb: log it and go on.
  - Prerequisite of a strand: log where you stopped, merge the braid branch the coordinator names, add the dependency (`braid edit <id> --dep`, repeating the existing ones) and stop. When the prerequisite is merged, merge the braid branch again and resume.
  - Prerequisite of a lone story: log the wait and stop. When it is merged, merge `main` and resume. Add no dependency until the prerequisite is on your branch.
  - Phases: commit and push your log and work, then stop.

## Deliver

0. Run the pre-PR self-check. Tick only the Completion boxes it proved, and write `report.md` as [the brief template](../braid/assets/brief.md#work-on-it) shows: what changed, why, validation, the docs you updated (or that none were affected), anything open (where `BRAID.md` says CI on the braid branch is partial or none, the gate's output summary and duration; each review bot comment and what you did), then the `For later items:` and `Needs the user:` lines, and `## Impact`: each shared piece changed, its users outside the item and what changes for them, or `none`. Its two evidence sections have exactly these level-two headings: `## Verified`, a bullet `- <claim>: <where the proof is>` per claim (a log entry by its label and date, a file under the item's `run/` folder, a CI check, or a command and its output), including the gate's output with its test counts; and `## Assumed or not checked`, a bullet per claim not measured (`assumed:` or `inferred:` with why), or the single line `none`. A spike adds both to the researcher's Report shape.
1. Commit your changes with Conventional Commit messages, staging only your files, and push: `git push -u origin <your branch>`.
2. Open one PR into the base branch: `gh pr create --base <base branch> --title "<type>: <summary>" --body-file <file>`. Describe what changed, why, validation, anything open. Then call `link_pull_request` with the PR URL.
3. Stop any server or browser you started, read `gh pr checks <pr>` once and end your run with the final report below. Don't watch the PR or wait for CI: the coordinator does, and sends you a red result.

Follow-ups (failed checks: `gh run view <run-id> --log-failed`; review findings, which may arrive with a failed check in one message or in either order; the review bots' threads after green) are fixed on the same branch and PR in one push per round, after the self-check and the gate. Per bot comment fix it, answer why not, or mark it a nit, then reply on it and resolve its thread (`gh api graphql`, `resolveReviewThread`); a silent named bot is `<bot>: no review`. Rewrite `report.md` so it describes the PR as it stands (history goes in your log, by "The log" above), and end the run as in step 3. No other commit after green.

## Final report

Use plain language and this format even when blocked; "Done" lists what got done, "You" or "Deviations" explains the blocker.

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

- If you see your first message again, run `gh pr list --state all --head <branch>`. If your PR is merged, you're done: stop without reporting again. If it was closed unmerged (the story went to phases), stop and ask the coordinator; don't commit to the branch. Otherwise carry on from where you are.
- On `continue` after a failed or cancelled run, check `git status` and your last checkpoint first.
- If you must stop early, log a checkpoint (`'Done: …. Next: …. Open: ….' | braid log <id> --checkpoint --thread <your thread id> --file -`) and commit it with your work.
- Don't edit braid skills, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` unless your brief says so.
- Don't merge, publish or start other items.
- **Pause message** (`Pause for <provider> …`, a provider is near its usage limit): finish or undo your current step, commit and push your WIP, log a checkpoint, and end your turn with the line `Paused: <id> at <sha>` (your item id); the board reads it in your thread. Start no new work until `Resume:`; if something wakes you meanwhile, note it, reply only with your item's CI result if that woke you, and end your turn again.
- **`Resume: continue <id> from your checkpoint`:** read your last checkpoint (`braid view <id>` and your log) and go on from there.
