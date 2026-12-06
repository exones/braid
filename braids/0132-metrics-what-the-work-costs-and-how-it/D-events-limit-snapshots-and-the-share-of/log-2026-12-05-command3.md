## 2026-12-05 22:39Z

Found: T3 does record the sending thread, in a different place than the brief assumed. The live database (statev2.sqlite) keeps messages in orchestration_v2_projection_messages; senderThreadId, createdBy and creationSource sit inside payload_json, not in columns. 6,514 of 13,327 user-role messages carry a sender; the user's own carry none. So the messages half is built.

## 2026-12-05 22:39Z

Found: a T3 message's thread id and the trace's thread rows do not line up one to one: a long-lived coordinator runs in many provider sessions (provider_threads.nativeThreadRef.nativeId) and its calls sit under claude:<session> rows. Looking the receiver's calls up by its thread row gave a woken cost for 0 of 138 answers on 2026-12-04; adding its provider sessions gives 136 of 138. The cost is now found by thread row or session.

## 2026-12-05 22:39Z

Decided: no schema change. messages.id and events.id get a 48-bit hash of the source key, so collecting twice never doubles a row; the PM asked for no migration 2. Rows whose run was still going are rewritten at the next collect.

## 2026-12-05 22:39Z

Measured: calibration on the live machine, 2026-12-05 ~22:30Z, Claude seven_day window. T3 cache says 37% used, reset 2026-12-10 06:00Z. A weekly window is 0% at its start (reset minus 7 days), so one snapshot already gives a stretch: 37 points over 670M effective units seen since 2026-12-03 06:00Z = 0.055 points per million units. That is one stretch, no spread; the spread needs days of snapshots (a weekly window moves about 1 point per 20 to 60 minutes of this load, and the board takes snapshots every 5 minutes). Unseen share 0 from this one stretch.

## 2026-12-05 22:39Z

Found: the sampled messages of 2026-12-04 (589 with a sender in T3, 589 rows) classify as answer 138, other 303, report 71, handoff 58, hold-go 11, ask 8. Most of other are task briefs ("Act as the ...", a braid number first). The kinds are heuristic labels from the opening words; assumed good enough for ratios, not exact.

## 2026-12-06 00:18Z

Fixed: the live run on the real database showed readings of one window 3.9 minutes apart. Cause: the 5-minute rule limited the takes (meta limits_last), but each reading is stamped with T3 cache checkedAt, and T3 re-checks at its own pace. Fix: a reading within 5 minutes of a stored one is skipped; the second run (12 collects) gave a smallest gap of 5.0 minutes over 28 rows.
