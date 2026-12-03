## 2026-12-03 13:37Z

Measured: The recipe's detection step (extracted from docs/ci-plan-only.md and run in a detached worktree at each range end, GITHUB_OUTPUT redirected) gives plan-only=true for 32c50136...a4f653fa (braids/ only) and plan-only=false for 73e606f3...2f185e4c (code changed); an empty base gives false.

## 2026-12-03 13:37Z

Found: A fresh worktree has no node_modules, so the documented build failed with "tsc is not recognized" until npm ci ran; the link check script also printed "[]" with exit 0 on a good run, and on a planted broken link it printed the file and reason, so it does fail on a bad case.

## 2026-12-03 14:42Z

Found: A Python edit of coordinate.ts through the shell turned the regex escapes \r and \n into real CR/LF characters (a "tsc: unterminated regular expression" error); the BRAID.md `ci` readers are only ciChecks and ciAll in coordinate.ts (readiness.ts checks only that the key exists, web/ doesn't read it). Fixed by writing the file with chr(92) and rebuilding; `rg ci-docs-only` outside braids/ now finds nothing.
