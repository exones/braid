## 2026-12-03 15:15Z

Found: Nothing in braid rejects a top-level `pm:` section in BRAID.md. With `pm:` and `  context-reset: 12h` added to braid's own BRAID.md, `braid check` printed "braids OK: 107 braids, 222 strands" and `braid autonomy 0116`, `braid limits` read it normally; a new readiness test (pm section) passes. No code change needed; the value is read by the PM from BRAID.md directly (no `braid config` line exists to expose it).

## 2026-12-03 15:15Z

Found: Re-ran the wording check (`rg -n -i "hand-?off|context reset" .agents/skills docs`, history aside): every remaining "hand-off" names the file or the method (handoff.md, "hand-off written at <commit>", "the hand-off" the coordinator wrote); the events are now "context reset" in handoff.md, SKILL.md of braid and braid-pm, resuming.md, braids-format.md and D0106.1.
