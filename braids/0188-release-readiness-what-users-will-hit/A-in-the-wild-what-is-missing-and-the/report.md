**Research: what will a stranger hit when they install braid from the README and use it in their own repository with their own agents, and what does a public release still lack?** — answered for Windows (walked), partly answered for Linux and macOS (desk walks)

**Answer:** A stranger is very likely (80–95%) to need help before their first braid runs. The install itself works on Windows once its prerequisites are there (measured), and Node 26 is less of a barrier than it looked: it is the current LTS and the default download on nodejs.org and Homebrew [S20, S21, S22]. Six things stop them, though:

1. braid is not on npm in its current form [S18].
2. The README's install path needs a 207 MB clone and PowerShell 7.6, which no OS ships by default [S29, S30, S31].
3. Nothing tells them to install T3 Code (0.1.2 or later), sign in to a provider, or which provider names go in `BRAID.md`'s `models` [S1, S7, S38].
4. The `BRAID.md` template passes `braid check` with placeholder gate and models values (measured).
5. Several messages point the wrong way: no Node gives an error about a board task the stranger doesn't have (measured), and "T3 is not running" is printed when T3 isn't installed (measured).
6. Programmes and waits do nothing without a running board, and the Quick start doesn't say so [S2].

The release itself still lacks npm publication, a changelog and version story (0101), a security policy, contributing and support files, a known-limits page, outsider docs, and a code check on what goes onto the public record branches.

Confidence in the basis: high for Windows (two walks on a scratch profile) and for the versions and T3 feature dates (primary sources, T3's source read at its tag). Medium for Linux and macOS: desk walks, no container or VM was allowed. Low for the base rate: one small study [S54] and one vendor survey [S55] put the share of developers who give up on a hard setup at about 15 to 35%.

## How this was answered

- **Frame.** The decision fed is what 0100 (braid init and braid skills install), 0101 (Versions and updates) and 0102 (Release candidate) must hold, plus any new braid. The sub-questions were:
  1. Does the README's install work on a clean profile?
  2. What does the first run do without T3, a board or GitHub?
  3. What does this machine's setup hide?
  4. Which release gaps are open?

  The candidate main blockers were (a) the prerequisites (Node 26, pwsh), (b) T3 and provider sign-in, and (c) missing release hygiene. Finding: (b) and (c) dominate. (a) holds only for Linux users on distro Node, who get Node 18 to 24 from apt [S23, S24], and for every OS on pwsh.
- **Walks.** Windows 11, on a scratch profile in a folder with a space in its path, with `PATH` cut down to Git, `gh`, pwsh and one Node image: [install](run/walk-windows-install.md), [first run](run/walk-windows-first-run.md). The installer script was walked by its steps, not run whole, because its board-service stop reaches the real per-user scheduled task. Not walked, because they reach the real keyring, browser or T3: `braid t3 login`/`status`, a real `braid board`, `braid board service`. Linux and macOS are desk walks, marked `inferred:`. A real braid end to end (T3, a provider, GitHub) was not walked.
- **The known bad case** (no Node 26 on PATH) was caught: with no Node at all, the installer stops with a confusing error. Node 22 in the checkout gets a clear `EBADENGINE` refusal (from `.npmrc`). The npm tarball on Node 22 or 24 installs with only a warning, and `braid list` runs.

## Ranked hiccups

Ranked by likelihood × how blocking. Likelihood uses the researcher's terms. Evidence: **M** is measured in a run/ note, **C** is code or doc (file:line or a source id), **I** is inferred.

| # | Step | What the stranger sees | Likelihood | Blocking | What we can do | Size | Feeds |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T3 and agents | README Quick start step 3 says only "open the repository as a T3 project". Nowhere does it say how to install T3 Code, that 0.1.2 or later is needed (`t3 thread start --branch`, [S38]), or that a provider must be installed and signed in first [S34]. Workers, reviewers and researchers are T3 subagents (SKILL.md:78, [S8]); without T3 nothing launches. (C, I) | almost certain | yes | A requirements section naming T3 ≥ 0.1.2 and its install links [S32]; `braid doctor` reads `t3 --version`; the skill's setup check refuses with that line | M | 0100, 0102 |
| 2 | Install | The current CLI is not on npm: `latest` is the older 0.1.0 [S18]. The stranger clones 207 MB, waits 56 s, then runs a pwsh script that builds from source (about 2 min). (M) | almost certain | no (works, but heavy) | Publish the current CLI; `npm i -g @exones/braid` then `braid skills install` | L | 0102, 0100 |
| 3 | Install | PowerShell 7.6 is required by the only install path (Install-Skills.ps1:38). It is not on any OS by default: Windows ships 5.1, Ubuntu's repository has none, macOS needs a .pkg [S29, S30, S31]. (C, I) | very likely | yes | `braid skills install` in Node, so install needs no pwsh (0100 has it); until then, the README names the install per OS | M | 0100 |
| 4 | BRAID.md | `models` wants T3's provider instance names and model ids, "as the host lists (in T3: `orchestrator_capabilities`)" [S7]: a tool only an agent can call. Braid's own `BRAID.md` uses a custom instance name. (C, I) | very likely | yes, at the first launch | `braid init` fills `models` from the providers T3 lists; the template names the default instance names | M | 0100 |
| 5 | BRAID.md | The template copied as the README says fails `braid check` on 2 placeholders (`autonomy`, `docs.update`) and passes `gate.worker: <command …>` and every `models` placeholder. A worker later runs a placeholder as the gate. (M) | likely | yes, later | `braid check` refuses any `<…>` placeholder; `braid init` writes real values | S | 0100 |
| 6 | Install | With no Node, Install-Skills.ps1 stops after 68 s with "'npm' is not recognized", plus "the installed braid could not stop the board task" and "the board task was not stopped: if you have one, the board is still running". Nothing names Node 26. (M) | likely (Node 26 is the default download now [S21], but apt gives 18–24 [S23, S24]) | yes | A preflight at the script's start: node ≥ 26.13, npm, git, gh, each with one line on what to install; no board lines when no task exists | S | 0100 |
| 7 | Install (npm, later) | The npm tarball installs on Node 22 and 24 with one `EBADENGINE` warning and runs (M); npm's engines field only warns [S25]. Commands that need Node 26 then fail at runtime with whatever error they hit. The `<27` bound will also refuse Node 27 when it becomes LTS [S20]. (M, C) | likely once on npm | sometimes | A Node version check at CLI start with a clear refusal; decide the engines range (is 24 LTS enough? measure) | S | 0102, 0101 |
| 8 | First braid, programmes | Wakes, reminders, nudges, limit pauses and pushes all need a running `braid board` ([S2], getting-started:158, 176–182). The Quick start doesn't mention the board, so a coordinator's wait or a PM's queue never moves. (C, I) | likely | yes, for programmes and waits | A Quick start step "run `braid board`"; `braid doctor` and the skills warn when no board runs | S | 0102 |
| 9 | Claude agents | The two Claude Code settings agents need (`BASH_MAX_TIMEOUT_MS`, `subagentPromptCacheTtl`) are in getting-started, not the Quick start; the board warns only once it runs [S6]. Without them, long gates move to the background and sessions break. (C, I) | likely for Claude users | not at first; sessions fail later | A Quick start line; `braid doctor` checks them (the board already has the code) | S | 0100 |
| 10 | First run | The T3 note says "T3 is not running ('t3' is not recognized … ,\n)" when T3 isn't installed (M: run/walk-windows-first-run.md, `braid status 0001`; C: the line is built at board/t3.ts:425). | likely | no | Tell "not installed or not on PATH" (with the install link) apart from "not running" | S | 0100 |
| 11 | First run | `braid check` says "braids OK" with no `BRAID.md`, while `braid status` says not ready for the same reason. (M) | likely | no (misleading) | `check` reports readiness too, or `braid doctor` is the one answer | S | 0100 |
| 12 | Help | `braid --help` is 91 lines and 35 KB, many entries a paragraph long. (M) | almost certain | no | A short grouped help and `braid help <command>` | S–M | 0102 |
| 13 | Install | On the checkout path: "10 vulnerabilities (9 moderate, 1 critical)", a deprecation warning, an npm upgrade notice and 27 build warnings. All the vulnerabilities are devDependencies: `npm audit --omit=dev` finds 0. (M) | almost certain on the checkout path | no, but alarming | Gone with an npm install; meanwhile `npm ci --no-audit --no-fund` and quieter build output in the script | S | 0100 |
| 14 | Providers | Cursor's CLI is now Grok Build, with a paid plan and Node 22.13+ [S39, S57]. braid's README, skills targets (`~/.cursor/skills`) and reviewer model name Cursor. Claude Code needs a paid plan [S40], Codex a ChatGPT plan or an API key [S42]. (C) | likely | for the role it fills | The README names what each provider needs and that any one of them is enough; `models` per role says which roles need which | S | 0102 |
| 15 | Install, Linux | `npm install -g` with a distro Node needs root, and EACCES follows; npm's own advice is a version manager [S27]. (I) | likely on Linux | yes | One line in the README's Linux steps | S | 0102 |
| 16 | Install | The skills go into seven folders, `.cursor`, `.codex` and `.gemini` included, also when that agent isn't installed (M). | almost certain | no | Install for the providers present (0100 says so) | S | 0100 |
| 17 | GitHub | A GitLab remote gets the same line as a missing `gh` login, "make sure this repository is on GitHub" (M, readiness.ts:9). The README never says braid is GitHub-only; `gh` supports only GitHub.com and GitHub Enterprise [S44, S45]. Thread titles use the GitHub repository's name (SKILL.md:33). (M, C) | unlikely (most users are on GitHub) | yes for them | Say GitHub-only in the requirements; a refusal naming the remote's host | S | 0102 |
| 18 | Board, macOS and Linux | `braid board service` is Windows-only (service.ts:351). Linux has a systemd recipe in board.md; macOS has nothing [S6]. (C) | likely on macOS | no (a terminal board works) | A launchd recipe, or `board service` per OS | M | new (after 0102) |
| 19 | Board, headless Linux | The T3 sign-in token lives only in Secret Service on Linux; a headless host has no sign-in, so holds can't stop running threads (secret.ts:1–8, [S6]). (C) | unlikely | no (falls back to the `t3` CLI) | A known-limits line | S | 0102 |
| 20 | Record branches | On a public repository `braid-requests`, `braid-inbox` and `pm/<slug>` are public. Refused by code: a hold's words and what it waits for (local paths, user and host names, Tailscale names, IPs: `checkHoldText`, holds.ts:494–500, called at holds.ts:575 and 654 and for the board's Hold at board/switch.ts:61), and a drop's `--why` (local paths, user and host names via `scrub`, commands/moves.ts:132–148). Rewritten rather than refused: the cleanup request's reasons (`scrub`, braids/cleanup-request.ts:189 and 242), a T3 question mirrored as a request (board/t3-requests.ts:64) and the queue line's text (commands/queue.ts:137). Not checked: `ask`, `answer` and `handover` (commands/requests.ts: line 63 only asks for "no local paths, user names or host names" in its usage text), `note` (commands/inbox.ts) and `notify send` (commands/notify.ts, a push to an ntfy server, not a record branch); a search of `src/` for `scrub(`, `privateIn(` and `checkHoldText(` finds no call in those three files. (C) | likely for public repositories | no (a privacy risk) | Say it in the README; run the hold check (`checkHoldText`) on `ask`, `answer`, `handover` and `note`, and decide about `notify send` | S–M | 0093, 0102 |
| 21 | Updating | Updating means running Install-Skills.ps1 again from a checkout, on every machine; nothing tells a machine it is behind [S2, S15]. (C) | almost certain after the first weeks | no | `braid update`, version mismatch shown (0101 as planned) | L | 0101 |
| 22 | Failure and recovery | There is no `braid doctor`; recovery is spread over the skills' "resuming" reference, `braid clean` and board.md. Four of the six comparable tools ship a doctor [S40, S49, S50, S52]. (C) | likely | no | `braid doctor`: prerequisites, versions, T3, `gh`, board, Claude settings, `BRAID.md` | M | 0100 (0101 adds versions) |
| 23 | Limits | Usage limits pause agents only with a running board; unknown usage never pauses [S2]. A stranger on a small plan hits a weekly limit mid-braid. (I) | likely | no | A known-limits line; a Quick start note on the board | S | 0102 |
| 24 | Demo | The demo's sample error names the old status words "Outline, To Do, In Progress, Done" (M, board/demo.ts:644). | certain (in the demo) | no | Update the string | S | any |

What works as documented (M): cloning and building from a path with a space; `npm install -g` into a user prefix; the version and exit-code checks; the skills install; `braid list`, `new`, `view`, `status`, `requests` and `limits` without T3 or a remote, each with a readable line; `gh` signed out ("run gh auth login"); `braid board --demo` serving its page and refusing a foreign Host (403).

## Hidden setup

What this machine has that a stranger's doesn't, what breaks without it, and the evidence.

- **Volta.** The installer replaces a Volta `braid` shim, because `volta run` turns every non-zero exit into 126 (Install-Skills.ps1:228–252). Without Volta nothing breaks; with Volta and a later reinstall, the shim comes back until the installer runs again [S2]. The walk ran without Volta and the codes were right (`braid wait 9999` gave 2, M).
- **The board service.** Task Scheduler, Windows only (service.ts:351). The installer stops and starts it through `braid board service stop|start --if-installed`, which off Windows prints nothing (service.ts:345). Without it there are no pushes, wakes or pauses while no terminal board runs [S6].
- **The keyring.** One entry per OS user (service `braid`, account `t3`), not per profile folder or board (secret.ts:7–8). Two boards or two T3 installs of one user share one sign-in (I). On headless Linux there is no store (secret.ts:4).
- **T3 versions.** braid needs `t3 thread start --worktree --branch` (T3 0.1.2+), the orchestrator MCP tools (0.1.0+) and the `settings:write` scope for Full access (0.1.0+) [S38]; its comments pin T3 0.1.13 (oauth.ts:19). Nothing checks the version. The `t3` CLI is looked up at `~/.t3/bin/t3`, else on PATH (board/t3.ts:140–141). T3's CLI-only install puts `t3` in `~/.local/bin` [S34], which works only if that folder is on PATH (I).
- **PowerShell 7.** Required by Install-Skills.ps1 (line 38) and every repo script; Windows ships 5.1 only [S31]. The CLI itself runs no pwsh (a search of `src/` finds only `cmd.exe` on Windows).
- **Paths with spaces.** Fine: the clone, build, install and first run all ran under a folder with a space (M).
- **Non-GitHub remotes.** Not supported: `gh` for every PR read (src/board/github.ts:1); a GitLab remote reads as "GitHub can't be read" (M).
- **Monorepos.** `braids/` sits at the repository root, one per repository; getting-started has a large-repo section (merge gate, `ci: all`, caches) [S2]. Untested here (I).
- **Private forks.** The record branches are pushed to `origin`. A fork of a public repository keeps them in the fork (I). A private repository keeps them private, but its own CI may run on those pushes; braid's own CI has a braids-only path for that (getting-started:60).
- **No T3 at all.** `braid launch` only prints the `delegate_task` input (launch.ts:1–3). The coordinator skill handles a missing T3 only for its own handover (SKILL.md:45); workers can't be launched (I).
- **Codex or Cursor only.** The skills install for both; `models` must name their T3 instances. The Claude-settings warning is skipped without a Claude provider [S6]. `braid usage` reads T3's own database, so it covers them [S1]. Cursor is now Grok Build [S39] (C, I).
- **`.npmrc` `engine-strict=true`.** It protects only npm commands run inside the checkout (M: Node 22 refused). The npm tarball has no such guard (M).
- **A maintainer's secret-manager link.** `.infisical.yaml` at the root and `scripts/Publish-Npm.ps1` read the maintainer's secret store [S3, S19]. They are meaningless to a stranger and part of the "what is braid's, what is the maintainer's" line.
- **`gh` signed in, and its scopes.** `gh auth login` asks for `repo`, `read:org` and `gist` [S43]; braid needs at least `repo` (I).

## Release gaps

| Gap | State | Evidence | Size |
| --- | --- | --- | --- |
| Licence | closed | LICENSE (MIT), `license: MIT` in package.json, GitHub reads it as MIT [S19] | — |
| Security notes on the board token and remote access | partly: the detail is in board.md (token, Host checks, Tailscale owner-only, HTTP only) [S6]; no SECURITY.md, no reporting channel [S19]. Five of the six comparable tools have a security policy [S53] | S6, S19, S53 | S |
| Privacy of the public record branches | open: holds (holds.ts:494–500) and drop reasons (moves.ts:132–148) are refused by code; `ask`, `answer`, `handover` (requests.ts) and `note` (inbox.ts) are not checked (row 20); 0093 (nothing personal in what agents publish) is To Do on its branch [S16]; the README doesn't say the branches are public | S12, S16 | M |
| Telemetry | closed in substance: braid sends nothing; tracing is local and opt-in [S2]. No one-line statement in the README; comparable tools document theirs and an opt-out [S41, S44, S48, S51] | S2 | S (a line) |
| Support | open: issues on, discussions off, no SUPPORT.md or issue templates [S19] | S19 | S |
| Docs for outsiders | open: the README's feature list is one long list of paragraph-length items; the Quick start lacks T3, providers, the board and the Claude settings; getting-started is a reference (rows 1, 4, 8, 9) | S1, S2 | M–L |
| Install from npm on Windows, macOS, Linux (0102) | open: `latest` is 0.1.0, an older CLI [S18]; release.yml prepared, trusted publisher and 2FA never verified [S3] | S3, S18 | L |
| First run and getting started that work for a stranger (0102) | open: rows 1 to 12 | this report | M |
| A licence and contributing notes (0102) | licence closed; contributing partly: a README section and docs/development.md, no CONTRIBUTING.md [S19] | S1, S19 | S |
| Versioning, a changelog and a release workflow (0102, 0101) | open: version 0.2.0 by hand, no CHANGELOG, no tags; release.yml exists [S3, S15] | S3, S15, S19 | L (0101) |
| A clean-machine test of the skills install (0102) | partly: this Windows walk; `scripts/Test-Package.ps1` installs the tarball outside the checkout but not the skills; no Linux or macOS run; CI has no macOS [S17] | S17, run/ | M |
| Known limits (0102) | open: no page (rows 17 to 19, 23) | search of docs/ | S |
| What is braid's and what each project customizes (0102) | open: presets, `autonomy/`, BRAID.md and AGENTS.md lines are documented in several places, with no one list | S2 | M |
| Nothing personal in the repository (0102, 0093) | open: 0093 To Do [S16] | S16 | L (0093) |
| A Node version policy | open: engines `>=26.13.0 <27` is enforced only in the checkout; Node 27 goes LTS on the annual schedule [S20] | S4, S20, M | S |
| `braid doctor` | open | rows 22, 10, 11 | M |

## Proposed follow-up braids, in the order to run them

1. **Preflight and clear refusals** (extends 0100, S–M). Goal: every missing prerequisite gives one line naming what to install. Covers the installer preflight (rows 6, 13), "T3 not installed" vs "not running" (10), `check` and readiness agreeing (11), placeholders refused (5), and GitHub-only named (17). Rows 5, 6, 10, 11, 13, 17.
2. **0100 braid init and braid skills install, with these additions** (M–L). `init` fills `models` from T3's providers and adds the AGENTS.md lines. `skills install` in Node, without pwsh, only for the providers present. `braid doctor` checks prerequisites, the T3 version, the Claude settings and a running board. Rows 3, 4, 9, 16, 22.
3. **Node version policy** (new, S, a measured story before 0102). Goal: the CLI refuses an unsupported Node at start, and the engines range is chosen on evidence (does 24 LTS run every command; what about 27). Row 7.
4. **0101 Versions and updates, as planned** (L). It adds a T3 minimum-version check next to braid's own. Rows 21, 22.
5. **0093 Nothing personal, plus a privacy check on every record-branch write** (extends 0093 or a new S–M story after it). Goal: `ask`, `answer`, `handover` (commands/requests.ts) and `note` (commands/inbox.ts) refuse what `checkHoldText` refuses for holds (holds.ts:494–500) and `dropWhy` for drops (moves.ts:132–148); `notify send` (commands/notify.ts) is decided separately, since it goes to ntfy, not a record branch; the README says the record branches are public. Row 20.
6. **Docs for outsiders** (extends 0102, M–L). Covers:
   - a requirements table per OS (Node from nodejs.org or Homebrew, not apt; pwsh until 0100 lands; T3 ≥ 0.1.2; one signed-in provider and its plan; GitHub only);
   - a Quick start that ends at a first braid with the board running;
   - a known-limits page;
   - SECURITY.md (from board.md's security sections);
   - CONTRIBUTING.md and SUPPORT;
   - a no-telemetry line;
   - a short `--help`.

   Rows 1, 8, 12, 14, 15, 18, 19, 23.
7. **0102 Release candidate** (L): publish to npm, a changelog, then clean-machine walks on Linux and macOS (a container and a VM, once the PM allows one) of the documented path. Row 2 and the open gaps above.
8. **The board at login on macOS and Linux** (new, M, after 0102). A launchd recipe or `board service` per OS. Row 18.

## Docs found wrong or missing for outsiders

None were edited (research only). Each finding below is cited.

- README Quick start: no T3 install step or minimum version, no provider sign-in, no board step, no Claude Code settings. The prerequisites line lacks T3 and "GitHub only" (rows 1, 8, 9, 17).
- README "What braid does": a list of 21 items, several over 100 words; a stranger can't find the five things they need first (I).
- README and getting-started: pwsh 7.6 is listed but not how to get it per OS; Node 26 is listed but not where (row 3, 6).
- The BRAID.md template: `models` points to `orchestrator_capabilities`, which only an agent can call (row 4).
- docs/board.md: no macOS board-at-login recipe (row 18).
- The CLI's help text: no short form (row 12).
- getting-started "Install the skills": doesn't say the skills land in every agent's folder whether it is installed or not (row 16).
- Missing: SECURITY.md, CONTRIBUTING.md, SUPPORT, CHANGELOG, a known-limits page, a "no telemetry" line, a "the record branches are public" line.

## Against, and unknowns

- **Against the ranking.** If most early users are the maintainer's own colleagues on Windows with T3 already installed, rows 1, 3 and 4 drop to "unlikely" and the release gaps dominate. The ranking assumes a stranger from the README. Row 6 would drop if most strangers had Node 26 already; Node 26 being the default download [S21] argues for that, and apt users [S23, S24] argue against.
- **Unknown: which commands fail on Node 22 or 24.** Only `--version` and `list` were run. Settled by running the test suite or a command sweep on 24 (follow-up 3).
- **Unknown: whether npm 12's blocked install scripts [S26] affect `@napi-rs/keyring`.** The walk used npm 11.20. Settled by an install under npm 12.
- **Unknown: Linux and macOS in practice.** The pwsh install, EACCES, Secret Service and the T3 launcher path are all inferred. Settled by the container and VM walks in 0102.
- **Unknown: a real first braid end to end** (T3, a provider, GitHub, the board). Not walked: it needs accounts. Settled by a sandbox account walk in 0102.
- **Unknown: the first T3 version with `t3code://threads` links** [S38]. It matters only for the phone's Open thread.

## Searched

- **Local.** README, getting-started, npm-distribution, board.md (the sections listed in S6), development.md, the BRAID.md template, the braid skill and setup.md, package.json, `.npmrc`, Install-Skills.ps1, Install-NodeToolchain.ps1 (header: a dev toolchain the installer doesn't use, set aside), Test-Package.ps1 (header), `src/t3`, `src/board/t3.ts`, `src/commands/service.ts`, `launch.ts` and `t3.ts`, `src/braids/holds.ts`, readiness.ts, and the 0100, 0101, 0102 and 0093 briefs. Searches of `src/` for `doctor` (none), `process.version` (none), `pwsh` and `powershell` (none in src), `schtasks`, and `scrub(`, `privateIn(` and `checkHoldText(` (callers: holds.ts, board/switch.ts, moves.ts, queue.ts, cleanup-request.ts, board/t3-requests.ts).
- **Outside, by the researcher.** nodejs.org, Homebrew formulae, Launchpad and packages.debian.org (packages.ubuntu.com timed out); npm docs v11 and v12; Microsoft Learn PowerShell pages; T3 Code's README, docs, releases and its source at v0.1.17 with per-tag checks; Claude Code, Codex, Cursor and Grok Build install pages; the `gh` manual; Tailscale Serve and Funnel; the Homebrew, Flutter and Expo docs; GitHub community profiles of six tools; one web search on install-failure studies.
- **Set aside.** The NodeSource README (empty body); aider (last release 2025-08, no security policy); practitioner blogs (unmeasured).

Decisions: none from the user. Own: the installer was walked by its steps, not run whole, so the real board task stayed untouched (log, Decided).
For later items: the follow-up list above, in order; 0100's coordinator should read rows 3 to 6, 9 to 11, 13, 16 and 22; 0101's, rows 7, 21 and 22; 0102's, the release-gaps table and rows 1, 2, 8, 12, 14, 15 and 17 to 20. Ideas for the inbox: the demo's stale status words (row 24); a T3 minimum-version check.
Needs the user: none

## Impact

no impact outside its own code

## Verified

- The README install with no Node on PATH fails with a message about a board task and an installed braid, not Node: run/walk-windows-install.md, "Step 0"; log, Measured, 2026-12-22.
- Node 22 inside the checkout is refused with `EBADENGINE`: run/walk-windows-install.md, "Step 0b".
- The installer's CLI steps and the skills install work with Node 26 from a path with a space: run/walk-windows-install.md, steps 1 and 2.
- The npm tarball installs and runs `braid list` on Node 22 and 24: run/walk-windows-install.md, step 3.
- The devDependency-only audit warnings: run/walk-windows-install.md, step 1 (`npm audit --omit=dev`: 0).
- First-run behaviour without T3, `gh` or GitHub (check, status, limits, the template, the GitLab remote, the demo's Host check, the help size): run/walk-windows-first-run.md; log, Measured, 2026-12-22.
- npm has only 0.0.0-stage and 0.1.0, `latest` 0.1.0: `npm view @exones/braid versions dist-tags --json` [S18].
- No SECURITY.md, CONTRIBUTING.md or CHANGELOG; licence MIT; no security policy URL: the root listing and `gh repo view` [S19].
- T3 feature versions (orchestrator tools from 0.1.0, `t3 thread --branch` from 0.1.2): the researcher's clone and per-tag checks [S38].
- The PR changes only this strand's folder (`git diff --stat origin/braid/0188-release-readiness-what-users-will-hit...HEAD`). The gate `braid check --changed braid/0188-release-readiness-what-users-will-hit` printed `braids OK: 178 braids, 328 strands` and one warning about the shipped `free` preset (not this strand), exit 0.

## Assumed or not checked

- inferred: every Linux and macOS row (3, 15, 18, 19 and the hidden-setup items for them) is a desk walk from code and sources [S6, S9, S11, S27, S29, S30]. No container or VM was allowed on this machine.
- inferred: rows 1, 4, 8, 9, 14, 22 and 23 (T3, providers, board-dependent behaviour) are from the docs and code, not a run: they need accounts and the real T3, which the brief keeps out.
- inferred: the keyring entry is shared by every board and T3 install of one OS user, from secret.ts:7–8; not run.
- not checked: which commands fail on Node 22 or 24 beyond `--version` and `list`.
- not checked: npm 12's install-script blocking on `@napi-rs/keyring` (the walk used npm 11.20).
- not checked: `braid t3 login`, `t3 status`, a real `braid board` and `braid board service` on the scratch profile, because they reach the real keyring, browser, T3 or scheduled task.
- assumed: likelihoods are judgements for a stranger who finds braid through its README, anchored on the 15 to 35% give-up range for hard setups [S54, S55].
