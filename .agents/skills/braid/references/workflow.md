# Braid workflow

How work is organized in a project that uses braid: what an item is, who writes where, when an item is Done, where gaps go, which branches and PRs each case has, the tiers and who merges. Project values (gate, main branch, models) come from `BRAID.md`; this file never overrides them.

## Items are braids

- An item is a braid of any size, kept in `braids/<number>-<slug>/`. A **story** is a braid with no strands: one set of work, one worker, one PR into `main` (a plan with exactly one strand is a story). A **goal** is a braid with two or more strands (`0012/A`, `0012/B`), one PR each, each sized like a normal developer's PR (a coherent change, up to about a day, split only at a real boundary); a story that grows gets strands, its phases. The braid carries the goal, scope and decisions; strands carry the work.
- The braid's log has one entry per merged strand ([format](../assets/brief.md#work-on-it)); workers and a resuming coordinator read it.
- Kinds: **story** (a usable outcome, one PR), **task** (technical support work), **spike** (a time-boxed question; the answer, evidence and proposed follow-ups are its report, and the coordinator turns the follow-ups into briefs).
- Stored statuses are `Backlog` (an idea or an outline), `Planned` (plan approved, not started), `Working` (started), `Done` (its PR merged) and `Dropped` (dropped with a why). Older briefs' `Outline`, `To Do` and `In Progress` read as `Backlog`, `Planned` and `Working`. Queued and Held are lanes, not stored statuses. A status changes only through `braid edit <id> --status`, `braid backlog <id>` or `braid drop <id> --why "<reason>"` (`--undo`: back to Backlog), which keep the record on `braid-records` in step; a move made away from the brief's branch is recorded at once and the brief catches up at its branch's next commit (`braid check` names one behind). There is no `In Review`: an open PR is in review. Blocked means a dependency isn't Done (a dropped dependency blocks too: drop the dependant or change its dependencies), or the log says what it waits for.
- A `Backlog` item holds only the goal, what works at the end, strand titles and open questions. It is never started as it is: the coordinator details it into a full brief and sets it `Planned` when its turn comes.
- Run order is `order`, then dependencies.
- Docs: `docs.update` in `BRAID.md` decides who keeps the project's docs true, with the docs Completion box and a last **docs strand** in every goal that updates them as a whole (it doesn't count toward the two strands: one work strand is a story whose brief carries the docs box): `strand` (every item's PR), `braid` (the default: a story's PR and the docs strand), `both`, or `on-demand` (neither). Details: the skill, "Plan" step 5.
- A dropped strand gets a log entry on its braid saying why, and its folder is removed; its letter is never reused. Strand letters run `A` to `Z`, then `AA` to `ZZ` (shorter first, then alphabetical); each strand takes the letter after the highest one taken, and `braid strand new` refuses after `ZZ`.

## One writer per branch

Each branch has one writer, and its copy of a brief is the truth on that branch.

- The **coordinator** holds `plan/<slug>`, then the braid branch, and a new story's branch only until the worker is launched; for a lone story it holds no branch after launch. Only it creates and restructures items, on a branch it holds; a worker proposes them. It works in its own worktree, on the branch it holds, and never commits in the user's checkout.
- The **worker** holds its item's branch and owns that item's folder on it: the plan before coding, log entries, its Completion boxes and `report.md`. It never accepts and makes no commit after CI is green.
- The coordinator never commits to a branch a worker holds.
- A change to a running item's brief goes to the worker as a message; the worker applies it, and merges the braid branch first if the change needs something the coordinator added there.
- A goal's braid item is the coordinator's from the start: `Planned` after the planning merge, `Working` in the commit that starts its first strand.
- **Acceptance** is the coordinator's, once, after a non-blocking review and green CI on the head, or on a newer one that needs no re-check ([the skill](../SKILL.md), "Accept and hand over" step 1): `braid accept <id>` checks the PR (base, `--head`, `ci` checks, mergeable, Completion boxes ticked, `report.md`, no running worker; a refusal names the condition and changes nothing) and records head, review link and thread on the record branch, never on the PR's branch. A strand's acceptance, after its merge, also commits the braid's log entry on the braid branch.
- **Done** is read from the merged PR: a strand's into the braid branch, a story's or the final PR into `main`. So a brief changes on `main` only by merging a PR.
- The exceptions are `braid-inbox` and the record `braid-records` (requests, `braid start` and `braid accept`): only braid commands write them, each as one commit pushed at once, from any thread or worktree. Nobody commits to them by hand.

## Gaps and the inbox

A gap found during an item is routed by this table, without asking the user. The inbox holds two kinds of entry: **leftovers** (gaps no PR fixed) and **ideas** (the user's thoughts for later).

| Found when | Goes to |
| --- | --- |
| Blocking | the same PR |
| Anything else: non-blocking findings, small errors in docs or reports, unfinished bits, `For later items:` gaps | a leftover ([the skill](../SKILL.md), "Accept and hand over" step 1) |
| The user's side observation while an item runs | an idea if it is new, a leftover if it is about the work at hand |

A leftover is read later by an agent who never saw the item. Write a title line, then two to five lines: what is wrong or missing, where (files, functions), and why it matters. Always give `--from`, and `--ref` with the review comment or PR link when there is one. Never a bare pointer such as "see the report".

```sh
'Retry the fetch in braid start

startCommand (src/commands/start.ts) gives up on the first network error, so a flaky
connection fails the whole start. One retry with a short wait would cover it.' | braid note --from 'review 0008/B' --ref <comment url> --file -
```

Ideas are written as the `braid-idea` skill describes. They never expire and are never proposed for review; only the user drops one or asks for it to become braids. Leftovers are emptied in batches by a sweep (the skill, "Sweep").

## Branches per case

| Case | Branches | PRs | Briefs |
| --- | --- | --- | --- |
| Story | `braid/<number>-<slug>` from `main` | one into `main` | created on the new branch before launch |
| Planned goal | `plan/<slug>` and the braid branch `braid/<number>-<slug>`, both from `main`; each strand `braid/<number>/<letter>-<slug>` from the braid tip | planning PR into the braid branch (the coordinator merges it under the plan's approval); each strand into it; one final PR into `main` | braid and strands created on `plan/`; `main` gets them with the final PR |
| Grown story | the story's branch becomes the braid branch | the story PR is closed; strand PRs into the braid branch; one final PR into `main` | strands added on the braid branch; the braid stays Working and from here follows the planned goal |

Merge `main` into a braid branch before the next strand and before the final PR. Never rebase or force-push shared branches. Every commit uses Conventional Commits.

The user looks at the work with `braid board` from their own checkout of `main`. It reads each item from its own branch. Its five lanes say how far the work is. What waits for the user (a question, a PR to merge, an alarm no agent acted on) is in its Questions panel and a mark on the card; it moves no card:

| Lane | What is in it | Moves on |
| --- | --- | --- |
| Working | started items running or waiting on purpose (`braid wait --for <braid>` or `--until`, `braid ask --to pm`, `braid ci`); a slot each | its agents |
| Queued | a programme's line, Planned or started (`braid queue`, `braid wait --for pm`), numbered; no slot | the PM's go, in order, as slots free; with `braid pace on` also a free place, started braids first |
| Held | a hold (`braid hold`) or a usage limit; no slot | `braid release` or the limit's reset; back where it was, a started braid to its line |
| Not started | Planned on top, Backlog below | the user (Queue, To backlog, Drop) or, outside a programme, the coordinator's start |
| Done | merged, and dropped items (a filter) | nothing |

## Starting the next item

Goal: `braid next <number>` names the next ready strand or says why none is. One whose PR was closed unmerged follows [resuming](resuming.md). `braid launch <id> --role worker` then makes its branch and prints the launch. Story: there is no next item.

## Tiers

Every item has one `tier:` label; pick the lowest that fits. The tier decides the review, not who merges. The review starts when the PR opens, alongside CI; acceptance needs both, on the same head.

| Tier | Typical work | Review |
| --- | --- | --- |
| S | Small script, doc, config, or contained fix | Independent reviewer, light unless its triage finds more |
| M | Normal feature | Independent reviewer comments on the PR; a fresh one re-checks when [the skill](../SKILL.md) says ("Accept and hand over" step 1) |
| S `sprinter` | A diagnosed fix (cause known, named files, one PR, no user decision), run by the PM's [fast lane](fast-lane.md) | A sprinter subagent runs the worker and a reviewer subagent, at most 2 fix rounds, and tells the PM ready to merge |
| L | Persistent data formats, crash or recovery behavior, release or publishing, security, any change to agent instructions (skills, `AGENTS.md`, `CLAUDE.md`, `BRAID.md`) | Independent reviewer, re-checks as for M; the brief lists failure modes and required regression tests |

## Who merges

The user merges, whatever the tier. The coordinator merges in three cases only:

- the user explicitly asks it to merge a PR ("Merge on request" in the skill); this may be any PR, including a story or the final PR into `main`;
- the planning PR of a goal whose plan the user approved: the approval covers its merge into the braid branch, once its checks are green and pinned to the approved commit; a PR holding anything else goes back to the user;
- the braid's [autonomy preset](autonomy.md) lets it: `merge: strands` its strand PRs into the braid branch, `merge: all` also a story's or the final PR into `main`.

## Checks and reports

- The gate from `BRAID.md` passes before every PR: its `worker` command before any PR a worker opens, its `braid` command before a braid branch's PR into `main` (`none`: CI is the evidence); the single-line `gate` is both. CI on every PR is waited on before review findings go back and before any merge. CI evidence is `gh pr checks` green on the PR's latest commit, limited to the `ci` names if listed; a required check that never reports isn't green. The worker ends its run at an open PR; the coordinator starts the review at once, at that head, while CI runs, watches the PR while its CI runs and sends a red result back to the worker, together with any blocking findings. A coordinator that can't watch a PR (a subagent, such as a fast-lane sprinter) waits once with `braid pr wait <n> --head <sha>`, never a sleep-and-poll loop; a worker waits for CI only when its coordinator asks. With `ci: none` the gate run is the evidence.
- The PR description says what changed, why, how it was checked and what is open. The worker's `report.md`, its final chat report and the coordinator's recap say the same. `report.md` keeps measured and unmeasured claims apart under `## Verified` and `## Assumed or not checked`.
- **Logs.** Every role's log follows the worker's rule (braid-worker, "The log"): labelled entries, one event each, nothing routine. The coordinator logs holds, resumes and relayed messages as one line each, and never pastes standing rules, ids or addresses. The one exception is the fixed-format merge entry of a strand's `braid accept` (the brief template, "Work on it").
- **Converge loop.** A `ui` item, or one whose brief says the user chooses the shape (design, names, wording), starts with a proposal on realistic test data, and the worker stops. Each verdict of the user goes into the item's log at once; rounds repeat until the user approves; only then is it built.

## Failure modes

| What happened | What to do |
| --- | --- |
| A brief is edited on two branches | Only the owning branch edits a brief. Merge the other branch in, keep both sides' sections, the more advanced status and the union of dependencies; log files never conflict. Run `braid check`. |
| Branch protection refuses a merge | Never `--admin` or another bypass. `braid ask` and wait for the user. |
| `braid edit --dep` says an id doesn't exist | Lookups read only the current checkout. Create the prerequisite on the branch where the dependency must resolve, or merge the branch that has it. |
| A worktree folder can't be deleted | On Windows T3 holds a finished child's checkout for a while after its result. `braid clean <id> --yes` keeps it ("still in use"); run it again once the session has ended. |
| A worker's run ends without a PR, or fails; its PR's CI is red | The skill, "Run an item" step 3. |
| A reviewer task returns nothing, an empty result or a failure | The PR's review comment at that head is the record; without one, one fresh task, then `braid ask`. The skill, "Accept and hand over" step 1. |
| A worker proposes growth beyond the mandate | The skill, "Grow and adjust". |
| CI is red on a braid branch or a final PR | The skill, "Fixes". |
| A PR's head moved after its recap or review | The skill, "Merge on request"; under a preset, [autonomy](autonomy.md). |
| `braid launch --role worker` exits 4 (`no free place on …`) | Not an error, not a hold: no retry; [limits](limits.md), "No free place". |
| A provider crosses its usage threshold | [Provider limits](limits.md): the board pauses that provider's agents at a clean point and resumes them; you follow its messages. |
