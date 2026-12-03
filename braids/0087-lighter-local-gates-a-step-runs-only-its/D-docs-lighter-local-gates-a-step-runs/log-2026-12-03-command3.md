## 2026-12-03 22:28Z

Decided: architecture: `gate` in BRAID.md is a section with `worker:` and `braid:`, parsed like `ci:`, so the single line keeps working as both and readiness (which only checks the top-level key) needs no change. `braid gate` runs the worker gate, `--braid` the braid gate, and `none` runs nothing with exit 0, so `braid gate --braid` is safe to run here. Chosen over two top-level keys (`gate-braid:`), which would leave old projects with a dangling meaning for `gate`.

## 2026-12-03 22:28Z

Found: BRAID.md is a shared file for the picker, so the quick gate on this strand would run every test; per the rule this strand adds, I ran the docs gate, typecheck, build and the gate, readiness, merge-gate, coordinate, facts and help tests (62 tests, 96 s) and left the rest to CI.
