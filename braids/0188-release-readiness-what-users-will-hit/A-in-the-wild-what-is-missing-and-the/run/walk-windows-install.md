# Windows walk 1: install from the README on a scratch profile

Run 2026-12-22 on a Windows 11 machine, in a child `pwsh` whose environment pointed `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `XDG_*`, `npm_config_prefix` and `npm_config_cache` at a scratch folder under the temp folder whose name holds a space (`<S>` below). `PATH` held only Git, the GitHub CLI, the PowerShell app folder and System32, plus one Node image folder per step, so the installed `braid`, Volta's shims and the board task were out of reach. `GH_TOKEN` and `GITHUB_TOKEN` were unset; `gh` read its config from the scratch `APPDATA`, so it was signed out. The script is the worker's own (scratchpad, not committed); outputs are cut to what matters, with the scratch folder as `<S>`.

The installer script was walked by its steps, not run whole with a Node on `PATH`: after `npm pack` it runs `node dist/cli.js board service stop --if-installed`, which reaches the user's real `braid board` scheduled task (Task Scheduler is per Windows user, not per profile folder). Its other steps (`git fetch`, `npm ci`, `npm run build`, `npm pack`, `npm install -g`, `braid --version`, `braid wait 9999`) were run one by one, and the skills part with `-SkipCli`.

## Step 0: no Node.js on PATH (the brief's known bad case)

```
=== clone (README step 1)
git clone --quiet https://github.com/exones/braid.git "<S>\braid"
exit=0 seconds=56          (working tree with .git: 207 MB)

=== Install-Skills with no node on PATH (README step 3)
pwsh -NoProfile -File .\scripts\Install-Skills.ps1
the installed braid could not stop the board task: The term 'braid' is not recognized as a name of a cmdlet, function, script file, or executable program.
Check the spelling of the name, or if a path was included, verify that the path is correct and try again.
install-skills: The term 'npm' is not recognized as a name of a cmdlet, function, script file, or executable program.
Check the spelling of the name, or if a path was included, verify that the path is correct and try again.
install-skills: the installed braid is untouched; the board task was not stopped: if you have one, the board is still running. Fix the cause and run this script again
exit=1 seconds=68

=== skills installed after the failure?
no skill folder under the scratch HOME
```

Reading: a refusal, but a confusing one. Nothing says "Node.js 26 is needed"; the stranger, who has no braid and no board task, reads two lines about a board task and an installed braid. The 68 s is mostly the `git fetch origin main` the script does first.

## Step 0b: Node.js 22 on PATH, in the clone

```
=== npm ci (Node 22.19.0, npm 10.9.3, in the clone)
npm error code EBADENGINE
npm error notsup Required: {"node":">=26.13.0 <27"}
npm error notsup Actual:   {"npm":"10.9.3","node":"v22.19.0"}
exit 1
```

Reading: a clear refusal, from the repository's own `.npmrc` (`engine-strict=true`). Through the installer it would read `install-skills: npm ci exited 1: npm error code EBADENGINE ...` (inferred from `Fail "npm $(...) exited ..."` in `scripts/Install-Skills.ps1`; the script wasn't run with a Node on PATH, see above).

## Step 1: Node.js 26.13.0, the installer's CLI steps

```
=== npm ci                 exit=0 seconds=48
npm warn deprecated glob@10.5.0: Old versions of glob are not supported, and contain widely publicized security vulnerabilities ...
added 340 packages, and audited 347 packages in 47s
10 vulnerabilities (9 moderate, 1 critical)
npm notice New major version of npm available! 11.20.0 -> 12.2.3

=== npm audit --omit=dev   found 0 vulnerabilities      (the 10 are all in devDependencies)

=== npm run build          exit=0 seconds=23
27 lines "[plugin rolldown:vite-resolve] Module "node:path" has been externalized for browser compatibility ..."
(!) Some chunks are larger than 500 kB after minification.

=== npm pack               exit=0 seconds=12
package size: 1.4 MB, unpacked size: 5.8 MB, total files: 630   (half of them .js.map and .d.ts)

=== npm install -g (scratch prefix)   added 3 packages in 37s   exit=0
=== which braid            <S>\npm-prefix\braid.ps1
=== braid --version        braid 0.2.0
=== braid wait 9999 (outside a repository; the installer expects exit 2)
note: the CI wait is now braid ci 9999; braid wait 9999 --for pm|<braid> | --until <time> is the mid-way wait
error: no braid 9999
exit=2
```

Reading: works as documented, in about 2 minutes plus the clone, from a folder whose path holds a space. What a stranger sees on the way: a "1 critical" audit line (devDependencies only), a deprecation notice and 27 lines of build warnings, none of which matter and none of which the docs mention.

## Step 2: the skills (`Install-Skills.ps1 -SkipCli`, default targets)

```
installed braid-experimenter, braid-idea, braid-pm, braid-researcher, braid-reviewer, braid-worker, braid at 01d6d79 (origin/main) -> <S>\home\.cursor\skills
... the same line for .codex, .claude, .gemini\config, .gemini\antigravity, .gemini and .braid
exit=0 seconds=8
```

Reading: works; it creates all seven folders, also for agents that aren't installed (`.cursor`, `.codex`, `.gemini` on a machine with only Claude Code).

## Step 3: the same tarball under older Node.js

```
=== node 22: npm install -g
npm warn EBADENGINE Unsupported engine { package: '@exones/braid@0.2.0', required: { node: '>=26.13.0 <27' }, current: { node: 'v22.19.0', npm: '10.9.3' } }
added 3 packages in 21s      exit=0
=== node 22: braid --version          braid 0.2.0   exit=0
=== node 22: braid list (scratch repo) No braids. Inbox: 0 leftovers, 0 ideas   exit=0

=== node 24: npm install -g   the same warning, exit=0
=== node 24: braid --version   braid 0.2.0   exit=0
=== node 24: braid list        exit=0
```

Reading: the tarball, the path a stranger takes once braid is on npm, installs on Node 22 and 24 with one warning and runs; nothing in the CLI checks the Node version (no `process.version` check in `src/`). Which commands break on an older Node was not measured.

Scratch state (the profile, the clone, the npm prefixes and caches) was deleted after the walks.
