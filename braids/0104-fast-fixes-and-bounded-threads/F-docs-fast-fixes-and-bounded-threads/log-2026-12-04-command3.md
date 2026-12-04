## 2026-12-04 17:14Z

Decided: Plan changed twice on 2026-12-04 by the user via the PM: first 'drop the border reset' (held), then a conditional border reset over limits.border-reset-context (default 140000) plus braid's own BRAID.md limits.handoff-context: 190000. Brief, Change and Completion boxes updated to match.

## 2026-12-04 17:14Z

Found: An agent can read its own context size with braid usage: braid usage --since 20m --json on this machine listed the 0104 coordinator by title ('🧠 braid 0104 coordinator: Fast fixes and bounded threads') with contextNow 116060, cache warm. This worker's own subagent thread had no line in that window, so the skill text says: if no line is yours, reset when the context is large, 140000 as the guide.

## 2026-12-04 17:14Z

Decided: (architecture) The code default of limits.handoff-context stays 300000; only braid's own BRAID.md sets 190000. Options: lower the default to 190000, or keep it. Kept: the 200k compaction is T3's behaviour for Claude threads, and other projects may run other providers or hosts where a 300k context is fine; the default matches the docs and the valve's tests. Reversible by one constant.
