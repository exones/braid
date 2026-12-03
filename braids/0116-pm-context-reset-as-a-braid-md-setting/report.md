# Report: PM context reset as a BRAID.md setting (0116)

## What changed

- `BRAID.md` gets an optional `pm:` section with one key, `context-reset: <hours>h` (24h if absent), in the same section style as `ci:` (template and its note line) and in `docs/getting-started.md`'s key list.
- braid-pm resets its context every `pm.context-reset` hours at its first quiet moment, by the hand-off method; the value is whole hours with `h` (anything else counts as 24h); the PM's `braid usage --since 12h` check stays separate. The coordinator resets at every strand border, or wave border with parallel strands (0011, planned), plus daily.
- Wording: the event is a context reset, the hand-off is the file and the method (`handoff.md`, `resuming.md`, `braids-format.md`, both SKILL.md files). File and folder names stay.
- Decisions: D0116.1 added; D0106.1 reworded in place, its former row is in the history's "Former wording", with a dated decision-log line.
- One test in `test/readiness.test.ts`: a BRAID.md with a `pm:` section raises no readiness problem (`braid check` itself was run by hand, see Verified).

Why: one project's PM thread used about a quarter of its tokens (median context 377k) and wants a reset about every 12 hours; the daily rule was fixed.

## Docs checked

Updated: docs/getting-started.md, docs/braids-format.md, docs/decisions.md, docs/decisions-history.md. Unchanged (nothing untrue): README.md, docs/cli.md, docs/board.md, docs/autonomy.md, docs/development.md, docs/roadmap.md, docs/npm-distribution.md.

braid's own BRAID.md: `pm:` left unset (default 24h); no reason found to change it.

## Impact

none for code: no braid command reads `pm:`; BRAID.md keys are read by name, so the new section is ignored by them. For agents: the PM's reset rhythm now comes from the setting; the coordinator reset rules gain the wave border.

## Verified

- A `pm:` section is accepted: the log's Found entry (2026-12-03); `node --test test/readiness.test.ts` passes the new test (15 of 16; the failing one needs the vite build of the board page, unrelated).
- `braid check`: `braids OK: 107 braids, 222 strands`, exit 0.
- `pwsh -NoProfile -File scripts/Test-PlanDocs.ps1`: `links: 999 files, 0 problems`, `plan-docs: passed`.
- No "hand-off" names the event: the log's second Found entry.

## Assumed or not checked

- assumed: the full gate (`npm run verify`) passes; CI runs it (fast lane).
- not checked: the PM's self-restart on the new rhythm live (the reference already says it is untested).
- #453 (Docs-only CI recipe, braid 0114) and the self-check PR are not merged into main; `pm:` follows the ci: section style from #453's branch, and the second to merge keeps both.

For later items: none.
Needs the user: none.
