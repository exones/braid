## 2026-12-03 06:29Z

Measured: Broke the new exit-1 code on purpose (failed ? 1 : 0 -> always 0) in the built file: test/pr-wait.test.ts gave 11 pass, 1 fail; rebuilt: 12 pass. The tests do catch a wrong exit code.
