## 2026-12-03 13:37Z

Measured: The recipe's detection step (extracted from docs/ci-plan-only.md and run in a detached worktree at each range end, GITHUB_OUTPUT redirected) gives plan-only=true for 32c50136...a4f653fa (braids/ only) and plan-only=false for 73e606f3...2f185e4c (code changed); an empty base gives false.

## 2026-12-03 13:37Z

Found: A fresh worktree has no node_modules, so the documented build failed with "tsc is not recognized" until npm ci ran; the link check script also printed "[]" with exit 0 on a good run, and on a planted broken link it printed the file and reason, so it does fail on a bad case.
