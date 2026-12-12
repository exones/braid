# Development

How to build, test and verify braid from a checkout. braid is a strict TypeScript CLI on Node.js, ESM, compiled to `dist/`; PowerShell provides the build and verification automation. GitHub hosts the source and Actions; npm (`@exones/braid`) is the package registry ([npm distribution](npm-distribution.md)). Project facts and limits for agents are in [AGENTS.md](../AGENTS.md); how work is planned, reviewed and merged is in the [workflow](../.agents/skills/braid/references/workflow.md).

## Requirements

- Node.js `>=26.13.0 <27`.
- PowerShell 7.6 or newer (`pwsh`).
- Pester 5.5 or newer for the PowerShell tests: `Install-PSResource -Name Pester -Version 5.7.1 -Scope CurrentUser`. CI installs it when the runner lacks it.

`.tools/`, `node_modules/`, `dist/` and `.braid/` are gitignored. `.agents/` skills and `epics/` evidence stay tracked.

## Node.js toolchain

A compatible `node` already on `PATH`, with the npm that shipped in that same install, is used as-is. A version-manager launcher such as Volta's counts too: the runtime it points to (`process.execPath`) is what gets checked and used. With Volta, `package.json` pins `"volta": { "node": "26.13.0" }`, so `node` inside this checkout is already the right version.

Otherwise, on Windows, the installer reuses or downloads the official Node.js `26.13.0` archive into `%LOCALAPPDATA%\braid\toolchains`. `BRAID_TOOLCHAIN_DIR` can name an absolute alternate root; it does not change the pin or the checksums. The installer does not replace the system Node.js, and it does not read, migrate or delete a checkout-local `.tools/` directory.

From the repository root:

```powershell
$nodeDir = pwsh -NoProfile -File .\scripts\Install-NodeToolchain.ps1
$env:Path = "$nodeDir;$env:Path"
node --version
npm ci
npm run verify
```

The installer writes progress to stderr and only the toolchain directory to stdout. `node --version` prints the selected Node.js version: any compatible 26.x already on `PATH`, or `v26.13.0` for the Windows fallback.

That fallback downloads `https://nodejs.org/dist/v26.13.0/`, checks the archive SHA-256 against that directory's `SHASUMS256.txt`, and also requires the checksum pinned in `scripts/Install-NodeToolchain.ps1`. The published directory is `node-v26.13.0-<platform>` (`win-x64` or `win-arm64`). A later run reuses it offline when `node.exe`, the bundled npm and `.braid-toolchain.json` still match the pin, platform and archive hash. A relative `BRAID_TOOLCHAIN_DIR`, a corrupt completed directory, or a lock held longer than 120 seconds fails with the directory and the recovery step. The corrupt directory is left in place. Other versions are not replaced.

## Install policy

`.npmrc` sets `engine-strict=true`, `strict-allow-scripts=true`, `allow-git=none` and `allow-remote=none`. `npm ci` refuses a Node.js older than 26.13.0, an unreviewed dependency install script, a git dependency and a remote URL dependency. `npm run verify` can be launched by an older npm: `scripts/Verify.ps1` uses the same resolution as the installer and runs the npm that shipped with the selected Node.js.

## Running the CLI

After `npm run build`, run `node dist/cli.js <command>`, for example `node dist/cli.js help`. The commands and exit codes are in [the CLI reference](cli.md).

Focused tests: `npm run build && node --test test/<file>.test.ts`. Pester suites: `pwsh -NoProfile -File scripts/Test-Pester.ps1`. New PowerShell tests are Pester 5 suites under `test/pester/` (`*.Tests.ps1`).

## The gates

Both gates run `scripts/Verify.ps1`, which selects the toolchain first.

`npm run verify` is the offline quick gate, `gate.worker` in [BRAID.md](../BRAID.md): a worker runs it before every PR it opens and never runs the full suite locally. The picker's list is a suggestion and the worker decides: it runs `npm run verify -- -List` first, adds the tests its change reaches beyond imports, drops clear misses, runs the set with `npm run verify -- -Tests <files>` and names what it added or dropped in its report. When a shared file makes the suggestion every test, the same judgment applies (the tests of the files it changed and a few heavy users of the shared file), and CI runs the rest (D0123.1). `gate.braid` is `none`: a braid branch's PR into `main` runs no local gate, and CI runs the full suite on every PR (D0087.2). It runs:

1. Tracked Markdown relative links and heading anchors, using pinned `remark-cli` and `remark-validate-links`. The check runs with its working directory set to the repository being scanned. `inspiration/` and external URLs are excluded. Paths listed as frozen in `scripts/markdown-link-exclusions.json` (closed records kept as written) are not link-checked, but their text still is. A skill under `.agents/skills/<name>/` must not link outside its own folder, except to another braid skill, and must not name a path starting with `docs/`, `src/`, `scripts/`, `test/` or `../../` in backticks (the bare `docs/` is allowed): it is installed without this repository (D0119.1).
2. Tracked-text LF line endings and trailing whitespace, with `git grep` over index blobs and over the worktree, so a clean checkout and a local edit are both covered. Binary files and files whose `text` attribute is unset are skipped.
3. `npm run typecheck` (`tsc -p tsconfig.json --noEmit` and `tsc -p web/tsconfig.json --noEmit` for the board's web app), `npm run build` (`tsc -p tsconfig.build.json` and `vite build --config web/vite.config.ts`) and the tests [picked for the branch's changes](#which-tests-the-quick-gate-runs) (or only the files named with `-Tests`), run by `scripts/Test-Node.ps1` with `--test-concurrency` at half the cores so a gate leaves room for the board (no cap when `CI` is set). `npm run verify -- -All` runs every suite under `test/` instead.

On a machine where several gates may start at once, `braid gate` runs this gate with at most two at a time ([the CLI reference](cli.md)). CI runs `npm run verify:full` directly. The quick gate takes about 2 minutes for a leaf module (4 test files) and 8 to 10 minutes for a hub such as `src/braids/store.ts` (79 of 94 test files), measured on a loaded machine (0087/C); an agent waits for it once, with a limit of about twice that.

`npm run verify:full` (`Verify.ps1 -Full`) is what CI and the release workflow run. It runs every suite under `test/` (`npm run test`: `scripts/Test-Node.ps1` running `node --test --test-reporter spec test`, with the same cap) and adds the tooling tests and the package proof:

- `scripts/Test-Pester.ps1`, which runs the Pester suites under `test/pester/`. Among them:
  - `Test-DocsGate.Tests.ps1`: a disposable repository that must fail for a broken link or anchor, a CR line ending, trailing whitespace and a skill linking outside its folder (a braid skill may link to another braid skill), and a skill naming a repository-only path in backticks (`docs/…`, `src/…`, `scripts/…`, `test/…`, `../../`), and must pass for a broken link under a frozen path.
  - `Install-Policy.Tests.ps1`: real installs that `.npmrc` must refuse, with the scripted package under `test/fixtures/install-policy/`.
  - `Release-Workflow.Tests.ps1`: the trusted-publishing shape of `.github/workflows/release.yml` (see [npm distribution](npm-distribution.md)), with an edited copy per protected property that must fail and a missing or unreadable workflow that must fail too.
  - `Install-NodeToolchain.Store.Tests.ps1`: PATH precedence, shared-store reuse, checksum and metadata failures, concurrency, lock timeout and interruption, in disposable roots without downloading Node.js.
- `scripts/Test-Package.ps1`, which rebuilds, runs `npm pack --ignore-scripts`, installs that exact tarball in a temporary directory outside this checkout, and runs `braid --version` and `braid help` through the installed executable.

Run `verify:full` locally only on request or before a release, and when you change those tools, `.npmrc`, packaging or the release workflow. External skill validators are not part of either gate; run them when a change edits skill content.

Both stop on the first native command with a nonzero exit code and return that code. Dependencies must already be installed with `npm ci`. A dirty worktree is a pre-commit probe. GitHub Actions sets `BRAID_REQUIRE_CLEAN=1`, so the hosted pack must come from a clean checkout. The tarball and its provenance file are written to `artifacts/package/` and are not committed.

### Which tests the quick gate runs

`scripts/Select-Tests.ps1` picks them from the import lines, and prints each picked file with the import chain that picked it, or why it runs everything. The pick is a suggestion; the worker decides which tests to run:

- `npm run verify -- -List` prints the suggestion (each test with its reason, sorted, or the shared files that make it every test) and runs nothing else: no docs gate, typecheck, build or tests. `pwsh -NoProfile -File scripts/Select-Tests.ps1` prints the same.
- `npm run verify -- -Tests test/a.test.ts,test/b.test.ts` (comma-separated, no spaces, from the repository root: a space-separated list is rejected) runs the docs gate, typecheck and build as usual, then only those files, with no pick. A missing file fails at once with its name. `-All` still runs every suite.
- `-Base <ref>` (to `Verify.ps1` or `Select-Tests.ps1`) names the branch's base, for example the one `braid view <id>` shows; without it the base is guessed from the branch name as below. `braid gate` passes no arguments on, so the worker runs these forms directly.

- Changed files are those committed since the merge-base with the base branch (the braid branch `braid/<number>-<slug>` for a strand branch `braid/<number>/<letter>-<slug>`, else `origin/main`), plus staged, unstaged and untracked files. It reads local refs and doesn't fetch.
- A test is picked when it changed, or imports a changed file directly or through the modules it imports (`dist/<path>.js` stands for `src/<path>.ts`). `import type` lines don't count: the gate still typechecks everything. A test that reaches a module only by spawning `dist/cli.js` isn't picked for it; CI's full run catches that.
- Every test runs when `src/cli.ts`, `package.json`, `package-lock.json`, a `tsconfig*.json`, the root `BRAID.md` (a test parses it), `scripts/`, `test/support/` or `test/fixtures/` changed, when any other file it can't classify changed (such as `web/` or `.github/`), or when the base can't be found: the suggestion is then every test.
- When only Markdown, `braids/` or `docs/` changed, there is no typecheck, build or test; the docs gate still runs. When nothing changed since the base, it suggests no tests ("no tests: nothing changed since <base>") and the gate runs the docs gate only.

### Tests leave nothing behind and pin their git settings

`scripts/Test-Node.ps1` gives each run its own empty temp folder (`TEMP`, `TMP` and `TMPDIR`) and fails the run, naming what is left, when a test leaves a `braid-*` folder or file in it (other tools' caches there, such as T3's `t3code/compile-cache`, are ignored) (the leak check); the folder is removed afterwards. A test that makes temp dirs or runs git imports `test/support/git-pin.ts` first, so a file run directly (`node --test test/<file>.test.ts`) behaves the same: it pins `core.fsmonitor=false`, `gc.auto=0`, `maintenance.auto=false`, `core.fscache=true` and `core.preloadindex=true` through `GIT_CONFIG_COUNT`/`KEY`/`VALUE` for the process and every git it spawns (a global fsmonitor setting no longer starts a `git fsmonitor--daemon` per temp repo), and removes the temp folders its `mkdtempSync` calls made when the process ends. Under the runner that exit cleanup is off, so the leak check sees a test that forgot its own cleanup; each test removes its folders itself (`after` or `try/finally`). `test/git-pin.test.ts` fails when a test file that makes temp dirs or runs git doesn't import the pin.

## Measuring braid

How fast braid's read commands are, and that their output stays the same, is measured by three scripts under `scripts/` and guarded in CI by a process budget. The commands are the ones in `scripts/braid-commands.mjs` (`--version`, `help`, `limits`, `decisions`, `check`, `view`, `autonomy`, `requests`, `facts`, `status`, `inbox --no-fetch`, `list`, each with a fixed argument set; `log` and the other writing commands are not reads and are not in it). They need `npm run build` first.

- **Process counts.** With `BRAID_TRACE_PROCESSES=<file>` set, every `git` and `gh` process the CLI starts appends one line (`git cat-file --batch`, `gh pr list`) to that file. Unset, nothing happens. It is counted in `src/braids/processtrace.ts`, called from `gitio.ts` and `github.ts`.
- **A large test project.** `node scripts/make-braid-fixture.mjs --out <empty folder>` builds a read-only project about three times this repository's size from a seed: 450 braids (about half with strands), 1500 inbox entries, about 1000 request records, braid 0150 with six strands on branches with a history each, a local bare `origin`, no GitHub remote. The same seed gives the same commit ids; `--scale 0.05` makes the small one the budget test uses.
- **Timing.** `node scripts/measure-braid.mjs run (--repo <path> | --fixture) --build A=dist/cli.js --build A2=dist/cli.js --runs 10 --out result.json` runs every command in a fresh process, the builds interleaved in a seeded random order, and prints per command the median, min–max and run count per build and the git and gh processes it starts (counted in one extra traced run, never a timed one). Give the same build twice (A, A2) as the A/A run: the difference between them is the noise, and `table` and `compare` call a change real only when the ranges are apart and it exceeds both that noise and the threshold (10%, `--threshold`); "same" needs the medians within `--bound` (5%) and the noise under it; else "can't decide". Under 5 runs a verdict is marked indicative, under 3 it is none. A command whose median passes `--slow-after` seconds stops at `--slow-runs` runs. The result file records the readiness: commit of each build, repository heads, CPU use per round, the node, git, gh and claude processes running, free disk. `--wait-quiet 25,10` waits up to 10 minutes before each round for the CPU to fall under 25%; `--max-cpu` refuses to start on a busier machine. A generated fixture runs with an empty home folder and without T3 on the PATH (with one, `braid status` asks the running T3: one more `git` process and a slower read, which would make the same fixture count differently on two machines); `--repo` keeps your `gh` login. `node scripts/measure-braid.mjs compare before.json after.json` puts two results side by side. Measure on a quiet machine: on a shared one small differences come out as "can't decide".
- **Output check.** `node scripts/compare-braid-output.mjs (--repo <path> | --fixture) --old <old>/dist/cli.js --new dist/cli.js` runs each command with both builds on the same state and compares standard output, standard error and the exit code (the old build runs twice, and its two reads must match). A build to compare against is a copy of `dist/` with the `package.json` beside it, or a build of an older commit, in a folder that reaches `node_modules`. Ages that grow between two runs (`64d`, `3m ago`) are folded by a named rule (`NORMALISE_RULES` in `scripts/braid-commands.mjs`; the rules that changed something are listed) only when both outputs hold the same ages in the same places, in the same unit and at most 1 apart; an age off by more, in another unit or in another place is a difference. No line is dropped. Exit 0: all identical; 1: one differs, with its first differing lines; 3: one can't be decided (both printed nothing, a build did not start, the old reads differ). Besides the read commands it runs the failing and refusing ones (`EDGE_COMMANDS` in `scripts/braid-commands.mjs`: an unknown command, no arguments, `--help`, a missing or malformed id, a wrong option), which must print the same words and exit with the same code.
- **Startup.** `src/cli.ts` imports no command module at the top: each command is loaded by a dynamic `import()` when it runs, so `braid --version` loads 6 modules, `limits` 14 and `decisions` 23, not the 165 of the whole CLI, and the error classes load only when an error is caught. A new command is imported inside its branch of `dispatch` or `dispatchMain`, never at the top of `cli.ts`, and a module a command shares with many others (`commands/usage-error.ts`, `commands/args.ts`, `trace/event-kind.ts`) imports nothing heavy: one `import` of the listing, GitHub or board code from there puts it back on every command. `run` in `cli.ts` is therefore async. `run/floor.mjs` of braid 0152/B times a command against `node -e ""` in the same interleaved rounds. Node's compile cache (`module.enableCompileCache()`) was tried on top and left out: its gain was inside the noise.
- **One process for many objects.** A read command starts a fixed number of `git` processes, however many braids, branches or inbox entries there are: the inbox entries and a branch's briefs are read with one `git cat-file --batch` (`blobTexts` in `src/braids/gitbranch.ts`, `prefetchBriefs` in `src/braids/branches.ts`), the `braids/` trees of all braid and strand branches with one `git rev-parse` and one `git diff-tree --stdin` against the empty tree (`prefetchTreeListings`), and the preset files and `BRAID.md` of `origin/main` with one `git ls-tree` and one `git cat-file --batch`. The Done dates read the whole history with one `git log -M -l0 --name-status` and the versions with one batch (`prefetchDoneDates` in `src/board/done.ts`); only a brief that was added in a commit that also deleted or renamed a file, the one case where a rename source can have been paired with another file, is asked of `git log --follow` by itself. `facts` and `recap` read the briefs and logs at the PR head with one batch each. A reader that needs a file the batch did not give reads it by itself, so a missing or unreadable object fails with the message it always had; `facts` and `recap` read a missing file as empty, as `git show` did. A new reader of many objects uses these, never a `git` process per object.
- **The process budget.** `test/process-budget.test.ts` runs each command on the small fixture and fails when one starts more `git` or `gh` processes than its budget in the test, naming the command. The budget is exact: a command that starts fewer processes than its budget fails too, saying to lower the budget, so a gain is locked in in the same PR and can't quietly come back. Timings are not asserted in CI: shared runners are too noisy for that.

## Continuous integration

`.github/workflows/ci.yml` runs `npm ci` and `npm run verify:full` on `windows-latest` and `ubuntu-latest` with `shell: pwsh` and Node.js `26`, for pull requests and for pushes to `main`; a push to a braid or story branch (`braid/<number>-<slug>`) starts no run, since the PR runs test the same code (`braid wait` answers a merge on a braid branch from the merged strand's PR run, D71). A push to `main` that only changes files under `epics/` (past records) or `braids/` (briefs, reports and logs) doesn't run CI. Setup-node puts that runtime on `PATH`, so CI uses it instead of the shared Windows store. The job fails if `pwsh` is older than 7.6.0. A pull request whose changes are all under `braids/` or `epics/` (a plan, brief, log or report) takes a fast path (D58): the full suite is skipped, and the job runs `scripts/Test-PlanDocs.ps1` instead, which is `braid check` plus the offline relative-link check on the changed Markdown files, after `npm ci` and `tsc` (D0112.1). Run it locally on a plan-only change: `npx tsc -p tsconfig.build.json`, then `pwsh -NoProfile -File scripts/Test-PlanDocs.ps1 -Base origin/main`. The check names are unchanged and always report. Verification requires a clean checkout and uploads `artifacts/package/` as a workflow artifact. That upload is not a GitHub Release and not an npm publication.

On Windows the job sets `TEMP` and `TMP` to a folder under `$RUNNER_TEMP` (on D:) before setup-node and `npm ci`. The hosted runner's default temporary folder is on the slow C: drive, and the tests create thousands of small files and Git repositories there; the 0057/A spike measured `node --test` 13–21% faster in paired runs with the move. The two slowest test files are split in two so the test runner can run the halves on separate threads: `done.test.ts` and `done-merge.test.ts` share `test/support/done-fixtures.ts`, and `start.test.ts` and `start-clean.test.ts` share `test/support/start-fixtures.ts`.

The workflow uses pinned checkout, setup-node and upload-artifact actions and the runner's PowerShell installation. It needs no T3 access, private infrastructure or npm publishing credentials. `.github/workflows/release.yml` is a manual dispatch and is not part of the pull-request gate.

## Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), and PRs are merged with merge commits. Run `npm run verify` before every PR. Keep code and scripts cross-platform: CI runs on Windows and Ubuntu.
