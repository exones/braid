## 2026-11-28 21:26Z

Decided: stop disables the task (/change /disable) before /end: the repetition would restart the board mid-install. Checked on a throwaway task braid-probe-0078R-*, deleted: no password or admin needed. Decided: install output prints the address without the token. Decided: an installed braid that cannot stop is retried with the built dist/cli.js before npm install -g. Gate passed: 955 pass, 1 skipped.

## 2026-11-28 21:51Z

Review at ba066362 (blocking, 3 findings): fixed. Decided: the failure line gives the schtasks commands instead of braid board service start; the script itself enables the task only when a rollback installs a braid without start. A braid without stop is recognised by its usage error. restart enables first. Skipped suggestion: status pointing at start on a disabled task (not asked). Gate passed again.
