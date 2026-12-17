## 2026-12-17 11:01Z

Decided: The braid-pm skill drops its 'unless the project's AGENTS.md keeps main the user's' conditions instead of keeping them beside the programme's preset: with no --autonomy set at launch, a PM-run braid's only path into main on the PM's go is accept --merge --programme, which checks merge: all, so the preset alone says who merges. On an Autonomy: change, a handover the PM already forwarded stays the user's (accept refuses while a forwarded request is open), instead of the PM withdrawing it.

## 2026-12-17 11:23Z

Found: No command un-forwards a request, but braid answer <handle> --from pm --reason on a forwarded handover closes it as answered by the PM, and accept then merges (new test in requests-awaited: accept refuses while forwarded, passes after the answer). braid withdraw would mark it withdrawn by the asker (the coordinator), the wrong record, so braid-pm item 8 names braid answer --from pm.

## 2026-12-17 11:23Z

Measured: The new test 'under a PM, accept --merge --preset into main is refused' fails with the refusal turned off (if (false && ...), rebuilt: pass 0, fail 1) and passes with it.

## 2026-12-17 11:23Z

Decided: Fix round 1 (the coordinator, on the braid's Already decided and the user's decision 3): on a switch to merge: all the PM takes back the handovers it forwarded that are still open and has them merged, replacing this strand's earlier 'forwarded ones stay the user's'. The two small CLI parts (programme autonomy prints the preset text; --preset refused into main under a PM) are absorbed here.
