## 2026-12-17 09:50Z

Decided: `ci: []` reads as `ci: all` in `ciAll` itself, not only in `braid accept`, so `braid ci`, `handover` and `facts` read it the same way (they used to find nothing to wait for). Options were accept-only (a second meaning across commands) or all readers (one meaning, the user's "as braid pr wait reads no names"). Case: architecture, decided under the braid's preset. Also decided: `--programme` reads the project default and the preset files from origin/main, as `--preset` does, so the PR being merged can't loosen them.
