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

## Continuous integration

`.github/workflows/ci.yml` runs `npm ci` and `npm run verify:full` on `windows-latest` and `ubuntu-latest` with `shell: pwsh` and Node.js `26`, for pull requests and for pushes to `main`; a push to a braid or story branch (`braid/<number>-<slug>`) starts no run, since the PR runs test the same code (`braid wait` answers a merge on a braid branch from the merged strand's PR run, D71). A push to `main` that only changes files under `epics/` (past records) or `braids/` (briefs, reports and logs) doesn't run CI. Setup-node puts that runtime on `PATH`, so CI uses it instead of the shared Windows store. The job fails if `pwsh` is older than 7.6.0. A pull request whose changes are all under `braids/` or `epics/` (a plan, brief, log or report) takes a fast path (D58): the full suite is skipped, and the job runs `scripts/Test-PlanDocs.ps1` instead, which is `braid check` plus the offline relative-link check on the changed Markdown files, after `npm ci` and `tsc` (D0112.1). Run it locally on a plan-only change: `npx tsc -p tsconfig.build.json`, then `pwsh -NoProfile -File scripts/Test-PlanDocs.ps1 -Base origin/main`. The check names are unchanged and always report. Verification requires a clean checkout and uploads `artifacts/package/` as a workflow artifact. That upload is not a GitHub Release and not an npm publication.

On Windows the job sets `TEMP` and `TMP` to a folder under `$RUNNER_TEMP` (on D:) before setup-node and `npm ci`. The hosted runner's default temporary folder is on the slow C: drive, and the tests create thousands of small files and Git repositories there; the 0057/A spike measured `node --test` 13–21% faster in paired runs with the move. The two slowest test files are split in two so the test runner can run the halves on separate threads: `done.test.ts` and `done-merge.test.ts` share `test/support/done-fixtures.ts`, and `start.test.ts` and `start-clean.test.ts` share `test/support/start-fixtures.ts`.

The workflow uses pinned checkout, setup-node and upload-artifact actions and the runner's PowerShell installation. It needs no T3 access, private infrastructure or npm publishing credentials. `.github/workflows/release.yml` is a manual dispatch and is not part of the pull-request gate.

## Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), and PRs are merged with merge commits. Run `npm run verify` before every PR. Keep code and scripts cross-platform: CI runs on Windows and Ubuntu.
