# What a project's AGENTS.md holds for braid

braid keeps its own settings in `BRAID.md` ([getting started](getting-started.md#braidmd)). Everything else an agent needs to know about the project goes in `AGENTS.md` (or `CLAUDE.md`), the file the agent's harness loads into every session: the skills don't point at it, they rely on it being there. Hold your `AGENTS.md` against this checklist; a line it lacks is a fact an agent has to guess. Each line says what to write, why braid needs it, what reads it, and a short example. braid's own [AGENTS.md](../AGENTS.md) is the first example.

Keep it short: plain facts and limits, not general engineering advice.

## The checklist

- [ ] **Names and what to leave alone.** The project's and package's names, where local state lives, and folders agents must not touch. Why: a worker follows the project's conventions and protects real data, and it can't tell generated or foreign folders from its own. Read by: [braid-worker](../.agents/skills/braid-worker/SKILL.md) ("Start", step 3, and "Work": keep edits in the worktree, protect real application data). Example: "local state lives in `.braid/`; leave `.agento/` alone."
- [ ] **Toolchain, build and test.** The runtime version, how to build, how to run one test file, and any per-worktree folder for a cache other builds clean. Why: a worker runs focused tests while it works and the gate before its PR; `BRAID.md` names the gate, not how to build. Read by: braid-worker ("Work": focused tests, then the worker gate), the [`BRAID.md` template](../.agents/skills/braid/assets/braid-md.md) and [getting started](getting-started.md#braid-on-a-large-repo) ("How to build", "Caches and disk"). Example: "Node.js 26, ESM; `npm run build`, then `node --test test/<file>`; each worktree sets `NUGET_PACKAGES` to its own folder."
- [ ] **Commit and merge rules.** The commit message format, the merge style, and whether merges into `main` stay yours. Why: workers commit and coordinators merge strands; who merges into `main` is decided by the [autonomy preset](autonomy.md) (the braid's, or under a PM the programme's), and this file's limits win over any preset, so write here what stays yours whatever the preset says. Read by: braid-worker ("Deliver", step 1), [braid-pm](../.agents/skills/braid-pm/SKILL.md) (the start, step 5, and the `PM-run` line), [the workflow](../.agents/skills/braid/references/workflow.md). Example: "Conventional Commits; merge commits; everything into `main` is the user's merge."
- [ ] **Hard limits.** What agents never do without you: publish, release, deploy, change repository settings, edit agent instructions, handle secrets. Why: these are the `security`, `outward` and `process` [stop cases](../.agents/skills/braid/references/stop-cases.md); the preset decides how they are asked, this file says what they are here. Read by: every skill through the stop cases, and [the `braid` skill](../.agents/skills/braid/SKILL.md)'s ground rules. Example: "No secrets in chat, files, commits or logs; credentials only through the host's secret mechanism."
- [ ] **Path stops.** Paths whose changes need you or a named check before a merge. Why: the coordinator treats such a change as a stop case, and the merge gate can refuse it. Read by: the [`BRAID.md` template](../.agents/skills/braid/assets/braid-md.md) and [getting started](getting-started.md#braid-on-a-large-repo) ("Path stops"). Example: "`billing/**`: a change that can move prices needs the non-regression run first; ask before merging." Not applicable when no path is special.
- [ ] **Where to look.** Which skill handles which request: goals and stories through `braid`, and the worker, reviewer and researcher skills only in the threads a coordinator launched. Why: a harness picks a skill from its description; this line keeps a user's request from landing in a worker skill. Read by: the agent before it picks a skill (the skills' descriptions say who launches them). Example: "Doing one assigned item: braid-worker, only in a worker thread a coordinator launched."
- [ ] **Reread after a compaction.** The line that makes an agent reread its skill after its context is summarized. Why: a compaction turns the skills an agent read into a paraphrase, and `AGENTS.md` is loaded again afterwards, so the rule survives there. Read by: [getting started](getting-started.md#braidmd), which gives the exact line. Example: "After a context compaction, if you are working under a braid skill, reread that skill's SKILL.md and every reference file it tells you to read before your next action."
- [ ] **`## Impact areas`.** A section naming the project's impact areas and what each means here. Why: every strand's and story's report names the areas its change affects, and the coordinator turns those into the braid's Completion boxes and closing strands (docs, install, upgrade, a client notice); without the section the skills use the default list below, which doesn't know where your docs live or who talks to your clients. Read by: braid-worker ("Deliver", step 0: `## Impact`), [the `braid` skill](../.agents/skills/braid/SKILL.md) (the plan's Impact estimate, "After the merge" step 4) and [braid-reviewer](../.agents/skills/braid-reviewer/SKILL.md) (the total on a final PR). Example below.

## Impact areas

The heading is exactly `## Impact areas`. One bullet per area, `- <area>: <what it means here>`. The default list, used when the section is missing, is: affected components, data, install, upgrade, docs, client communication. Rename, drop or add areas to fit the project; say for each where it lives and who owns it:

- **components**: the parts a change can reach beyond its own code, and the scheduled jobs, scripts and services that read the same data.
- **data**: stored data and formats other components read or write. A change there gets the [data-change steps](../.agents/skills/braid-worker/SKILL.md) (analysis, test-database proof, your go before real data).
- **install**: what installing covers (a package, a script, a container image).
- **upgrade**: what an existing installation keeps and must still read after an upgrade.
- **docs**: where the docs live, including any external wiki; in braid, `docs` in `BRAID.md`.
- **client communication**: who tells users or clients about a change, and where. It is outward, so it stays your decision.

braid's own section:

```markdown
## Impact areas

- components: the `braid` CLI, the board, the skills, and the record branches (`braid-requests`, the programmes' `pm/<slug>`).
- data: briefs, logs and reports in `braids/`, local state in `.braid/`, the record branches.
- install: the npm package and `scripts/Install-Skills.ps1`.
- upgrade: data braid already wrote (briefs, `.braid/` state, the record branches) still loads, here and in other projects. No older braid version needs support: braid is unreleased and installed at its latest everywhere, until versioned releases and an update path exist (0101).
- docs: `docs` in `BRAID.md`.
- client communication: news of a skill change to running coordinators and PMs (the PM, after the merge into `main`); the README for users.
```

An area a change doesn't touch is not mentioned: a report names only the areas it affects, or says `no impact outside its own code` ([the report](braids-format.md#reportmd)).
