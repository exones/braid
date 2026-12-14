---
id: '0139'
title: "Skills diet 2: the CLI enforces, the skill names it"
status: Outline
labels: ["kind:goal"]
dependencies: ['0132', '0134']
related: ['0003', '0132', '0135', '0136', '0137', '0138']
delivery: epic
---

## Goal

The braid skills say the same process in about half the words, so every coordinator, worker, reviewer and PM reads less on every call and follows the rules more reliably. The process itself stays: planning a goal as braids, separate coordinator, worker and reviewer threads, the PM, usage-limit pauses, hand-offs, the board, the evidence rules. What goes is the text that restates what a `braid` command already checks, rules repeated across files, and rare past incidents kept inline in the main steps. Along the way, borrow what a lighter public skill set does better (below).

A user can try it: run any braid with the new skills and see the same behaviour, with a coordinator that reads roughly half as much before it starts; 0132's metrics show the change in effective usage per role.

## Why now

- The user asked on 2026-12-05 for an outside comparison: "Do we overcomplicate things? Are we good? Can we do better? What to borrow? Are we off in our model with CLI?" An Opus 5.5 high-effort subagent compared our skills with the ten skills in the public repository t3dotgg/tstack (by the author of T3 Code, the host we run in). Its findings are below; the user chose to make this outline from them (windy-piano-9fuz, A, 2026-12-05).
- 0003 (Skills diet: shorter braid skills, one place per rule) was done early on; the skills have grown back since. The programme-wide rule from 2026-11-22 ("don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests") asks each braid to leave the skills no longer than it found them; it doesn't trim what is there, and it hasn't held.
- First measurements from 0132's tracing (2026-12-05, `braid stats --by role --since 7d`, effective tokens weighted by price): coordinator 35%, worker 30%, PM 15%, unknown 11%, reviewer 8%, all else 2%, of 1.97G. Coordinators cost more than workers; a large part of a coordinator's cost is re-reading its context, of which its skills are a fixed share. (inferred: how much of that share the skill text is; 0132's Thread trace can measure it.)

## The comparison (subagent report, 2026-12-05, summarised; [measured] = counted or read, [inferred] = judgment)

**What tstack is.** Ten short skills, each started by a phrase the user says ("full send", "council", "babysit", "catch up"); 6,024 words in all, about 600 each, the largest 993 [measured]. They trust the model's judgment: principles, few procedures ("Decide everything else yourself with sensible defaults, and list those decisions"; "Prefer the fix that deletes or narrows code"; "Separate observed facts from judgment") [measured]. Skills call each other by name (full-send runs sol-loop, then file-pr, then babysit-pr) [measured]. GitHub is the only record: no state files; results go in the PR description and comments [measured]. Code only where models are bad, i.e. waiting for CI and review bots (a 556-line Python script, Unix-only as written) [measured]. Permissions are spelled out inside the skill (what the agent may do without asking for this one task) [measured].

**What only braid covers** [measured]: planning a goal as items with dependencies; separate coordinator, worker, reviewer, researcher threads; a PM answering for the user with the cost-of-reversing test; autonomy presets and stop cases; pausing before provider limits; context resets with hand-offs; the inbox and sweeps; the board and phone pushes; measured-versus-assumed evidence in every report; the experimenter's rules; the PM's live check.

**What only tstack covers** [measured; our skills searched for each]:
- Deciding whether old work should still exist: catch-up picks DROP or CONTINUE; modernize picks MODERNIZE, REWORK or CLOSE and checks conceptual conflicts with `git range-diff`. Our resuming only rebuilds state.
- Pushing back on review bloat: a rare case or a bare "add a test" "is a nit, whatever label it came with"; "Never add tests to satisfy a nit"; a temporary proof test deleted after use, recorded as "Tests kept: none". Our reviewer lists scope creep as a focus but has no rule for declining.
- PR descriptions that lead with the problem, with BAD and GOOD examples.
- Review by three providers with scores (council).
- A label on every agent-written GitHub comment naming the model and for whom.
- Keeping credit for original authors when taking over a PR.
- A REST fallback when GitHub's GraphQL rate limit runs out (our CLI has none outside the board).
- Refusing to merge a PR behind main when new base commits touch its files; braid chose the opposite on purpose (D0127.1), and keeps it.

**Size** [measured]: all braid skill files 28,779 words, 4.8 times tstack; `braid/SKILL.md` alone 7,808, more than all of tstack. A coordinator reads its skill plus four references (workflow, brief template, stop cases, limits) before acting: 12,462 words; tstack's whole autonomous ship-a-PR path is 3,597. Our lines average 33 words, up to 232 in one line of `braid/SKILL.md`; tstack wraps at about 8.

**Where our weight costs more than it buys**:
- `braid` "Talking to the user" (1,152 words) repeats itself: "No local paths, user names or host names" and again "Nothing local in a request"; `braid-pm` "Answering coordinators" says it a third time [measured].
- `braid` "Accept and hand over" (1,182) and "Plan" (1,635): rare cases inline with the main steps (a merge with no file changes, a review ending on an old commit, CI on planning PRs, step 0's launch mechanics) [measured length; that they are fossilised incidents is inferred].
- Rules the CLI enforces, restated in prose: `workflow.md` lists what `braid accept` checks; `autonomy.md` "Merging" lists seven conditions, then says the command checks four of them again [measured].
- `braid-worker` "Work" (1,970): about half is cost and host housekeeping every worker reads every run [measured; the share inferred].
- `handoff.md` "Your context size": how to find your own entry in `braid usage --json` by a percent-encoded thread id; a job for a CLI flag [measured].
- The same rule in many files: "don't poll" in 7 skill files; "never --admin" in workflow and autonomy [measured].

**Where the weight is justified** [inferred]: the stop-cases table (503 words, does a lot); the PM's cost-of-reversal test; one writer per branch and the multi-thread messaging rules; provider limits and context resets; measured-versus-assumed evidence.

**Is the CLI model wrong?** No [inferred]. For: work that runs for days needs state outliving a chat; code can refuse (`braid accept` won't merge a wrong head, red CI, unticked boxes or a running worker); code is tested (170 test files, measured); the board, pauses and pushes need a process; even tstack wrote code exactly where models fail. Against: every flag leaks into the skill text (`--thread`, `--context-file -`, `--to pm`, `--done-when`); rules live in code and prose and can drift; our skills need the CLI, a BRAID.md and T3, while tstack's run with only `gh` and Python. Judgment: the mistake is doing it halfway. **If a command enforces it, the skill names the command, not its conditions**, and commands print the next step themselves (`braid launch` already prints a `next` field). Estimated 25 to 35% shorter coordinator skill from that alone [inferred].

**Verdict** (the subagent's words, shortened): braid does far more than tstack, and most of its weight buys something tstack never attempts; state and enforcement in the CLI are sound for that job; the waste is in the text; borrow tstack's push-back on review bloat, its "is this still worth doing?" step and its plain style, and the same process fits in roughly half the words.

## What to do (ranked borrow list; for the planning stage to test, not binding)

1. **The CLI enforces, the skill names it.** An editing pass over every braid skill: where a command checks a rule, the skill names the command and drops the conditions; each repeated rule (no polling, nothing local in requests, never `--admin`) stated once in one shared reference that the others point to. Where a skill explains a mechanical lookup (the context-size recipe in `handoff.md`), add a CLI flag instead.
2. **Push back on review bloat.** In the reviewer's blocking bar, the worker's follow-ups and the brief template's `Proof:` guidance: a rare case or a bare "add a test" is a nit; a temporary proof test may be deleted and recorded as "Tests kept: none"; prefer the fix that deletes or narrows code; severity labels on findings (blocker, should, nit), with "stuck after two rounds, the user (or PM) decides".
3. **"Should this still exist?" before resuming stale work.** CONTINUE, REWORK or DROP, with a conceptual-conflict check (`git range-diff`), at the start of `resuming.md` and in the PM's "Resuming" for old plan rows.
4. **Plain style.** Short lines, one rule per line, a BAD/GOOD example instead of a list of conditions; rare cases moved to the failure-modes table. A target of about 4,000 words for `braid/SKILL.md` is realistic [inferred].
5. **Problem-first PR descriptions** with an example (`braid-worker` "Deliver", the recap).
6. **A model-attribution line on agent-written GitHub comments** (our reviewer posts as the user's account).
7. **A REST fallback in `braid pr wait` and `braid facts`** when GraphQL runs out (several agents share one limit) [the risk is inferred].

Related ideas from the inbox that fit the same theme (the planning stage decides which to take in):
- 2026-12-04-p0lt, the user's idea: ceremonies as deterministic commands, the model only on error (after a ~1.5 min of model turns to act on a merge answer whose steps are fixed). The same principle as item 1, applied to whole step sequences (record answer, check head and CI, merge, install, clean, tell the coordinators).
- 2026-12-05-wdej: request names in a coordinator's message should be copied from braid's output (a wrong name broke `braid forward`).
- 2026-12-05-klru and 2026-12-05-c562: cleanup stalls on a worker's untracked `temp/` folder; `braid clean` could sweep finished `plan-*` and `pm-*` worktrees (D0138.1).
- 2026-12-05-36f1: check new Claude Code features against braid.

## How the skills explain the CLI today (the PM's reading, 2026-12-06, for the user)

There is no CLI section in the skills: commands are written into the steps, and `docs/cli.md`, the full manual, is never pointed to; each skill restates what it needs. Lines naming a `braid` command [measured, 2026-12-06]: `braid/SKILL.md` 82, `braid-pm/SKILL.md` 50, `workflow.md` 25, `braid-worker` 14, `autonomy.md` 12. Three patterns are mixed:

1. **The command is the step** (fine). Example: "Accept and hand over" step 5, `braid handover <id> --head <sha> --thread <your thread id> --context-file -`. The prose says when; the command does the work. Even here the flags fill much of the line.
2. **The command, plus prose restating what it checks** (the duplication). `braid accept`'s checks are described in four places: `workflow.md` line 25 (base, reviewed head, `ci` checks, mergeable, boxes ticked, `report.md`, no running worker); `autonomy.md` "Merging" (seven conditions to verify by hand, then "It checks the preset's `merge` and conditions 2, 4, 5 and 7 again"); `braid/SKILL.md` "Accept and hand over" step 5 (what `braid accept` refuses on while a request waits); and the code with `docs/cli.md`. The agent checks by hand what the command checks again, and prose can drift from code.
3. **Prose doing a command's job.** `handoff.md` "Your context size" is a small program in English (run `braid usage --since 2h --top 1000 --json`, match the last `:`-part of your thread id percent-encoded, take the newest `lastAt`, read `contextNow`); a flag (`braid usage --me`) would do it. "After the merge" step 6 is eight manual sub-steps (`task_cancel`, `braid clean --yes`, `braid accept --log -` unless the merge ran through `--merge`, fix stale briefs, outline detailing, context-size check, next item): the user's idea p0lt, one command for the fixed sequence, the model only on an error.

What the diet changes, by example (for the planning stage to test):

| Today | After |
| --- | --- |
| "Merge only when all seven hold: 1 … 7", then "accept checks 2, 4, 5, 7 again" | "Merge with `braid accept --merge`; it refuses and names what is missing. You judge only what it can't: the stop cases and the review's findings." |
| The context-size recipe | `braid usage --me` |
| Eight sub-steps after a merge | one command (for example `braid after-merge <id>`), the model only on its error |

So the skill gets shorter while the rules get stricter: the code enforces, the prose says when to call and what to judge. The planning stage goes through every command this way: list each place a skill restates a command's checks or sequences commands by hand, and decide per place: name the command, extend the command, or keep the prose (a judgment the code can't make).

## Already decided

- The process and its guarantees stay; this is a text and CLI-ergonomics diet, not a redesign. D0127.1 (merging a PR behind main) stays.
- Skill changes are the user's to merge (AGENTS.md).
- Order (the user, fancy-penguin-rucb C, 2026-12-06): after 0132, 0135 and 0134, before 0124.
- The user, 2026-12-14: they want to go through the skills by hand themselves (not immediately). The planning stage fits around that pass (for example tooling, budget and measurement here, the wording edits theirs) and asks them before splitting the work.
- The programme rule of 2026-11-22 applies: no new state file or state kind where an existing one carries it; prefer one CLI call that records and checks over prose rules.

## Questions for the planning stage

- How to prove the diet changed nothing that matters: a trial braid end to end on the new skills (as 0007/E did), and which failure cases to replay.
- How to measure the gain: 0132's Control view (before and after, daily ranges, better/worse/can't decide) on coordinator effective usage and skill bytes read; this is why the braid depends on 0132. Whether the braid-experimenter rules apply.
- Order: the editing pass first (largest gain, lowest risk), or the review-bloat rules first (they change behaviour, so they need the user's view)?
- Which CLI additions are needed so prose can go (a context-size flag, commands printing their next step, a `ceremony` command per p0lt), and whether they fit here or in separate braids.
- How to keep it from growing back. Evidence (idea 2026-12-14-b3ei, Anthropic's multi-agent governance study, 2026-12-09): Claude added a rule in more than 1 in 5 sessions and deleted one in about 1 in 100; a cap or a sunset clause curbed the growth, a review body did not. So prefer a mechanical brake over a review rule: a rule or word budget per skill checked by `braid check` or a test; a new rule names the slip it answers and replaces a rule or carries a review date; a self-observation proposes a CLI refusal or a test before a prose rule.

## Working at the end

- Every braid skill shorter; `braid/SKILL.md` near the target; a coordinator's pre-start reading measured before and after.
- No rule both enforced by a command and restated as its conditions in prose; each shared rule in one place.
- The review-bloat rules, the stale-work step and the PR-description example in the skills.
- A trial braid run on the new skills, with 0132's metrics compared before and after.
