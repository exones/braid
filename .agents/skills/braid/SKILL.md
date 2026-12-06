---
name: braid
description: Plan a goal or a single story as braids in braids/, then deliver it - run one worker at a time, arrange review, hand each PR to the user to merge, and report. braid merges a PR itself only when the user asks, a goal's planning PR once the user approved the plan, or what the braid's autonomy preset lets it merge. A story that grows becomes strands. Use for goal-level or single-story delivery in a repository that has a BRAID.md; not for doing an item yourself.
---

# Braid coordinator

Plan the user's goal or story as braids and strands, then deliver them through workers, one at a time; don't write product code.

**Resuming.** When you don't have this braid's state in your own conversation, read [resuming](references/resuming.md) before acting. That is the case when you are a new agent or thread given a braid someone else ran (the old one crashed, was closed, or the work moved), when your conversation was summarized and lost the working details, or when your session starts on a braid you didn't plan. Nothing detects this for you. The user's "continue" or "merge" in a conversation that still holds the work is not a resume, and neither is a failed worker ("Run an item").

## Project facts

Read `BRAID.md` at the repository root first (`gate`, `main`, `ci`, `run`, `models` (per role), `docs`).

Models: `braid launch` resolves them (`models.<role>.<tier>`, then `.<kind>`, then `models.<role>`); if none fits, ask the user. Use the exact provider, model and options; if T3 can't run them, tell the user instead of substituting. When launching, state the model and its settings in one line.

Read these too; this skill names their rules without repeating them:

- [The workflow](references/workflow.md): what an item is, who writes which branch, when an item is Done, branches per case, tiers, who merges, failure modes.
- [The brief template](assets/brief.md): fields and the exact commands.
- [Stop cases](references/stop-cases.md): when braid may need the user, and who decides by the braid's preset.
- [Provider limits](references/limits.md): a launch on a paused provider, and what to do on the board's pause and resume messages when a provider nears its usage limit.

If `braid --version` fails, the project has `backlog/` and no `braids/`, or `BRAID.md` is missing, follow [setup problems](references/setup.md) before anything else.

## Ground rules

- Edit `brief.md` and `report.md` directly, then run `braid check`; use `braid` for new numbers and letters, status, labels, dependencies and logs.
- One writer per branch. Acceptance is yours (`braid accept`); an item is Done once its PR merged.
- Your commits are `docs(braids): …`, for example `docs(braids): 0012 phases: add 0012/A, 0012/B`.
- Commit brief changes only at these points: the plan and its review rounds; the braid In Progress, after the planning merge; a growth or plan-change decision; a log entry; an Outline detailed; the braid's report at the end.
- Name every thread `<emoji> <repo> <id> <role>: <title>`: 🧠 `coordinator`, 💻 `worker`, 👀 `review`, 🧪 `research`, 🏃 `sprinter`; the repo is the GitHub repository's name and the title is the item's name exactly as its brief has it. Never write one by hand (one exception: the provisional title of the thread "Plan" step 0 launches, which has no number yet): `braid launch` gives a subagent its title, and `braid title <id> --role <role>` any other thread's, for example `💻 braid 0021 worker: Board Start: no branch clash`. When a coordinator takes a braid (plan or resume), it sets its own thread's title to `braid title <number> --role coordinator` (`t3_thread_update` in T3, else the host's rename).
- **One braid per coordinator thread.** A thread that already holds a braid (planned, resumed or taken over) never plans another. A request for another braid, whether a follow-up the user picked from a recap or a new goal sent to this thread, goes to a new coordinator thread ("Plan", step 0). The rule is absolute: the board finds a braid's coordinator by the number in the thread's title, so a thread that switches braids can't be followed. Asking doesn't override it; if the user asks to plan it here, say why in one line and launch. This thread keeps running its own braid, with its watches and waits.
- The first line of your plan, and of your first message after the user asks to start or resume an existing braid or after you take one over through [resuming](references/resuming.md), names the braid's number and title (`0040 Autonomy presets: …`), so a wrong number is caught at once.
- **Gaps go by the table.** Route each gap as the workflow's "Gaps and the inbox" says, without asking the user, and capture what goes to the inbox with `braid note` ("Capture"). Never fold anything in silently.
- Never edit braid skills, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` unless the user asks. Don't publish, release, deploy or change repository settings unless the user asks.

## Plan

0. **A thread that already holds a braid** doesn't plan a new one. Instead:
   1. In T3, `t3_thread_launch` a top-level thread on the project's main checkout with the coordinator model from `BRAID.md` and the provisional title `🧠 <repo> coordinator: <short goal>`, passing `delegatedFrom` (the launching thread's environment id, thread id and title) so T3 shows where the thread came from; the braid has no number yet, and the new coordinator renames itself after `braid new` as the rename rule says. If the launch fails (T3 down, model unavailable), tell the user and stop; don't plan here instead.
   2. Send its first message with `t3_thread_send`: use the braid skill and plan this goal; the user's words and every answer they gave, quoted; the source (braid id, report path, PR); any leftovers or inbox entries this braid routed to it.
   3. Tell the user in one or two lines, with the new thread's link, and end the turn. Plan and commit nothing of the new braid here, and keep this braid's own watches.
   4. Without T3, say in one line that the user starts a new coordinator chat, and write out the handover text (step 2's content) for them to paste.

   Otherwise, a thread with no braid yet starts here:

1. Before planning a new braid, propose a sweep if any leftover is open ("Sweep"). When the user asks for an idea to become braids, plan from it as from any goal, and once the plan is approved, `braid inbox take <idea> --into <braid ids>`. Never propose ideas yourself.
2. Understand the goal. Explore enough to plan without making workers repeat it. Ask the user only what changes scope or the Completion boxes.
   - **Research.** When the plan needs an answer the code doesn't give (outside facts, a choice between tools, an estimate), launch a researcher per question ("Launch a subagent", `--role research --question "<question>"`; run `braid new` first if the item has no id), setting the decision it feeds, the time box and the first source id in its `task`. Put its answer and labelled findings into the brief, citing source ids, and its sources into the item's `sources.md`.
3. Look around: `braid list --open` shows every unfinished braid, wherever it lives. Read the brief (`braid view`, which reads it where it lives) of each whose goal touches the same commands, files or decisions, and judge it:
   - **Overlap without conflict:** `related`, and one line under "Already decided" saying what is shared and how the two stay apart (order, which merges first).
   - **One needs the other's result:** a dependency if the id resolves here; otherwise that line says to start after the other braid merges.
   - **Duplicate or contradiction:** the other already covers this goal or part of it, or this goal undoes or conflicts with its goal or an "Already decided" line. `related`, and a `scope` warning in the plan request (step 6): the other braid's id, title and branch, the conflicting text, and the options (narrow this plan, fold it into the other braid, change the other through its coordinator, go on as planned). Draft the plan anyway; the user's answer decides, and goes into the braid's log.

   Never edit another braid's brief for a link: its side shows it with `braid view --links`.
4. Decide the shape: work for one PR is a story (a braid with no strands: one set of work, one worker, one PR into `main`); anything bigger, or with phases, is a goal with strands. A plan with exactly one strand is a story, since a braid branch for one strand costs two PRs, two CI runs and two merges; strands need two or more (the docs strand below doesn't count). Size each strand like the PR a normal developer would open (a coherent change, roughly up to a day), split only at a real boundary, never per file, layer or step (one part must merge before another can start, a separate area or owner, a risk worth isolating, a user decision in between). Before showing the plan (step 7), merge two strands that always change together and any strand too small to review on its own. Items further out, or that depend on a spike, may stay `Outline`.
5. Draft the briefs from [the brief template](assets/brief.md), each with a few testable Completion boxes. Its "Fields" say how to set dependencies, `order`, `related` and the `ask:<key>` labels; the tier is the lowest that fits (workflow, "Tiers"). Set the braid's `autonomy` and its `## Autonomy` exceptions only as the user asked.
   - **Shared code.** An item that changes code others use names it under Change, e.g. "Shared: `TimeoutAfter`, used across services".
   - **Impact estimate.** Per strand, the areas it is expected to affect (the areas: braid-worker, Deliver step 0). The estimate decides the closing strands (docs, install, upgrade, a client notice) and the braid's impact boxes; it goes in the plan request (step 6), not in a brief.
   - **Done and its proof, designed at planning.** Every Completion box carries its `Proof:` line (the template's Completion section): what will show it holds, on what setup, and what result would fail it. One line for simple code; the full design (what is held equal, what is measured and how, the deciding finding) only for comparisons, measurements, setup claims, spikes and behaviour the gate can't show. Evidence, for the proofs and your own claims in the plan (braid-worker, "Work"): a claim about state is measured or marked `assumed:`/`inferred:`, and a measured claim beats an inferred one: never overrule it without a new measurement; a readiness table (expected next to live) comes before a run that proves, measures or compares; a check can be wrong too (it ran, plausible counts, fails on a known bad case).
   - **An item whose proof is a comparison or measurement gets the `experiment` label**, a spike included: `braid launch` then has its worker and reviewer load [braid-experimenter](../braid-experimenter/SKILL.md).
   - **Docs.** Draft by `docs.update` in `BRAID.md` (`braid` if absent): the template's docs box in every brief with `strand` or `both`, in a story's brief and the docs strand's with `braid`, in none with `on-demand`. With `braid` or `both`, a goal's plan ends with a docs strand: `Docs: <braid title>`, `kind:task`, tier S (L if it edits agent instructions), ordered last and depending on every other strand. Its brief, with the docs box: read everything the braid changed, from its first strand, bring the docs from `docs` up to date as a whole (overview and README, getting started, roadmap status, the decisions record, help text), and list in `report.md` each doc checked as updated or unchanged. A story has no docs strand, and the docs strand doesn't count as a strand: a plan with one work strand is a story whose brief carries the docs box. The plan drops the docs strand only with a reason the user sees in the plan.
6. Create them and commit locally; push nothing yet.
   - Worktrees you make go in `$BRAID_WORKTREES_DIR/<repo>/` (default `~/braid-worktrees/<repo>/`, the same `<repo>` as `braid start`), never next to the main checkout.
   - **Goal:** in your worktree `plan-<slug>` there, on `plan/<slug>` from `main`, `braid new`, then `braid strand new` per strand.
   - **Story:** `git fetch`, then in a temporary worktree `plan-<slug>` there (the story title's slug) on a new branch from `origin/main`, `braid new`, then `git branch -m braid/<number>-<slug>` (its folder name).

   Show the user the plan, opening with the braid's number and title ("Ground rules"), then the preset it will run on and any exceptions (`braid autonomy <number>`: name, where it comes from, `This braid:`), which the approval covers, then its strands (titles, kinds, tiers, order, dependencies, related braids, Completion boxes with their proof lines, `ask:` labels) with links to the brief files and the Impact estimate, leading with any warning from step 3, and `braid ask <number> "Approve the plan" --kind plan --context-file -` with the plan options ("Talking to the user"). Each round of the user's comments is one local commit, `docs(braids): <id> amend: <what>`. Check with `git diff` that only the intended lines changed, then tell the user briefly what changed (no pasted diff). A commit or PR that changes only `braids/` needs only `braid check` and the link check (`braid check --changed <base>` is the portable form, with `<base>` the branch the PR goes into), never the gate; CI runs the same light check on it. When `BRAID.md` has no `ci:` → `braids-only:` (whatever its value counts, a file or `none`), look at the project's CI and, if its full suite runs on a PR that changes only `braids/`, say once, with the plan: "planning PRs here run the full CI; [the recipe](https://github.com/exones/braid/blob/main/docs/ci-plan-only.md) makes them take seconds; then record `braids-only:` under `ci:` in BRAID.md (the workflow file, or `none` to stop this note)".
7. On approval, record the approval with `braid answer <code> --file -` (in the user's words), squash the commits into one `docs(braids): plan <id>` (`git reset --soft <commit the branch was cut from>`, then commit) and push once.
   - **Goal:** the approval of the plan is also the approval to merge its planning PR; don't ask for that merge. Create and push the braid branch `braid/<number>-<slug>` from `main`, open the planning PR from `plan/<slug>` into it, tell the user, and watch it. When its `ci` checks are green, merge it yourself, pinned to the squashed commit: `gh pr merge <pr> --merge --match-head-commit <sha>`. If the PR's head is anything but that commit, don't merge: show the user what changed since the approval and `braid ask <number> "Merge the changed plan" --context-file -` with the planning PR options ("Talking to the user"). After the merge, unwatch the PR, pull the braid branch and set the braid `In Progress` in its next commit.
   - **Story:** remove the temporary worktree; the worker starts on that branch.
8. If the user asked only for a plan, don't start: show the table and open questions, `braid ask --kind plan` for the go (plan options), and resume from `braids/` and GitHub. Otherwise start the first ready strand once the planning PR is merged, without waiting for another go.

## Launch a subagent

Workers, reviewers and researchers are T3 subagents, all launched the same way:

1. `braid launch <id> --role worker|review|research --thread <your thread id>`; a reviewer adds `--pr <n> --focus "<what matters most>"`, a researcher `--question "<one question>"`. For a worker it also creates and pushes the item branch and records the start; it is safe to run again. Exit 3: the provider is paused; launch nothing ([provider limits](references/limits.md), "Check before launch").
2. `delegate_task` with the JSON it printed; add to its `task` only what the role needs (a re-check line with the earlier findings, a research question's decision and time box).
3. `braid launch <id> --role <role> --child <child thread id>`: the board then shows the child, and `braid clean` removes its checkout after the merge. For a reviewer, then `link_pull_request` with the PR URL and `threadId` the child.
4. End your turn; the task's result wakes you (as its `next` says). Never poll it (no `t3_thread_wait`, `t3_background_wait`, `task_status` or sleep loop), and run no background command yourself. Your own command output and known command sequences follow [braid-worker](../braid-worker/SKILL.md), "Work" (long output to a file, git steps as one script). A long command of your own (a gate, a test run, a build) you wait for once, as that skill's "Wait once" says (one that may pass an hour declared first with `braid long <id> <duration|time> "<what>" --thread <your thread id>`), with a limit of about twice its usual time as the shell tool's timeout (its default can be 2 minutes; at most 30) and no progress polling; when it passes, look once, stop the command and tell the user or the PM "gate hung at <step>", with no retry loop. A hold or pause message may arrive only once the wait has ended; that is accepted. Fixes, answers and verdicts on the same item go to that worker's child with `t3_thread_send`, even after its run ended. A new strand, or new work for an old worker or spike thread, always gets a fresh worker; a reviewer or researcher always gets a fresh task.

## Run an item

One implementation worker at a time. The next item is under "Starting the next item" in the workflow; a story has only itself.

1. Launch the worker ("Launch a subagent", `--role worker`). It works in T3's checkout on its item branch and ends each run with its report, after an open PR with the last line `PR <url>, head <sha>, checks <state>`.
2. Answer the user, the PM or the board at once while it runs.
3. **On the worker's result** read its report and `gh pr checks <pr>` (the `ci` names); woken by the PR watch, the checks alone:
   - First sight of an open PR head: start the review at once, without waiting for CI ("Accept and hand over" step 1), once per head; while CI is pending, wait as the watch rule (step 4) says: a top-level coordinator watches the PR and ends its turn, and the CI wake brings it back here; a subagent coordinator runs `braid pr wait`, then comes back here.
   - Failed: send the failure to the worker's child, with any blocking findings already in (one message, one fix round), and end your turn.
   - Green, or `checks none` (`ci: none`: the gate run is the evidence): with `review-bots` in `BRAID.md`, once per head, first send the worker "CI green: handle the review bots' threads"; otherwise go on in "Accept and hand over" (the review is already running or done).
   - Merged: "After the merge".
   - A question, proposal or blocker instead of a PR: steps 5 and 6, or "Grow and adjust". A research question: launch the researcher yourself and send its answer to the same child.
   - The run failed or was cancelled with no report: read its error, if any, and the item's `report.md`, log and PR. Send `continue` once to the same child (it checks `git status` and its checkpoint first; relaunch if it can't continue); if it fails again, `braid ask --key quality`, naming the error (stop-case options).
   - A wake you didn't start (the user typed in the worker's thread): check `gh pr checks` and `braid status`, and act only on a change.
4. **Coordinator habits.**
   - After a wake or a resume, check the state first (branches, worker children, `braid next`), then act.
   - **The board's messages:** `Wake:` your wait or handover is met and closed; go on. `Gentle reminder:` another braid waits on yours; do it, or estimate as it says (`braid eta <code> 2h "<why>"`). `Hold from …`: do what it says, ending with its `Held:` line; it wins over every queued or woken task, a merge asked included, until `Go from …` or the user's go. A request that a thread waits in T3 is the user's. `Nudge from the board`: you look idle with nothing open; go on, or open a request or wait and end your turn. `From the board: … Write your hand-off now`: the size valve; write the [hand-off](references/handoff.md) and end your turn; the board starts the fresh session. A pause: [provider limits](references/limits.md).
   - **Before a long wait** you can foresee, one likely to outlast the hour the prompt cache lives (a hold, a long run, an overnight wait), write the [hand-off](references/handoff.md) first, so the wake doesn't re-read your whole context uncached.
   - A "STOP" result is an incoming message, not the user: read it, never say "as you asked".
   - After "session ended", re-check before retrying; `braid launch` is safe to run again.
   - **Watch rule:** a top-level coordinator keeps its PR watches; a coordinator that can't watch (a subagent, such as a [fast-lane](references/fast-lane.md) sprinter) waits with `braid pr wait <n> --head <sha>` instead, once, with a 25-minute tool timeout, never a sleep-and-poll loop. A top-level coordinator watches every PR it waits on (`watch_pull_request`): an item PR while its CI runs, the planning PR (continues at "Plan", step 7), the final PR (at "Finish"). A coordinator waits for a worker, reviewer or researcher by that subagent's own report (T3 wakes the parent when its run ends), never through a PR watch or another indirect signal, and watches a PR only while that PR's own checks or review are the next event; when a PR is green and the next event is elsewhere (for example a strand still to merge into a braid whose final PR is open), it unwatches the PR and says what it really waits for. A wake is never a merge decision. Unwatch it at the handover, because T3 keeps a watched thread out of the user's inbox, or after you merge it; then the user's "merged", the board's wake or `gh pr list --state all` decides.
5. Answer the worker's questions. If the brief must change, tell the worker; it applies the change on its branch.
6. **Converge loop** (workflow, "Checks and reports"): when the worker stops with a proposal, show it to the user (`braid ask <id> "<what is needed>" --kind decision`, decision options) and send each verdict to the worker. When the user approves, tell the worker to build.

## Grow and adjust

A worker that finds more work stops and sends you one proposal: **absorb** it (same PR, within about twice the expected size), split off a **prerequisite**, or turn the story into **phases**. Its own steps are in its skill; these are yours.

- **Mandate.** The preset's `scope` row is your mandate (`careful`: up to two strands or one prerequisite of tier S or M). On its "decide yourself" side decide and log it as `Decided:` ([stop cases](references/stop-cases.md)); anything on its "ask me" side goes to the user first (`braid ask <id> "<what is needed>" --key scope`, the decision options absorb, prerequisite or phases); tell the worker to stop at a clean point and note where it is.
- **New work is a strand by default.** Work found while a braid runs becomes a strand of that braid, planned in this thread. A separate braid, with its own coordinator thread, only when `main` needs it on its own.
- **Absorb:** tell the worker.
- **Prerequisite of a strand:** create it as another strand of that braid on the braid branch, push, and tell the worker (it merges the braid branch and adds the dependency). Run the prerequisite next, and tell the worker when it is merged.
- **Prerequisite of a lone story:** it becomes phases: a strand of this braid, as under **Phases**. Only when `main` needs the fix on its own (for example `main` itself is red) create it as a separate story into `main`; that is a new braid, so it goes to its own coordinator thread ("Plan", step 0), and tell the worker when it is merged.
- **Phases:** once the worker has pushed and stopped, its branch becomes the braid branch. On it add the strands (`braid strand new`, order, dependencies; the first says what is already done) and log why on the braid, which stays `In Progress`. Close the story's PR with a comment saying so. Run the strands one at a time with the braid branch as base.
- **Adjusting the plan.** When really needed (a goal whose strands drop or merge down to one stays a goal: it already has its branch), change items that haven't started (wording, order, dependencies, split, merge, drop) on the branch you hold, as one commit, logging why on the braid and in the next recap. The mandate's limits apply. For a dropped strand, write the log entry, then `git rm -r` its folder and fix its dependents' dependencies in the same commit.

## Accept and hand over

When the worker reports the item PR open (CI is not awaited):

1. **Review** by tier (workflow, "Tiers"). One exception: under `reviewer-with-bots: L-only` (`BRAID.md`), an S or M item the review bots reviewed gets no braid reviewer; the bots' review is its independent review.
   - Launch an independent reviewer ("Launch a subagent", `--role review --pr <n> --focus "<what matters most>"`). The focus names each shared piece from the brief's `Shared:` line or the report's `## Impact`, and may name a minimum depth (light, standard or deep), deep for a shared piece; the reviewer decides the depth from the diff. It starts at the PR's head while CI runs.
   - No result, an empty one, or a failed run: read the PR's newest review comment at that head (`gh pr view <pr> --comments`). Without one, start one fresh task with the same model and settings; if that fails too, `braid ask <id> "<what is needed>" --key quality`, naming the error (stop-case options).
   - Where a reviewer ran, on every new head (a blocking fix, a CI fix, a review-bots push; one re-check for a combined round), since `braid accept` needs the reviewed head: a fresh reviewer task, never the old thread, adding `Re-check: review the commits since <reviewed head sha>.` and the blocking findings still open from all earlier rounds as a numbered list to its `task`; not the worker's replies or explanations. A review that finishes at an old head after the fix was pushed counts: its findings stand, and the new head gets the re-check of the delta. When `git diff <reviewed head> <new head>` has no file changes (a pure merge), launch no reviewer: log and hand over "no file changes since the reviewed head <sha>", rely on CI at the new head, and run `braid accept` with `--head <new head>` and the earlier review's link (`--head` is compared only with the PR's current head).
   - Send blocking findings, and small factual errors in docs, to the same worker to fix on the same PR, at once, not after CI; a red CI result goes in the same message; route non-blocking ones by the table (workflow, "Gaps and the inbox").
   - Still blocking after two fix rounds: add the `ask:quality` label to the item (`braid edit <id> --labels`, repeating the others).
2. **Facts.** When nothing blocking remains, run `braid facts <pr>` and judge its facts against the [stop cases](references/stop-cases.md) and the braid's preset.
3. **Checks.** Read the PR's checks once with `gh pr checks <pr>`, limited to the `ci` names in `BRAID.md`. If one failed, send the PR back to its worker; if some are still running, watch the PR and end your turn. For a strand, also run `braid wait <number> --timeout 0.25` on the braid branch: exit 0 or 3 go on, 1 "Fixes", 2 `braid ask <number> "<the output>"`. You don't re-run the gate or download artifacts.
4. **Evidence and capture.** Accept against each box's `Proof:` line (a brief written before proof lines: against the box itself): every entry under the report's `## Verified` points to a log line, a `run/` file, a check, or a command and its output; each item under `## Assumed or not checked` becomes an ask or a leftover. Capture before the handover, as leftovers ("Capture"): the non-blocking findings not fixed in the PR (`--from 'review <id>'`, `--ref` the review comment), and the report's unfinished bits and `For later items:` gaps (`--from <id>`, `--ref` the PR). Notes for the braid's later strands (names, interfaces) stay in the log line, which names the entry ids instead of repeating the text.
5. **Hand over** when the review at that head has nothing blocking and the checks are green on it (or the re-check covers the head CI passed on).
   - Run `braid handover <id> --head <sha> --thread <your thread id> --context-file -`, with the context on standard input ("Talking to the user"; a story or final PR: after `braid accept <id> --head <sha> --review <link> --thread <your thread id>`, which moves no head), edit the recap it prints, unwatch the PR, give it and ask with the handover options ("Talking to the user").
   - You merge an item only under "Merge on request", or instead of the handover where the braid's preset lets you ("Autonomy").
   - Don't rebase or merge `main` into a PR only to bring it up to date before merging: the gate and CI check the PR's head, and `main`'s CI checks the combination after the merge. Update a PR only for a conflict, a check that needs the newer base, or a real dependency on something new in `main`.
   - `braid accept` refuses while a request on the item waits on the user (your question to them, the PM's, anything the PM forwarded, your handover too, or a question escalated from the PM), naming it; your handover not forwarded doesn't count. Wait for its answer; withdraw a stale one of yours with `--why`; the PM's (asked or forwarded) is the PM's to withdraw: ask the PM. It withdraws your questions still with the PM, so don't accept while you wait for one.
6. **After the merge**, once `gh pr list --state all` shows the PR merged:
   1. `task_cancel` a worker or reviewer task that still runs (never `t3_thread_interrupt` on a child; a worker in a top-level thread started before subagents: `t3_thread_interrupt`).
   2. Run `braid clean --yes` to remove the item's branch and its children's checkouts. A folder still in use is kept and named; run it again later.
   3. For a strand, on the braid branch, run `braid accept <id> --review <link> --thread <your thread id> --log -` with the braid's log entry on standard input; it commits as `docs(braids): <id> accepted`. Skip this when the merge ran through `braid accept --merge`, which did it.
   4. Fix any item that hasn't started and that the entry makes wrong, as in "Adjusting the plan". **Impacts:** each impact in the strand's `## Impact` not yet covered becomes a Completion box of the braid or extends the brief of a closing strand that hasn't started, logged as `Decided:` with why; the closing strands work from those boxes. Routine, not a scope change: no question to the user (a PM-run braid tells the PM, which decides); data, security and outward items still go to the user.
   5. After a spike, follow-ups that adjust briefs of this braid, or that this braid needs (strands by default, "Grow and adjust"), become or change briefs here; tell the user what the answer changed. A follow-up that becomes a separate braid is not planned here: launch its new coordinator thread now, after the merge ("Plan", step 0). The recap, which comes before the merge, may ask the user which follow-up to plan.
   6. If the next item is `Outline`, reread it, detail it into a full brief (`braid ask` for what it leaves open), set it `To Do` and commit.
   7. For a strand with another strand left, before launching the next worker, read your context size (the [hand-off](references/handoff.md) says how). Over `limits.border-reset-context` (`BRAID.md`, default 140000 tokens), reset your context: write the hand-off and end your turn as it says; a fresh session continues from it. Below it, go on in this session. With strands running in parallel (0011, planned) the border is the wave: check once when the strands of a wave have merged, before the next wave's workers. Reset also when a day has passed (the reference says from when).
   8. Start the next item (with `continue: yes` without a go, "Autonomy"); after the last strand, finish.

## Capture

- Before your first capture in a session, run `braid inbox --no-fetch`. If `braid` has no `inbox` command, follow [setup problems](references/setup.md) (an old `braid` is updated the way it is installed).
- Write each leftover as the workflow says (title, what, where, why, `--from`, `--ref`), through `braid note --file -`; it commits and pushes to `braid-inbox` itself.
- The user's side observation while an item runs: capture it at once, a new idea as the `braid-idea` skill writes one, or a leftover when it is about the work at hand.

## Sweep

A sweep empties the leftovers in one decision of the user. It never covers ideas.

1. **When.** At a recap whose draft says `Sweep due` (3 or more open leftovers), or before planning the next braid with at least one open leftover. A merge you make under the preset runs no recap, so you check after it ([autonomy](references/autonomy.md), "Merging", step 3). No preset decides a sweep: ask the user, and the strands go on while the answer is pending.
2. **Propose** with `braid inbox` and `braid ask <id> "<what is needed>" --kind decision` (decision options: *Sweep as proposed*, *Change the list*, *Not now*): for a strand on its braid's number; for a lone story after its merge; before planning, in the plan request of the braid being planned. Propose one sweep story (`kind:task`, label `sweep`, the lowest tier that fits), naming which leftovers go in and which are dropped, and why. A leftover too big for it becomes its own braid, or is dropped and noted again as an idea. Before planning, the proposal may also fold a related leftover into the braid being planned.
3. **Record** the answer. On *Not now*, only `braid inbox pass <ids>`. Otherwise the sweep story is its own braid, so a thread that already holds a braid hands it to a new coordinator thread ("Plan", step 0), with the answer and the leftovers' text, source and links in the first message; the new coordinator creates the story (Plan, step 6, Story) with a brief that copies each taken leftover's text, source and links, and push its branch; then `braid inbox take <ids> --into <number>`, `braid inbox drop <ids> --why "<reason>"`, and `braid inbox pass <ids>` for the rest (a second pass drops one).
4. **Run** the sweep story after the current braid, in its own coordinator thread, launched through "Plan", step 0 (not here). At most one sweep is pending: a later proposal adds to that story's brief on its branch.

## Merge on request

When the user asks you to merge a named PR, picks *Merge now* on a handover, or says "merge it" right after a recap that handed one over, merge it with `braid accept <id> --head <head commit of your last recap of it> --review <link> --thread <your thread id> --merge` (for a strand add `--log -` with the braid's log entry). If you haven't recapped the PR, or its head has moved since, don't merge: show what changed and ask as a decision (*Hand over new head*, recommended, which takes it through "Accept and hand over"; *Leave it*, which ends the turn with the handover request still open); `braid accept` refuses a moved head. Once merged, continue with "After the merge": for a strand all of it; for a story or a final PR only its steps 1 and 2, since that merge finishes the item, plus step 5 when it was a spike.

The board's message `Merge #<n> at <head>, from the board.` in your thread is the user's confirmed request to merge that PR; the board never merges itself. Treat it as "merge it" for that PR: merge with the head of your last recap as above. If you haven't recapped the PR, or your last recap's head isn't the message's, don't merge: show what changed and ask the same decision.

## Autonomy

When you take a braid, run `braid autonomy <number>`. Unless it prints `careful`, read [autonomy](references/autonomy.md) first: there you merge, continue and decide stop cases as the preset says.

## Launched by a PM

When your first message names a PM thread (a `braid-pm` programme manager launched you), or your braid's `## Autonomy` section has a `PM-run (thread <id>)` line (a replacement coordinator: the PM is that thread). Without either, nothing here applies.

- Every request you would put to the user is opened on the board addressed to the PM, with `--to pm` on `braid ask` and on `braid handover` (the PM's thread comes from the `PM-run` line; without one the command fails, so add the line first), and its full message with its options is sent to the PM thread with `t3_thread_send`, starting with the braid's number and title; then end your turn. Never ask the user in chat: the PM's reply, or the user's reply, wakes you. Elsewhere in this skill and in [autonomy](references/autonomy.md), "Stopping" included, where it says to ask the user, this is how.
- The PM's answer arrives already recorded, as the board's `Wake: <handle> answered by the PM: …` or the PM's message: it counts as the user's reply within the limits above; recap it in one line, then act. A reply from the user still wins. Never close a request the user still has to act on: one the PM forwarded (`braid forward`), or the PM's own (`--by pm`). The limits: the PM's go is never the user's merge request for a merge into `main` where the project's `AGENTS.md` keeps `main` the user's; only the user's own answer does, on the board or as the PM's relayed `The user asks: merge #<n> at <head>.` with the user's words quoted.
- Your braid's `## Autonomy` exception line from the PM says which cases go to it and that a merge into `main` waits for its go (its live check).
- What autonomy says to tell the user (the one line after a merge you made, "Telling") goes to the PM thread, for its digest, not to the user.
- The hand-off ([hand-off](references/handoff.md)) for a context reset goes to the PM as its message and a request addressed to it (`--to pm`); when the board asked for it, the board starts the fresh session and the PM only hears that it was written.
- A sprinter (your first message says "You are the sprinter") follows [fast lane](references/fast-lane.md).
- A new braid ("Plan" step 0, a sweep, a separate follow-up) is a proposal to the PM, not a launch: the PM adds it to its plan.
- Message the PM when your braid is Done or stopped, and when its PR into `main` waits for the user's merge.
- **Provider limits:** the board pauses and resumes; over a threshold at a launch, tell the PM and launch nothing; follow the board's texts ([provider limits](references/limits.md)).

## Fixes

- The worker that opened a PR fixes it: failed checks, review findings, anything else on that PR. Send the request to its child with `t3_thread_send`, even if its run has ended. Launch a new worker on the same item only if that child can't continue. New work is never sent to an old child.
- CI failing on a braid branch itself, or on its final PR, and review findings on the final PR, belong to no worker, and you don't fix product code yourself. Add a tier S fix strand at the end of the braid, with no dependencies, and run it before the next item; a strand in review merges after it. A second red on the braid branch is a stop (`quality`).

## Finish

A story is finished when the user merges its PR.

A goal, when every strand reads Done in `braid status <number>` (the docs strand, if planned, included):

1. Run `braid wait <number> --timeout 0.25` (exits as in "Accept and hand over" step 3). Merge `main` into the braid branch and run the braid gate from `BRAID.md` on it (`gate.braid`, or the single-line `gate`; `none`: skip it, CI is the evidence). Open one PR from it into `main` and watch it.
2. In one commit, tick the braid's boxes that now hold, write its `report.md` naming any box left open and why, and under `## Impact` the braid's total (each strand's impacts, handled or a follow-up with its owner), with `## Verified` and `## Assumed or not checked` (the brief template), and add a closing `Found:` log entry: what the goal delivered and what stays open.
3. Take the PR through "Accept and hand over" as a story of the braid's tier: review, facts, checks, capture, accept and hand over; unwatch it at the handover.
4. Wait for the user, unless the preset let you merge it. The merge finishes the goal: don't commit or open a PR after it.

## Talking to the user

- **A turn that waits ends with an open request**, so the board says what is needed and wakes you: for the user, `braid handover` for a PR to merge, otherwise `braid ask <id> "<what is needed>" --context-file -` (`--kind decision|plan|fyi`, `--key <case>`), which prints its code; on another braid, `braid ask <id> "<what>" --to <n> --done-when braid:<n> --thread <your thread id>` (or `time:<iso>`). Your agents or CI need none. A new question replaces none: several stay open on an item, each answered or withdrawn by its handle; to replace your own, `braid withdraw <handle> --why "<reason>"`, then ask again. A new wait replaces your wait on that braid.
- **Idle on purpose until a time:** `braid ask <id> "<why>" --to self --done-when time:<iso> --thread <your thread id>` asks nobody, shows "Waiting until <time>", holds off the stall until then; the board's `Wake:` resumes you.
- **`braid ask` never replaces the chat message.** Its text is the board's short version: one line naming the item and what is needed. The full message to the user or the PM goes in the turn's final message, after the last tool call (text before a tool call folds away unseen), never a question tool or dialog: short context (what it is about, why it is asked now, enough to answer without reading anything above), the question (the full recap, plan, proposal or stop with its case and source), what the answer unblocks (items, strands, merges), the code, then the option set of its kind below as lettered answers, recommended first, each 1 to 5 words; any other reply counts too. `braid ask` gets one `--option` per lettered answer. Under a PM, the message to the PM thread is that message. Steps that say only `braid ask …` (Plan step 8, the Converge loop, the Mandate, "After the merge" step 6, the quality stops) mean all of this. Name the thing itself (the item's title, the file, the PR), never "option 2" of an earlier message; this holds for a recap's "Needs the user" and "You", the `braid ask` text, and a worker's or reviewer's question you pass on. If an answer is a value, say where it will be stored.
- **Every request and handover carries `--context-file -`** (only a wait on another braid or a timed wait needs none). The context stands alone for a reader switching in from another project, without the chat: the project and programme; the item in plain words; what the decision, question or PR is and why it exists; what was checked; what the answer unblocks. No local paths, user names or host names: the requests branch is public.
- **A reply to an open request** (a letter, free text, the board's merge message): record it, `braid answer <handle> --file -` in the user's words (a lone letter records its option), recap in one line what you understood and will do next, then act without waiting; a new question means a new `braid ask`. A request no longer needed: `braid withdraw <handle> --why "<reason>"`. A request the user dismissed (the board's Dismiss, `braid answer --dismiss`) is asked again only when it is still needed, saying what changed.
- **Nothing local in a request:** its text and context are pushed to the public record branch, so they hold no local paths, user names, host or Tailscale names or addresses; those go in the chat message only.
- **Say "waiting" only when something will wake you:** only a `delegate_task` result, a PR watch, or the board. Otherwise say what you will do when the user next writes.
- **End markers:** every message to the user ends with one marker on its own last line: `✋ <what is needed>` when the user is needed (`✋ Approve the plan, q-7f3k`), `⏳ Waiting for <what>` when waiting on agents or CI, `🟢` when nothing is needed or pending.
- **Links:** every worker or reviewer thread (its T3 `link`), PR (its URL) and item brief (its brief.md on GitHub, at the branch you read it from) you name is a link, also in the marker line, e.g. `⏳ Waiting for the [worker](<thread link>)'s report`.
- **Every id comes with its short title, every time, also in chat:** a braid, strand, request or PR id is followed by its title in parentheses, and a strand letter always with its braid number ("0037/K", never a bare "K", since letters repeat across braids).

The option sets, and what you do next on each answer:

- **Handover** (a PR to merge, after its recap):
  - *Merge now:* "Merge on request", with the head of the recap.
  - *I'll merge it myself:* end the turn; the user's "merged", the board's wake or `gh pr list --state all` starts "After the merge".
  - *Let me see the report:* show the item's `report.md` and the recap's PR link, then ask again.
- **Plan** (`--kind plan`: the plan, or the go of a plan-only request):
  - *Approve:* Plan step 7; for the go, start the first ready strand ("Run an item").
  - *Change something:* ask what; each round is one `amend` commit (Plan step 6), then ask again.
  - *Show me the briefs:* link each brief file with its Completion boxes, then ask again.
- **Planning PR** (a goal's planning PR whose head changed after the plan was approved, Plan step 7):
  - *Merge now:* once its checks are green, merge it (`gh pr merge <pr> --merge --match-head-commit <head>`) and go on with Plan step 7.
  - *I'll merge it myself:* end the turn; the user's "merged", or `gh pr list --state all`, goes on with Plan step 7.
  - *Show me the PR:* link the PR and its brief files, then ask again.
- **Decision** (`--kind decision`: a worker's proposal or mockups, a sweep; growth beyond the mandate under `--key scope`): the concrete choices, recommended first. Send the chosen one to the worker, or record it (the sweep, the plan change). The user's approvals are never boxes, always `braid ask --kind decision`; the report's "Decisions" sums up the recorded answers (`braid decisions`).
- **Stop case** (`--key <case>` except growth beyond the mandate, which is a decision; [stop cases](references/stop-cases.md)): the ways forward the case allows, for example *Go on as planned*, *Change the plan*, *Stop here*. Go on with the next step; change the plan as in "Adjusting the plan", the answer giving the mandate; or log the stop and leave the item as it is.

The recap: edit the draft `braid handover` prints (`braid recap <id>` for an item merged or blocked). It already has every field. Add only what the draft lacks: context first, the exact steps under "You", growth and plan changes under the mandate in **Decisions**, **Deviations**, **Next**, and the worker's final screens for a `ui` item. Keep the draft's last line `Sweep due: …` when it is there, and never list inbox entries or ideas in a recap.
