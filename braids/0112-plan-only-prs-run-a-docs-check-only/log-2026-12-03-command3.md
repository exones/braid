## 2026-12-03 12:42Z

Measured: scripts/Test-PlanDocs.ps1 -Base HEAD~1 on a braids/ file with the link `[x](./nope.md)` exits 1 naming it (Cannot find file nope.md); after removing the commit it exits 0 (braid check ok, links 1 files 0 problems).

## 2026-12-03 12:42Z

Found: src/cli.ts cannot run directly under Node 26.13 (ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX), so the CI docs check compiles the CLI with tsc only (no vite).

## 2026-12-03 13:04Z

Found: the docs check caught nothing yet, but the full gate did: my own log entry quoted a sample broken link as live Markdown, so Test-DocsGate failed both full runs (c0865b0, d96fe71); quoting it in backticks fixed it. Lesson: a log that shows a broken link must code-quote it.
