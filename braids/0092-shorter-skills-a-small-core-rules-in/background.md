# 0092 background: what ECC teaches about braid's skills

Collected by the PM of pm/autonomous-dev-machine on 2026-12-01 from an Opus researcher's report. The researcher read a shallow clone of ECC at [4adeee67](https://github.com/affaan-m/ECC/tree/4adeee6732a12d1540f49a4d50a38ce8c97f9a53) (v2.2.3) and ran none of its scripts. Labels: [M] measured, [R] read, [I] inferred. ECC links are permalinks to that commit. braid links point to this repository's skills, measured on main at the time of writing.

The user's question: "which skills could we borrow, or approaches ... understand what we could be missing now (e.g. too long or convoluted skills, or skills that make the work of agents too long) ... would be nice to see the reasoning if the repo contains it, meaning why it's like this."

## ECC in brief

ECC is a Claude Code plugin, now running on 7 harnesses, that bundles agents, skills, commands, rules, hooks and MCP configs for one developer's everyday coding. It calls itself "The agent harness performance optimization system".
- **Licence and products:** MIT, with a paid hosted GitHub App (about $19 per seat per month for private repositories) and an npm security scanner.
- **Size** [M]:
  - 328 skills: median 1,041 words, p90 2,278, max 6,379;
  - 72 agents: median 781 words;
  - 99 commands;
  - 122 rule files;
  - one `hooks.json` driving about 60 hook scripts;
  - 27 CI validators.
- **Popularity** [M]: 314,011 stars and 46,084 forks on GitHub's API, created 2026-01-18, about 547 contributors. Star history couldn't be checked.
- **Maintenance:** mostly two people.
- **Orchestration** is shallower than braid's: no PM, coordinator and separate-reviewer hierarchy, no request board, no usage-limit pauses [R].

## braid's skills now [M]

| File | Words |
|---|---|
| [braid/SKILL.md](../../.agents/skills/braid/SKILL.md) (coordinator) | 6,537 |
| [braid-pm/SKILL.md](../../.agents/skills/braid-pm/SKILL.md) | 3,193 |
| [braid-worker/SKILL.md](../../.agents/skills/braid-worker/SKILL.md) | 2,439 |
| [braid/references/workflow.md](../../.agents/skills/braid/references/workflow.md) | 1,938 |
| [braid/assets/brief.md](../../.agents/skills/braid/assets/brief.md) | 1,382 |
| [braid-researcher/SKILL.md](../../.agents/skills/braid-researcher/SKILL.md) | 952 |
| [braid/references/autonomy.md](../../.agents/skills/braid/references/autonomy.md) | 819 |
| [braid-reviewer/SKILL.md](../../.agents/skills/braid-reviewer/SKILL.md) | 776 |
| [braid/references/limits.md](../../.agents/skills/braid/references/limits.md) | 549 |
| [braid/references/stop-cases.md](../../.agents/skills/braid/references/stop-cases.md) | 503 |

- **The coordinator skill** grew from 1,903 words on 2026-11-11 to about 6,500 on 2026-11-30 (git history), which looks like a rule added per incident [I]. It is larger than ECC's largest skill (6,379) and 6.3 times ECC's median.
- **A coordinator loads about 11,700 words:** the skill, workflow.md, brief.md, stop-cases.md, limits.md, and autonomy.md unless the preset is careful. That's roughly 15–16k tokens [I], about the size ECC's own users complained of (16.7k tokens, [Discussion #1312](https://github.com/affaan-m/ECC/discussions/1312) "ecc skills are too large!").
- **A worker reads about 4,300 words:** braid-worker, brief.md and stop-cases.md.
- **Bullet length:**

  | Where | Median bullet | Bullets over 60 words |
  |---|---|---|
  | braid/SKILL.md | 31 words | 30 (longest line 1,216 characters) |
  | braid-worker | 33 words | |
  | braid-pm | 31 words | |
  | ECC, across all 326 skills | 9 words | 57 |

- **Density in braid/SKILL.md:**
  - 81 cross-references and quoted section names;
  - Plan step 6 is about 220 words in one bullet;
  - "Talking to the user" packs 8 sub-rules into about 200 words;
  - 1.5–1.8 negations per 100 words.
  
  ECC's orchestration skills ([orch-pipeline](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/orch-pipeline/SKILL.md), [team-agent-orchestration](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/team-agent-orchestration/SKILL.md)) have no cross-references and median bullets of 9–12 words.
- **What slows agents** [R]:
  - exception chains are re-read every run;
  - rules that apply only sometimes load every turn: PM mode, sweeps, provider pauses, the planning-PR head check;
  - small items carry the full evidence ceremony.

## ECC's reasoning, quoted

- **Deterministic rules in code, judgment in skills.** [docs/capability-surface-selection.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/docs/capability-surface-selection.md): "Do not use skills as a dumping ground for static invariants that really want deterministic routing." From the maintainer in Discussion #849: "deterministic, path-scoped invariants belong in rules; on-demand, judgment-heavy guidance belongs in skills."
- **Context cost.** Discussion #1312: "The fix should be selective loading, not blindly pushing everything into the main context."
- **Short skills.** [docs/SKILL-DEVELOPMENT-GUIDE.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/docs/SKILL-DEVELOPMENT-GUIDE.md): "200-500 lines typical, 800 max"; "Long prose: hard to parse".
- **Short workers.** [docs/LANE-RULES.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/docs/LANE-RULES.md), 253 words: "One task, one branch, one PR or one receipt, then stop… no hashing manifests, no ledgers… Your final message is the receipt (under 300 words)… Do not wait, poll, or sleep… Time box: finish in one pass."
- **Ceremony scales with risk.** [skills/orch-pipeline/SKILL.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/orch-pipeline/SKILL.md): "Ceremony scales to blast radius". A tier table decides which phases run.
- **Reviewers.** [agents/code-reviewer.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/agents/code-reviewer.md): report only at ">80% confident"; "It Is Acceptable And Expected To Return Zero Findings… Manufactured findings… are the primary failure mode of LLM reviewers."
- **Loops.** [skills/loop-design-check/SKILL.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/loop-design-check/SKILL.md): "the judge must be independent… Build may not edit the acceptance conditions… Three failed retries → escalate"; "Bloated CLAUDE.md + stale memory → the faster it loops, the more it errs."
- **Measuring what a gate costs.** [docs/gateguard/question-effectiveness.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/docs/gateguard/question-effectiveness.md): their fact-forcing gate "spends about 45% more turns and 28% more tokens… and changes no outcome."
- **Config protection.** [scripts/hooks/config-protection.js](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/scripts/hooks/config-protection.js): "Agents frequently modify these to make checks pass instead of fixing the actual code."

## What to borrow, ranked (this braid's scope)

1. **Short bullets and a small core.**
   - ECC: [SKILL-DEVELOPMENT-GUIDE.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/docs/SKILL-DEVELOPMENT-GUIDE.md).
   - braid: [braid/SKILL.md](../../.agents/skills/braid/SKILL.md) is about 6,500 words.
   - Change: one rule per bullet of about 25 words or fewer, conditions in tables, and a core of about 1,500 words. The phase references are loaded on demand: Plan, Run, Accept and handover, Talking to the user, Sweep, Launched by a PM.
   - Effort: M.
2. **Prose rules into checks.**
   - ECC: [validate-no-personal-paths.js](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/scripts/ci/validate-no-personal-paths.js), [config-protection.js](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/scripts/hooks/config-protection.js), [block-no-verify.js](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/scripts/hooks/block-no-verify.js).
   - braid candidates, prose in [braid/SKILL.md](../../.agents/skills/braid/SKILL.md) today:
     - the thread-title format;
     - end markers;
     - no local paths, user names or hosts in `braid ask`;
     - `--context-file` required (already partly enforced by the CLI);
     - not merging a moved head (already partly enforced by `braid accept`).
   - Effort: M, item by item.
3. **A light path for small items.**
   - ECC: [LANE-RULES.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/docs/LANE-RULES.md).
   - braid: [braid-worker/SKILL.md](../../.agents/skills/braid-worker/SKILL.md) plus [brief.md](../../.agents/skills/braid/assets/brief.md) and [stop-cases.md](../../.agents/skills/braid/references/stop-cases.md) come to about 4,300 words.
   - Change: for tier S, the gate plus a report of under 300 words, and log entries only for surprises.
   - Effort: S.
4. **Reviewer rules against invented findings.**
   - ECC: [agents/code-reviewer.md](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/agents/code-reviewer.md) (confidence filter, pre-report questions, proof for HIGH and CRITICAL findings, "zero findings is fine", a common false-positive list).
   - braid: [braid-reviewer/SKILL.md](../../.agents/skills/braid-reviewer/SKILL.md) is lean (776 words) but lacks these.
   - Change: about 80 words. Fewer fix rounds expected [I].
   - Effort: S.
5. **One tier table that decides the ceremony.**
   - ECC: [orch-pipeline](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/orch-pipeline/SKILL.md).
   - braid: tiers live in [workflow.md](../../.agents/skills/braid/references/workflow.md), but proof designs, the docs box, logs and capture rules are spread over several files.
   - Effort: S–M.
6. **A length check in the gate.**
   - ECC's CI checks references ([skill-references.js](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/scripts/ci/skill-references.js)) but not length, so this would be stricter than ECC.
   - Effort: S.
7. **Each rule justifies itself.**
   - ECC: [skill-references.js](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/scripts/ci/skill-references.js) ("every skill has a test, a command, an agent, or a README mention, or it is marked for removal").
   - braid: each rule names its incident or decision ([docs/decisions.md](../../docs/decisions.md)), and a rule without a reason is a candidate to remove.
   - Effort: S.

Later, not in this braid:
- **Measure skill variants by turns and tokens.** ECC: [skills/skill-comply](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/skill-comply/SKILL.md). braid has no skill-evaluation harness [M]. This would answer directly whether the skills make agents' work too long, by replaying one fixed small item with skill variants. Effort: L.
- **A repeated-call warning inside the agent.** ECC: [ecc-context-monitor.js](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/scripts/hooks/ecc-context-monitor.js) warns after 5 identical calls; the threshold was raised from 3 because polling set off false alarms. braid has board stall nudges only. Low priority.

## Not worth borrowing

- **ECC's breadth:** 328 skills, per-harness mirrors and translations. It is the cause of #1312, and adding one skill means updating 7 places.
- **GateGuard** ([skills/gateguard](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/gateguard/SKILL.md)): 45% more turns with no measured benefit.
- **Agent self-evaluation:** it contradicts ECC's own "LLM self-evaluation doesn't work". braid's independent reviewer is the better approach.
- **The roughly 120-word "Prompt Defense Baseline"** pasted into all 72 agents.
- **team-agent-orchestration and its agent Kanban:** a rough version of braid's board, briefs and stop cases.
- **Fixed process mandates** (80% coverage, TDD always, immutability): these don't fit a per-project BRAID.md.
- **continuous-learning writing skills automatically:** braid's skills change only at the user's request.
- **Session save files:** braid's `Tried:`/`Fixed:`/checkpoint log already covers "What did NOT work".
- **The retry cap, independent judge and front-loaded clarifications:** braid already has all three (2 fix rounds, a separate reviewer, and Completion boxes with Proof lines decided at planning).

## Not verified

- ECC's star history.
- Whether ECC's "200–500 lines" guidance improves results: no measurement is given, and their one rigorous experiment was inconclusive.
- How AgentShield and the GitHub App work inside.
- Commit-level reasoning (the clone was shallow).
- braid's real token cost per run: the figures above are word counts, and tokens are estimated.
