# Getting started

How to install the braid skills and CLI, set up a repository for braid, and follow the work. The commands are in [the CLI reference](cli.md); how work moves from plan to merge is in the [workflow](../.agents/skills/braid/references/workflow.md).

## The skills

The agent skills `braid`, `braid-pm`, `braid-worker`, `braid-reviewer`, `braid-researcher`, `braid-experimenter` and `braid-idea` are developed in this repository's `.agents/skills/` and can drive work in any repository. They are installed together and may link to each other (the stop cases exist once, in `braid`); the docs gate fails if a skill links anywhere else outside its own folder.

- `braid` is the skill you talk to for one piece of work: a goal, a story, or "run 0012". The agent owns it from the goal to its merge: it plans and builds it, keeps it as a braid in the target repository's `braids/`, has a fresh reviewer look at it, and brings you the result with a Merge button on the board. It asks you only about what is expensive to change later.
- `braid-pm` is for a goal that needs several braids (`$braid-pm <goal>`). It cuts the goal, settles the product-shaping questions with you, puts the braids in a line you can change on the board, starts their owners in order, two at a time by default, looks at how they affect each other, and brings their results into `main`. You merge a programme's first braid yourself; the rest as its [autonomy](autonomy.md) says. Its plan is `pm/<slug>.md` on the branch `pm/<slug>`, written by commands.
- `braid-reviewer` is the reviewer an owner starts. It runs the change as you would, reads it, and answers with one comment on the pull request. `braid-worker` only builds items of older braids that still have a coordinator. You start neither yourself.
- `braid-researcher` answers one research question with checked evidence: what it read, ran or inferred, the evidence against, what stays unknown, and its sources. A braid's owner starts it for a separate question, as a helper that reports once and changes nothing. Its sources go into the item's `sources.md`.
- `braid-experimenter` holds the rules that make a measurement or comparison trustworthy (performance, memory, "are the outputs identical", before and after): like-for-like setup, a quiet machine checked and reported, the noise measured first as an A/A run, equivalence checks that fail when they compared nothing, settled reads, a verdict of faster, slower, same or can't decide, and a record someone else can repeat. You don't start it yourself: the coordinator labels such an item `experiment` at planning, and `braid launch` then has its worker and reviewer load it next to their own skill. The general skills carry only a pointer to it.
- `braid-idea` writes down an idea for later: start a thread with `$braid-idea <a sentence>`, and it restates the idea cleanly in the project's inbox (`braid note --idea`), asking only if it can't state it without guessing.
- Ordinary questions and small direct edits need no skill.

## Install the skills and the CLI

braid runs on Node.js 24 and 26. Use a current release of either; the lowest that work are 24.22.0 and 26.13.0. braid is developed on 26. You also need Git and the GitHub CLI `gh`, signed in (`gh auth login`): `braid accept`, `handover` and `status`, and the skills, call it. Agents run as threads in T3 Code (0.1.2 or newer), and braid needs its `t3` command on `PATH`.

The current CLI isn't on npm yet (the published `0.1.0` is an older CLI, see [npm distribution](npm-distribution.md)), so build the package from a checkout of this repository, once per machine that runs agents, a board or a PM:

```sh
git clone https://github.com/exones/braid.git
cd braid
npm ci --ignore-scripts
npm run build
npm pack --ignore-scripts
npm install -g ./exones-braid-0.2.0.tgz   # the file name npm pack printed
braid skills install
braid t3 login                            # with T3 Code running
```

`--ignore-scripts` skips a macOS install script that the repository's `.npmrc` refuses. `braid skills install` copies the skills into the skills folder of each agent it finds on the machine (Cursor, Codex, Claude, Antigravity, Gemini CLI) and into `~/.braid/skills`; where a skill folder of the same name is one braid didn't install, nothing is installed in any folder unless you give `--force` ([the CLI](cli.md#commands)).

**Updating.** Do the same from an updated checkout, then install the skills again. On Windows stop a running board first (`braid board service stop --if-installed` for one installed with `braid board service install`; end one you started by hand) and start it after:

```sh
git pull
braid board service stop --if-installed
npm ci --ignore-scripts
npm run build
npm pack --ignore-scripts
npm install -g ./exones-braid-0.2.0.tgz
braid skills install
braid board service start --if-installed
```

**Node.js versions switched per project.** After `npm install -g`, a version manager (Volta, nvm, fnm) still picks the Node.js that runs `braid`. A globally installed `braid` belongs to the version it was installed under, so if `braid` is not found in a project, install the same tarball under that project's version too (`npm install -g <the .tgz>`), or run braid from a shell on the version that has it. If braid says it needs another Node.js, the version the project pins is one braid doesn't run on: use a shell on Node.js 24 or 26. Volta's own `braid` launcher also turns every non-zero exit code into 126, so `braid wait` and `braid limits` look failed. Under Volta, install with [`scripts/Install-Skills.ps1`](#working-on-braid-itself), whose launcher runs in every project whatever Node.js it pins, or install braid under a Node.js that Volta doesn't manage.

**Updating from a braid before the request record** (braid 0070). Requests opened with such an older `braid` sit in `.braid/requests.json` of the main checkout. `braid` no longer reads that file (0078/F): open what still matters again with `braid ask` or `braid handover`, then delete the file.

### The record branch is now braid-records (braid 0191)

The branch that holds requests, holds, snoozes, lifecycles and hand-offs was called `braid-requests`. A project that has it moves with its first record write after the update: no command to run, and nobody has to stop. `braid-records` starts where the old branch ends, and the old branch stays where it is.

- **A machine, or a board, still on the earlier version** keeps writing `braid-requests`. The updated ones get those commits with their next fetch of the record (every one brings them, for example `braid requests` or a refused write; `braid list` without `--open`, `view` and `status` don't fetch it), read them from then on and take them in with their next write, which prints a warning: update braid there. The machine that isn't updated doesn't see what is written on `braid-records`, so update every machine soon, and restart a board you started by hand.
- **Going back to the earlier version:** `git fetch origin`, then `git push origin origin/braid-records:refs/heads/braid-requests`, and install the earlier version. If the push is refused, a late commit isn't taken in yet: run `git fetch origin`, then any braid command that writes the record, and push again (a write pushes before it fetches, so a write alone doesn't bring the old branch's commits). After an offline write, run one with `origin` reachable first. Updating again later is the same move, with one step first: `git fetch origin`, then the first write takes what the earlier version wrote, with no warning. Without the fetch that write doesn't see those commits: they are read after the next fetch of the record, and the next write takes them in and warns that another machine still writes `braid-requests`. Nothing is lost either way.
- **Deleting `braid-requests`** is up to you, once every machine is updated. braid never does it, and needs no change afterwards.
- A hook or branch rule on `origin` that allows only the old name must allow `braid-records` too. Until then the writes stay on the local branch, with a warning.

### Updating to the states and lanes release (braid 0162)

Briefs now carry the board's words as their status (`Backlog`, `Planned`, `Working`, `Done`, `Dropped`), a programme's plan file may carry a `queue:` line, and holds are records on `braid-records`. An older `braid` refuses a brief in the new words (`status must be one of Outline, To Do, In Progress, Done`), reads a plan with `queue:` as unreadable and doesn't see a hold or a drop. So every machine that runs agents, a board or a PM needs the new CLI ([updating](#install-the-skills-and-the-cli)) before such a brief merges, a queue is written, a hold is placed or an item is dropped. Briefs in the older words, older plans and holds in `.braid/pauses.json` still read.

### Updating to the programme autonomy release (braid 0173)

A programme's plan may now carry an `autonomy:` line (`braid programme autonomy`, or the programme card). A `braid` older than 0173 refuses that key and reads the whole plan as unreadable. So **no plan gets an `autonomy:` line (tests and scratch repositories aside) until 0173 is merged into `main` and installed on every machine that runs braid on the project**: agents, boards and PMs. That holds for the PM of any project, which doesn't set it while an older CLI runs on another machine. Update the CLI and the skills together ([updating](#install-the-skills-and-the-cli)).

Also changed:

- `ci: []` (or `checks: []`) in `BRAID.md` now reads as `all`: braid waits for and requires the PR's reported checks. Before, `braid accept` and `braid ci` waited on nothing with it, and every preset merge was refused.
- A PM no longer sets `free` on the braids it launches. They run on the project default (`careful` when `BRAID.md` names none), and so does a programme with no `autonomy:` line. With no default named, the PM brings you nearly every decision and every merge into `main`, until you set the programme's autonomy (`braid programme autonomy <slug> free --until <time>`) or a project default; with a default whose preset has `merge: all` (`free`), it has stories and final PRs merged into `main` with no plan line; with `steady`, those merges stay yours. Braids already running keep the preset in their brief.
- While a braid is a row of a programme that isn't stopped or done, `braid accept --merge --preset` refuses to merge it into `main`, also on its own `free`: that merge is `--merge --programme`.

### Working on braid itself

In a checkout of this repository, `scripts/Install-Skills.ps1` (PowerShell 7.6+) builds and installs the CLI and the skills of a committed Git ref in one step (without `-Ref` it runs `git fetch origin main` and installs `origin/main`, never a possibly stale local `main`; `-Ref origin/<branch>` fetches that branch first, other refs are installed as they are):

```powershell
pwsh -NoProfile -File .\scripts\Install-Skills.ps1               # from origin/main
pwsh -NoProfile -File .\scripts\Install-Skills.ps1 -Ref <branch>  # to try a branch
pwsh -NoProfile -File .\scripts\Install-Skills.ps1 -SkipCli       # skills only, copied by the braid already installed
```

It first checks for Node.js (the version), npm and Git, and stops with one line per missing one that says what to install. Without `-SkipCli`, a ref too old to have `braid skills install --from` (0100/E) is refused before anything changes; check that commit out and run its own script, or merge `main` into the branch. It runs `npm ci`, `npm run build` and `npm pack` of the ref, installs the tarball with `npm install -g`, and checks that `braid --version` prints that version (the install fetches braid's one runtime dependency, `@napi-rs/keyring`, from the npm registry), which it records as `cliVersion` in the stamp. Under Volta it always replaces `bin/braid` and `bin/braid.cmd` with launchers that run the installed `dist/cli.js` with the Node.js the script ran on, both by their full paths, so a project that pins another Node.js doesn't change which one braid uses, and checks that `braid --version` still answers with an unsupported `node` first on `PATH`. It also checks that `braid wait 9999` exits 2 (Volta's own launcher runs `volta run`, which turns every non-zero exit into 126); any other launcher that loses the code fails the install. If that Node.js is removed later, `braid` stops with the shell's "not found": install braid again to repair it. A later Volta reinstall brings Volta's launcher back, so run the script again. It needs Node.js and npm on `PATH` ([development](development.md#nodejs-toolchain)) and builds before any skill is copied, so a failed build or version check leaves the installed skills as they were. It publishes nothing to npm.

The script then has the `braid` it installed (with `-SkipCli`, the one already installed) copy the ref's `.agents/skills/braid` and `braid-*` ([`braid skills install`](cli.md#commands)) into all of its default folders, whether or not the agent is there: `~/.cursor/skills`, `~/.codex/skills`, `~/.claude/skills`, Antigravity's `~/.gemini/config/skills` (and the older `~/.gemini/antigravity/skills`), Gemini CLI's `~/.gemini/skills` and `~/.braid/skills`. It writes `.braid-install.json` (ref and commit) into each installed skill. Uncommitted edits are never installed. A board installed with `braid board service install` (Windows) is stopped before the build and the install and started at the end on the new code, on the same port. Before the install it also stops a `board` you started by hand from the installed CLI (it isn't started again) and waits up to 2 minutes (`-WaitSeconds`) for other running `braid` commands. If one still runs then, it installs nothing, names the command, and starts the board service again if it was enabled. After any other failed step it does not start the installed board service, and says whether it still runs or its task is disabled and how to start it ([updating](board.md#run-the-board-at-login)).

- A folder of the same name that the script did not install is left alone unless `-Force` is given.
- Every target is checked before anything is replaced.
- An installed braid skill that is no longer in the ref (such as the old `braid-coordinate`) is removed.
- `-Target` replaces the default folders.

## BRAID.md

A target repository needs a `BRAID.md` at its root with the facts the skills read:

- the `gate`: a section with `worker`, the command a worker runs before every PR it opens, and `braid`, the command run before a braid branch's PR into `main` (`none` leaves it to CI), or the old single line `gate: <command>`, which is both; on a machine where several agents run it at once, [`braid gate`](cli.md#commands) runs it with at most two at a time, and `braid gate -- <command>` does the same for another full test suite or build (the skills run the gate this way, so the command must not be `braid gate` itself);
- the `main` branch;
- `ci`, in one of two forms: the old single line (`ci: [..]`, `ci: all`, `ci: none`) or a section, `ci:` with `checks:` (the value the single line takes) and an optional `braids-only:` (the workflow file that holds the project's [plan-only CI path](ci-plan-only.md), where a pull request that changes only `braids/` runs a docs check in seconds instead of the full CI, or `none` when the project chose not to have one; only the `braid` skill reads it, and without it the skill mentions the recipe once with each plan). The `checks` are the required checks: a list of names means exactly those; `all` means every check reported on the commit (checks that vary with the paths a PR changes); `[]` means the same as `all` (0173: the PR's reported checks, as `braid pr wait` reads a list with no names; `braid check` warns on it, since it reads like "no CI"); `none` names none, so there is nothing to wait for, reported checks must still pass, and no preset merges (the refusal names the fix: `ci: checks: [<names>]`, or `ci: all`); `none` also says there is no hosted CI, so the gate is the evidence;
- optional `merge-gate` and `merge-gate-on`: a command `braid accept --merge` runs before each merge it makes, under every preset, with `<pr>` and `<sha>` (the head given with `--head`) filled in, for nine minutes at most; it refuses the merge unless it exits 0, and a script that reports failure only in its output needs a wrapper or an exit-code flag; `merge-gate-on` says which merges run it (strands into the braid branch, PRs into `main`, or both, the default);
- optional `review-bots` and `reviewer-with-bots`: the bots that review PRs (by check name or comment author), whose comments the worker answers and resolves, and whether the braid reviewer still reviews (`always`, the default) or only tier L items (`L-only`);
- optional `autonomy`: the [autonomy preset](autonomy.md) braids run on unless a braid names its own (`careful` if absent);
- optional `pm`, a section with one key, `context-reset`: the hours after which the PM resets its context (`pm:` then an indented `context-reset: 12h`; `24h` if absent; the value is whole hours with `h`, and anything else counts as `24h`). A long PM thread re-reads its whole context on every call, so a project where the PM uses a large share of the tokens can shorten it. The current skills don't read it: the board asks for a hand-off when a thread gets long, and starts the fresh session;
- optional `disk-low`: the free space below which [braid doctor](cli.md#braid-doctor) and the board warn that a drive holding the checkout or a worktree folder runs low: an amount (`disk-low: 20 GB`) or a share of the drive (`disk-low: 8%`). Without it the limit is the larger of 10 GB and 5 % of the drive;
- optional `clean-sweep`: `on`, a top-level key of the front matter (nowhere else counts), lets the board run `braid clean --yes` for this project every hour. Without the line, or with `off`, it doesn't; a `BRAID.md` that is empty, cut off or can't be parsed, or that misspells this key, stops it too; a `braid clean` you run yourself is unchanged ([turning it on and off](board.md#clean-sweep));
- optional `artifacts-keep`: how long the run artifacts of a finished braid stay in `~/.braid/artifacts/<repo>/` before the whole-project [braid clean](cli.md#braid-clean) and the board's hourly sweep, where it is on, delete them: a number of days (`artifacts-keep: 30 days`), or `never`, which turns that deletion off (a dry `braid clean` still lists what would go). Without it, 14 days. Nothing is deleted before `braid clean --own-artifacts` has run once in the project ([why](cli.md#run-artifacts)). A value braid can't read deletes nothing;
- optional `run`: how to start the app. How to build and test the project belongs in `AGENTS.md` (or `CLAUDE.md`): agents get project know-how from the agent-instruction file their harness loads, and the skills don't point at it. An older `shell:`, `setup:` or `test:` line in `BRAID.md` is guidance on how to build and test;
- optional `evidence-from`: the first braid number whose briefs need [proof lines](braids-format.md#completion-boxes-and-proof-lines) and whose reports need the two evidence sections (`0091` if absent). `braid check` and `braid accept` refuse what is missing from that braid on, so a project already past 0091 sets it to its next braid number. A later `evidence-from` also raises the cutoff of `braid check`'s `## Impact` check on strand and story reports (from braid 0124); an earlier one doesn't lower it below 0124;
- optional `docs`: the project's docs in two lists, `public` (for its users: README, guides, help text) and `internal` (for its developers: development notes, the decisions record, format references), and `update`, when braid keeps them true (below). Without the lists, agents take `README.md` and `docs/`;
- `models`: the provider, model and options for each role, with optional overrides per tier (`worker.L`) or kind (`worker.spike`). The tier key wins over the kind key, then the plain role. A role may name a skill, such as `braid-reviewer` for the reviewer and `braid-researcher` for the researcher.
- `limits`: optional usage thresholds for `braid limits`, as the percent left at which agents hold: `session` (default `10% left`) and `weekly` (`10% left`), which only seed the machine's one threshold of each kind ([machine thresholds](cli.md#machine-thresholds)), `buffer` (5, minutes added to a window's reset for the resume time) and `stale` (10, minutes after which a provider's cache counts as unknown) and `resumeGap` (3, minutes between two agents' resumes when a window reopens); and for the board's size valve `thread-items` (3000 T3 items), `handoff-context` (300000 tokens; braid's own `BRAID.md` sets 190000) and `handoff-idle` (45 minutes) ([long threads](board.md#long-threads)); and `border-reset-context` (140000 tokens), the context above which a coordinator resets at a strand or wave border ([the hand-off](../.agents/skills/braid/SKILL.md)). See [the CLI](cli.md#provider-limits).

`docs.update` takes one of four values:

- `strand`: every item's PR, strand or story, updates the docs its change makes untrue. Its brief has a Completion box for it, and the reviewer blocks a PR that leaves a doc untrue.
- `braid` (the default): a story's PR does the same, and every goal ends with a docs strand (`Docs: <braid title>`), planned last, that reads everything the braid changed, from its first strand, and brings the docs up to date as a whole before the final PR; it lists each doc it checked as updated or unchanged. Other strands carry no docs box; the docs strand does.
- `both`: the two together; this repository uses it.
- `on-demand`: docs change only when a brief or you ask for it. What you decided is still documented, in the doc that describes it and the decisions record.

Docs that need your go (`AGENTS.md`, `CLAUDE.md`, `BRAID.md`, the skills) are proposed in the report, not edited, unless the brief allows it.

After a context compaction an agent should reread the skill it works under. Add this line to your project's own `AGENTS.md` (or `CLAUDE.md`): "After a context compaction, if you are working under a braid skill (braid, braid-pm, braid-worker, braid-reviewer, braid-researcher, and braid-experimenter once it exists), reread that skill's SKILL.md and every reference file it tells you to read before your next action. Don't act on remembered rules." A compaction summarizes the skills an agent read earlier into a paraphrase, and `AGENTS.md` is loaded again afterwards, so a rule there survives it.

The rest of what braid relies on in `AGENTS.md`, including its `## Impact areas`, is a checklist on its own page: [what a project's AGENTS.md holds](agents-md.md).

Every change names its impact. A strand's or story's `report.md` has an `## Impact` section with one bullet per area it affects (`- docs: the new --x flag`), or the single line `no impact outside its own code`; a change to something others use lists every other reader and writer and the search that found them. The plan you approve has an Impact estimate per strand, which decides the closing strands (docs, install, upgrade, a client notice). After each strand merges, the coordinator turns its new impacts into the braid's Completion boxes or a closing strand's brief and logs why; that is routine, not a scope change, so it doesn't ask you (a PM-run braid's PM decides), but data, security and anything outward still come to you. The final review checks that every named impact is handled or has an owner. The areas are the project's `## Impact areas`, or a default list.

`braid init` writes this file from the packaged [template](../.agents/skills/braid/assets/braid-md.md), leaving out the optional keys it knows nothing about; add the ones you want. This repository's own [BRAID.md](../BRAID.md) is an example. Agents keep screenshots and scratch files in `~/.braid/artifacts/`, outside every checkout.

## braid on a large repo

A large polyglot monorepo, where a merge into `main` builds everything and deploys shared environments, needs a few more lines. Only the merge gate and `ci: all` are code; the rest are lines in `BRAID.md` and `AGENTS.md` that the agents read. An example:

```yaml
gate:
  worker: pwsh -File build/gate.ps1 -local
  braid: none
ci: all
review-bots: [coderabbitai]
reviewer-with-bots: always
merge-gate: python -I ci/gate.py --pr <pr> --sha <sha>
merge-gate-on: [main]
```

- **Two gates.** `gate.worker` is the quick local gate before every worker PR (only a type check where CI runs the tests on every PR, as in braid's own repository); `gate.braid: none` leaves the final PR into `main` to CI's full build. The single line `gate: <command>` still works and is both.
- **CI that differs per PR.** When the checks a PR gets depend on its paths, `ci: all` makes `braid ci`, `braid accept`, `braid handover` and `braid recap` require every check reported on the commit. Only `braid ci` adds a 2-minute start grace for checks that start late; the others read once. A list of names would wait for a check that never runs or miss one that did.
- **Partial CI on braid branches.** When the full build runs only for PRs into `main`, say so in the body of `BRAID.md`: "Strand PRs into a `braid/*` branch get only the path checks and the review bots; the full build runs on the final PR into `main`." The worker's local gate is then a strand's full evidence, and its report gives the gate's output summary and duration. The final PR's CI covers everything before it reaches `main`.
- **Review bots.** List the bots' checks in `ci`, or use `ci: all`, so that green CI means the bots have reviewed. With `review-bots`, the worker reads the bots' threads once at green CI, when the coordinator asks, fixes a comment that blocks by the reviewer's bar (or any, when the PR goes back for a blocking finding anyway) and else answers why not or marks it a nit; it pushes the fixes in one push, replies on each comment, resolves each thread itself, and lists them in its report; the coordinator then watches CI on the new head as usual. A named bot that posted nothing by then is `<bot>: no review` in the report: the worker never waits for a bot. `reviewer-with-bots: always` keeps the braid reviewer, which also reads the bots' threads and the worker's replies; `L-only` gives tier S and M items the bots reviewed no braid reviewer, and the bots' resolved review counts as the independent review for a merge under a preset.
- **A merge gate for `main`.** `merge-gate` names one command whose exit code decides: 0 merges, anything else refuses with its output and changes nothing, under every preset and when you ask for the merge. It holds the rules braid can't know: a minimum test count, no merge while a run uses the shared staging environment, a required run for a risky path. A script that reports failure only in its output and exits 0 needs a wrapper or an exit-code flag. `merge-gate-on: [main]` runs it only on PRs into `main`, for a gate that reads the full build only those PRs get. `braid facts <pr>` names the gate and whether it runs on that PR's merge.
- **How to build.** What is specific to building here goes in `AGENTS.md` as plain facts, for example: "Submodules are checked out with `git submodule update --init`; pnpm installs from the lock file with `pnpm install --frozen-lockfile`; NuGet's shared cache is cleaned by other builds, so each worktree sets `NUGET_PACKAGES` to its own folder."
- **Path stops.** A rule for certain paths goes in `AGENTS.md`, where every agent reads it:

  ```markdown
  - `billing/**`: a change that can move prices needs the non-regression run first; ask before merging.
  ```

  The coordinator treats such a change as a stop case, and the merge gate can refuse a PR into `main` that touches those paths without the run. Path-scoped gates, narrower checks for a PR that touches only docs or the frontend, belong in the project's gate script, which picks the checks from the changed paths; `BRAID.md` lists them for the worker.
- **Caches and disk.** A shared cache that other builds clean (NuGet, Gradle, a package store) breaks a worktree's build halfway; `AGENTS.md` can say which per-worktree folder to use, for example `NUGET_PACKAGES` set to a folder in the worktree. A large repository's worktrees fill a disk quickly: `braid clean` removes the worktrees of merged items, submodules included once nothing in them is unpushed, and `braid clean --yes` without a number sweeps every finished item, also Claude's temporary folders of finished helpers after 7 days ([scratchpads](cli.md#claudes-scratchpads)) and T3's unrecorded `t3-*` checkouts once pushed, merged and clean (sign in with `braid t3 login` for that). It names each worktree it keeps, and what only you can settle becomes one request for the project in the [Questions panel](board.md#the-questions-panel).

## Set up a repository

In a Git repository (`git init -b main` first in a new folder):

```sh
braid init
braid doctor
```

1. `braid init` writes `BRAID.md` from the template with what it finds (the main branch, the gate from `package.json`, `ci` from the workflows), `braids/`, the `.gitignore` lines and a `## braid` section in `AGENTS.md`. Signed in to T3 (`braid t3 login`), it fills the models from T3's providers, asking which one does the work when there are several; else it leaves them to fill in. It shows what it writes and asks once; it commits nothing, and run again it changes no filled value ([the CLI](cli.md#commands)).
2. `braid doctor` says what is still missing on the computer and in the repository, and what to do ([braid doctor](cli.md#braid-doctor)). `braid launch` starts nothing while T3 Code is missing or too old or `BRAID.md` has a placeholder.
3. A project whose work is in Backlog.md (`backlog/` and no `braids/`) runs `braid import-backlog --dry-run`, then `braid import-backlog`, once; the skill stops and asks for this until it is done.
4. Commit on `main` and push to GitHub, add the repository as a T3 project, run `braid board` and give a thread your first braid ("braid: add dark mode"). If `braid` is missing, the `braid` skill stops and points here.

**A project set up before `braid init`.** `braid check` now refuses a `BRAID.md` that is missing or incomplete once the project has `braids/`, in its CI too, and so do the board's and `braid status`'s `not ready:` lines. It says which:

- `BRAID.md: missing; run braid init, or add BRAID.md with front matter gate, main, ci, models`
- `BRAID.md: unreadable: its front matter (the --- block at the top) is missing or not closed; fix the front matter of BRAID.md`
- `BRAID.md: no <keys> in its front matter; add <keys> to BRAID.md`
- `BRAID.md: placeholders left: <keys>; fill each one in, in BRAID.md`, and for a model ` (braid init fills the models from T3, or braid init --model)`; an optional key's line can be deleted instead.

A placeholder is a value or list item that is nothing but one `<…>`, or a `<…>` text of the template; a `<…>` inside a command, such as `--filter <name>`, is fine. Fix it by filling the named keys in, or run `braid init` again: it fills the placeholders it knows a value for and names what is left, but adds no missing key. A `BRAID.md` saved as UTF-16 is refused too: `BRAID.md: not UTF-8 text; save BRAID.md as UTF-8`.

Why braid keeps items in `braids/` is decision D33 in [decisions](decisions.md); the files are described in [the braids/ format](braids-format.md).

## Claude Code settings for agent threads

Check two settings in the Claude user settings (`~/.claude/settings.json`) on the machine that runs the agents:

- `BASH_MAX_TIMEOUT_MS` of at least `1800000` (in the `env` block). Agents run the gate and other long commands in the foreground with a tool timeout of up to 30 minutes; the default limit is shorter, and a command past it moves to the background, which breaks agent sessions.
- `subagentPromptCacheTtl` of `"1h"` (or the env var `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`). Subagents keep the prompt cache for 5 minutes by default, so any longer wait re-caches the whole context at full price.

Why: decision D0105.1 in [decisions](decisions.md).

## Merging and autonomy presets

You merge every PR yourself, unless you tell `braid` to merge one ("merge it" after its recap, and it merges exactly the commit it showed you) or the braid's autonomy preset lets the coordinator merge it; a goal's planning PR `braid` merges under your approval of the plan (below).

A preset is a short Markdown file that says what the coordinator merges by itself (`merge`: `none`, `strands` or `all`), whether it starts the next item without your go (`continue`), and, for each [stop case](../.agents/skills/braid/references/stop-cases.md), when it decides by itself and when it asks you. braid ships three ([autonomy presets](autonomy.md) has them in full):

- `careful`, the default: the coordinator merges nothing and asks you about every stop case.
- `steady`: it merges strands into the braid branch, starts the next one and decides the small cases; the big decisions and the final PR into `main` are yours.
- `free`: it merges everything, `main` included, and decides every case but security, logging each; a security change comes to you before its merge into `main`.

Under a programme manager, a braid's preset still says what its coordinator decides and which strands it merges, and the programme's own autonomy says what the PM decides and who merges into `main` ([two layers](autonomy.md#which-preset-a-braid-runs-on)).

Whatever the preset, a merge by the coordinator needs green CI (`ci` a list or `all`, not `none`), an independent review with nothing blocking, started with CI (with `reviewer-with-bots: L-only`, the review bots' resolved review for tier S and M), and the reviewed head commit or a newer one that needs no re-check: any code change since the review needs one, whatever its reason. Each decision it makes is logged as `Decided: <what>, because <why>, instead of <alternative>`; your answers, and the PM's with its reason, are on the request record (below). You read them together in the recap (`braid decisions <number>` lists them).

**For a project,** set `autonomy: <name>` in `BRAID.md`. Every braid without its own preset runs on it.

**For one braid,** ask for it in the plan or later in chat ("run 0031 on careful"); the coordinator sets it with `braid edit <number> --autonomy <name>`, and a line or two in the brief's `## Autonomy` section holds the braid's exceptions ("architecture: ask for everything in 0031/B"). `braid autonomy <number>` prints the preset a braid runs on and where it comes from. A braid's preset changes only at your request.

**To write your own,** copy one of the shipped presets (print it with `braid autonomy <name>`, for example `braid autonomy careful`) to `autonomy/<name>.md` at the repository root, rename it in its front matter and heading, and write each row in your own words; a file with a shipped name replaces that preset in the project. `braid check` checks the file's shape and warns, without refusing, when a preset lets the agents decide `security`, `data` or `outward`. An agent's change to a preset is always a `process` stop case, so it reaches you.

"Hold", "pause" or "stop" is recorded as a hold: nothing merges or starts until you say go. A hold recorded with `braid hold <number> "<words>"` (or `braid pause --hold`; the PM records one), or with Hold on the board's card, is a record on `braid-records` that every checkout reads, so its words are public: braid refuses a local path, this machine's user or host name, a Tailscale name or an IP address in them, and anything else private is yours to leave out. It is sent by the running board to every thread of the braid, which ends with a `Held:` line; signed in to T3 the board first stops the running threads ([the board](board.md#hold-and-go)). The board's Go, or `braid release` (`braid resume`), lets it go again and tells the threads; a started braid with a row in a running programme's plan then goes back in its line (its old position, else the front) and waits for the PM's continue. A held braid takes no slot. Holding a programme (`braid hold --programme <slug> "<words>"`) is one switch: every braid of it is held while the programme is, also one added later, and releasing it puts them all back, while a braid you held on its own stays held. To run one braid of a held programme, say which you mean: `braid release <number> --only`, or `braid release --programme <slug> --first <number>`. Before a restart, Hold all in the board's header (or `braid pause --all --hold "<words>"` in one repository) holds every open braid and shows who still works; Go all (`braid resume --all-holds`) ends only that ([Hold all](board.md#hold-all)).

**Provider usage limits.** Before each launch the coordinator (or PM) runs `braid limits`, which reads the usage T3 caches for each provider in `BRAID.md` `models`; with no more left than a threshold (session 10% left, weekly 10% left by default; one setting per computer for every project, changed with [`braid limits set`](cli.md#machine-thresholds)) it launches nothing on that provider and says so. Pausing and resuming is the board's job: a running `braid board` pauses every agent working on a provider that reached its threshold by sending each its pause text and counting the replies in their threads, so the board shows a pause mark instead of a stall, and resumes them after the reset plus a buffer, early when a fresh reading is back above the threshold, or when you click Resume now ([the board](board.md#the-board-pauses-and-resumes)). A PM-run braid resumes through its PM, which runs `braid resume <number> --limit` per braid in its own order. Coordinators and PMs keep no check task and schedule no resume; they follow the board's pause and resume texts. Unknown usage never pauses. A weekly limit shows as a row in the Questions panel and a mark on each held card; moving the role to another provider is your edit of `BRAID.md`. Without a running board (or with `braid board --no-pause`) nothing pauses and you say go on. A pause is not a hold: it needs no go from you. See [the CLI](cli.md#provider-limits) and [the board](board.md#paused).

A goal's plan is merged into its braid branch, so `main` gets its briefs with the final PR. Approving the plan is the only answer it needs: `braid` then merges the planning PR itself once its checks are green, exactly the commit you approved, and starts the first strand (unless you asked only for a plan). If that PR changed after your approval, `braid` shows you what changed and asks again. The plan, and the first message after you ask to start or resume a braid, open with the braid's number and title, so you can catch a wrong number at once.

**The pace of the usage.** A pause at the limit is the safety net; the pace is there so you rarely reach it. A running `braid board` measures how fast each provider's week is really spent and works out how many stories and strands can be worked on at once so that the week ends close to 95% used. `braid pace` and the board's limits panel show it. By default it only measures. After you have compared it with how your week went, `braid pace on` makes a new story or strand wait in its programme's line while no place is free; reviews, fixes and whatever runs never wait. See [the CLI](cli.md#pace) and [the board](board.md#the-pace).

## Tracing what the work costs

Tracing is off until you turn it on, and off means braid behaves exactly as before. `braid trace on` writes the per-user setting `~/.braid/trace.json` and creates one local SQLite database for every project, `~/.braid/trace.sqlite`; `braid trace off` stops writing and leaves the file. The running board keeps it filled every 5 minutes, or run `braid trace collect` yourself; calls from before you turned it on are read from what the sources still hold and marked backfilled. It stores only numbers, ids, titles, roles and labels: no prompt or message text and no file contents, and nothing leaves your machine. What each table holds is in [the CLI](cli.md#tracing); the reasons are D0132.1 to D0132.7 in the [decisions](decisions.md).

To read it:

- `braid stats --by role --since 7d` prints the effective usage (tokens weighted by each model's price, caching included) by role, braid, strand, thread, model or day; `--window` adds the points of the weekly allowance each row took. A line under the table says how much of it has no programme. If you traced several projects before braid matched programmes by project, `braid trace repair` shows what was filed under another project's programme and `--write` corrects it after a backup ([tracing](cli.md#tracing)).
- `braid stats --metrics` prints the figures that say how the work flows: the coordination ratio, cache hit rate, cold re-reads, cost per merged strand, flow times, the messages between the PM and the coordinators per merged strand, and the burn rate. A figure with no source prints `no data` and why, never 0. The coordination ratio is the PM's and the coordinators' usage per unit of all other work; what it counts, what the figures leave out and how to read them is in [reading the figures](cli.md#reading-the-figures).
- The board's **Metrics** page shows the same on four tabs: Overview, By braid, Thread trace and Control ([the board](board.md#metrics)). `braid trace mark "size valve on"` adds your own marker to its charts.
- To tell whether a change helped, save the period before it (`braid stats baseline save "before the size valve" --since 2026-11-23 --until 2026-11-29`: seven days, the 29th included) and later run `braid stats compare "before the size valve"`, or use the Control tab. The verdict is better or worse only when the daily ranges don't overlap and the difference is beyond the baseline's own noise; otherwise it says can't decide. Baselines are kept in `~/.braid/baselines.json`.
- `braid stats sql "<select>"` runs one read-only query for anything else.

## Questions and answers

When a coordinator or the PM needs you, it opens a request with `braid ask` and then asks in chat, in its turn's last message: the question, the request's name (`yellow-bear-7f3k`: two words you can say, then the four characters of its code `q-7f3k`) what the answer unblocks, and the options as lettered answers, the recommended one first, which the request also stores, with a context that reads on its own, without the chat (every request and handover has one; waits need none). `braid requests` and the board say the same for each open request, derived from the briefs and the record (`blocks 0072/B, 0072/C · decide`; `do` for something only you can do outside braid, such as a token or a repository setting; `merge` for a PR; `FYI` for something only to see, which blocks nothing). No dialog blocks the thread. The request lives on the branch `braid-records` with its whole history: who asked and for whom, when it was answered, withdrawn with a reason, or met (its "done when" held, such as a PR merged), the answer, and who answered, you or the PM with its reason. An item can hold several open questions at once, each with its own name; a new one never closes an older one. Reply in the asking thread, or name the request in any thread, by voice too: "yellow bear a" answers it while it is open, and a lone letter is recorded as that option's text. The agent records your reply with `braid answer <name>`, says in one line what it understood and what it will do next, and goes on without waiting, so you can correct a misread answer at once. `braid answer` takes the name in any case and punctuation (`yellow bear`, `Yellow-Bear-7F3K.`), the four characters or the old code. `braid requests` lists the open ones, `braid requests <name>` one with its history, `--closed` the closed ones; the board shows each with its name, what it blocks and a link to the asking thread, and the item's Requests tab lists the answered ones under Decided with the answer, and the other closed ones under Closed ([the board](board.md#requests), D96 to D99 in [decisions](decisions.md)). A coordinator that waits for another braid or for a time opens its request with `--to <braid number>` or `--done-when braid:<n>|time:<iso>` and ends its turn: the running board wakes it once when the condition holds, reminds the one it waits for, less and less often (that coordinator can say when it expects to get to it with `braid eta <name> 2h "<why>"`; the request's details then show "expected by") and nudges a coordinator that stopped with nothing open ([wakes, reminders and nudges](board.md#wakes)). The request's text is the short line the board shows; the chat message carries the full question. Every coordinator and PM message to you ends with one marker: `✋ <what is needed>`, `⏳ Waiting for <what>` or `🟢`.

You can also answer on the board: the [Questions panel](board.md#the-questions-panel) lists every open question of every project (and [what broke](board.md#what-broke) that only you can act on), one line each and grouped by project and programme or braid (switch the grouping to kind, urgency or none, and filter or search; a programme card's count chip opens the panel filtered to it), and a click on a likely answer, or one line of your own, records it and wakes the asking thread (on a phone a tapped button only picks, and a second tap on Send sends it, [so a slipped tap sends nothing](board.md#on-a-phone-one-tap-never-sends)). An answer can be changed later, also after the agent acted on it: tell the agent, or run `braid answer <name> "<new answer>" --change`. braid shows whether the agent was told the old one and whether its PR merged, tells it what changed, and undoes nothing. A request you don't want to answer you can [dismiss](board.md#acknowledge-and-dismiss) (the asker is told once), and an FYI you can acknowledge; one you can't answer yet, or a whole programme, you can [snooze](board.md#snooze) until a day (⏰, or `braid snooze`): it leaves the list and the pushes, its asker is told once, and it comes back by itself; on a phone the Board | Requests switch under the project selector opens the questions on their own.

## See the board

Run `braid board` in your own checkout of `main`. It reads each item from its own branch, so a strand whose PR braid handed to you for your merge shows "Merge PR #N" on its card, and Done once you merged it: Done is read from the merged PR, and braid commits nothing on a PR's branch to say so ([lifecycle](braids-format.md#lifecycle)). Its lanes, Held for held or paused braids among them, show how far the work is, and the marks on the cards and the Questions panel show what waits for you or broke; it can also act: Start launches a braid's coordinator, Open thread opens an item's T3 thread, the Questions panel takes your answers, and Merge asks the coordinator that handed over the PR to merge it (the board never merges itself). Ask `braid` for anything else. You don't wait for a click: the board saves it, sends it behind the page and shows what is still going out ([outgoing clicks](board.md#outgoing-clicks)). `braid board --demo` shows it on sample data. What the lanes mean: [the attention board](board.md). With `braid notify setup` the running board pushes to your phone over ntfy what is newly yours in the Questions panel (a request to you, the PM's forward or question, a merge that is yours, an alarm no agent acted on), each push with a Thread button for its thread where T3 names one; a lane moving alone never pushes (a braid Done that no PM runs still does); to get the pushes without a board window open, [run the board at login](board.md#run-the-board-at-login). `braid t3 login` signs the board in to T3 once, so that it stops threads on a hold or a limit pause and hears T3's events ([first sign-in](board.md#first-sign-in-and-checking-it)); without it the board works through the `t3` command line. With a Claude provider in `models`, the board also warns when the Claude Code settings `BASH_MAX_TIMEOUT_MS` or `subagentPromptCacheTtl` are lower than agents need for long waits ([Claude wait settings](board.md#claude-wait-settings)).
