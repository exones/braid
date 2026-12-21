## 2026-12-12 23:42Z

Found: A node --test hang is reported at its timeout (the name shows), but the file's process stays alive while a handle is open, so the gate still never ends. Checked with a test that never settles plus a live interval: 40 s with only --test-timeout (killed by my outer timeout), 3.5 s with --test-force-exit added. Both flags are now in Test-Node.ps1.

## 2026-12-12 23:42Z

Decided: The per-test limit is 15 minutes, not 5. With ten parallel copies of the five listed files on a 24-core machine (about 50 test files at once) several tests ran past 300 s and the 5-minute cap failed all ten copies; at 12-way suite load they pass. 15 minutes still bounds a hang and names the test.

## 2026-12-12 23:42Z

Found: The multi-process lock tests (01yh, kzbl) and the lock-queue test (eobh) were already fixed on main: a live lock holder refreshes its lock, and the queue test runs on an injected clock. Only the 0m age in the inbox test and the fixed 20 s hold in the clean test were still open; the reviews.json rename had no retry.
