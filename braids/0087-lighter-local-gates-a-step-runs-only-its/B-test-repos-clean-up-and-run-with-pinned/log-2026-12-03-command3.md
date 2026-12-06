## 2026-12-03 19:36Z

Plan: Measure old vs new on this machine with a global gitconfig that has core.fsmonitor=true (the machine's own global has none): run test/title.test.ts and test/branches.test.ts from main (before) and from this branch (after) directly, counting braid-* folders in %TEMP% and git fsmonitor--daemon processes before and after; then a deliberately failing and leaking test under the direct run and under the runner. Expect before: new folders and daemons; after: zero of each; the runner reports the leak.

## 2026-12-03 19:36Z

Measured: Readiness: global gitconfig core.fsmonitor=true (GIT_CONFIG_GLOBAL file), git status starts 'git fsmonitor--daemon run' (checked on a scratch repo), baseline folders=186 daemons=0. Old title.test.ts+branches.test.ts direct: folders 186->192 (+6), daemons 0->7 (+7). New files, same command: 192->192, 7->7 (+0, +0). A deliberately failing test (mkdtemp, git init+status, throws) run directly: +0 folders, +0 daemons. Through npm run test the same failing+leaking test is reported by the leak check ('the tests left 1 item(s) in their temp folder: braid-zzleak-…'); with the throw removed the run fails with exit 1 from the leak check alone, pass 1 fail 0.

## 2026-12-03 19:36Z

Fixed: Test-Node.ps1 and title.test.ts failed the docs gate with CR line endings: my Python rewrite on Windows wrote CRLF. Converted back to LF.

## 2026-12-03 19:47Z

Found: The quick gate's full run (1,020 tests, 14 min, exit 1) failed only on the leak check: the runner's temp folder held 't3code' (T3's compile-cache, from the real t3 tool a test starts), not a braid-* folder; every test passed. The leak check now looks only at braid-* entries (the brief's case); tools' own caches are not test leaks.
