---
id: '0092'
title: "Shorter skills: a small core, rules in code, a light path"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, from the user (2026-12-01), after research on ECC (ecc.tools, github.com/affaan-m/ECC), asked to find "what we could be missing now (e.g. too long or convoluted skills, or skills that make the work of agents too long)".

The finding: braid's skills have grown long and dense, and every agent pays for it on every turn.
- [braid/SKILL.md](../../.agents/skills/braid/SKILL.md), the coordinator skill, is about 6,500 words (1,903 on 2026-11-11), larger than ECC's largest skill.
- A coordinator loads about 11,700 words with its references.
- The median bullet is 31 words, against ECC's 9.
- Rules that apply only sometimes load every turn, and small items carry the full ceremony.

What changes, all skill text and small CLI checks:

1. **A small core and phase references.** The coordinator skill shrinks to a core of about 1,500 words. The phases (Plan, Run, Accept and handover, Talking to the user, Sweep, Launched by a PM) move to references read only when that phase starts. One rule per bullet, about 25 words or fewer, with conditions in tables. The worker and PM skills get the same treatment where it pays.
2. **Rules into code.** Rules that are written as prose but can be checked deterministically move into `braid` commands or hooks, and leave the skill. The ones named: thread titles, the end marker, no local paths or names in `braid ask`, context required, merging at a moved head. Also worker hooks that stop edits to lint, format or test config, and `--no-verify`.
3. **A light path for small items.** For tier S the worker runs the gate and writes a short report, and logs only surprises. One tier table decides which steps run at each tier.
4. **Reviewer rules against invented findings,** such as "zero findings is fine" and a short false-positive list.
5. **A length check in the gate:** words per skill file and words per bullet, with limits this braid sets.
6. **Each rule names its reason:** the incident or decision behind it. A rule without one is a candidate to remove.

Nothing in the meaning of the rules is lost. The evidence rule, the Proof lines, the log rule, merge safety and reviewer separation all stay, only shorter. Measuring skill variants by turns and tokens (ECC's skill-comply) is a possible later braid, not this one.

The findings, with links to the ECC files and braid's skills and their sizes, are in [background.md](background.md).

This changes `.agents/skills/`, so under AGENTS.md the user merges it. This is an outline: its coordinator plans it when its turn comes, likely as strands (the core split first, then rules into code, then the light path and reviewer rules), each Completion box with its Proof line.

## Working at the end

A coordinator starts a braid reading a core of about 1,500 words instead of about 11,700. A worker on a small item reads and writes much less. Rules that code can check are checked by code and gone from the skills. The gate fails when a skill or bullet grows past its limit. Every rule left in the skills still says what it said before, in fewer words.
