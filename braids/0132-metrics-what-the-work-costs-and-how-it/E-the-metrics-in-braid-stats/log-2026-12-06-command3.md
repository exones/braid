## 2026-12-06 01:31Z

Measured: Live, branch build on ~/.braid/trace.sqlite, programme autonomous-dev-machine, 2026-11-29 to 2026-12-06 UTC. Coordination ratio 2.53x and cache hit 97.58% equal the same figures by hand with braid stats sql (pm 135.26M, coordinators 158.65M, workers 116.35M; 1,915,033,314 read of 1,962,484,759 input tokens). The PM reacting share, 38.9% (52.67M of 135.26M), equals a hand sql over messages.

## 2026-12-06 01:31Z

Measured: The board's collect cadence. Sampling braid trace status every 30 s for 12 minutes, last_collect moved 01:13:27, 01:18:28, 01:23:29, 01:28:29 UTC: one collect about every 5 minutes (5m01s).

## 2026-12-06 01:31Z

Found: The installed braid has no 0132/D hooks yet, so events holds 1 row: answers, waits, CI wait, held and hand-off print no data with the reason until #502 is installed. Cost per merged strand must keep only strands whose programme matches the filter, else other programmes' strands show as having no calls.

## 2026-12-06 04:03Z

Measured: After merging 0132/K, on a VACUUM INTO copy of the live trace database collected with this branch's build, the PM's reacting share rose from 38.9% to 78.4% (coordinators 50.6% to 77.0%) because closed requests are now messages (pm -> pm, user -> pm); the PM's answers against forwards, 27 against 74, come from request messages, as the events table still holds none.
