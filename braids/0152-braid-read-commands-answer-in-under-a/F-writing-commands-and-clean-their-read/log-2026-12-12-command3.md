## 2026-12-12 11:46Z

Plan: clean reads the project once (not once per braid), the dry run uses the short caches and runs as a read run; the writing commands run as read runs with one identity process and one fetch. Measure old against new on a copy of the large fixture and on this repository, after an A/A run of two builds of 2a3627bd; expect clean dry run from 158 s to under 1 s, note/ask/answer/forward read parts under 1 s.

## 2026-12-12 11:46Z

Found: braid clean read the whole project once per braid (150 times): 1098 git processes and 2m38s on this repository (measured, trace). Reading once gave 41 processes with identical output; the rest of the 12 s was GitHub, T3 and the fetch (network), then the process starts.

## 2026-12-12 12:59Z

Measured: Final build against 2a3627bd (A, A2, B interleaved). clean on this repository 124.8 s / 114.2 s to 1.33 s, 1096 to 11 git; writing commands ask 1.39 s to 630 ms, forward 1.33 s to 806 ms, answer 987 to 727 ms, note 331 to 232 ms (read part without fetch and gh). Same output and commits on two fixture copies. Gate: 335 pass, 0 fail. clean and accept stay above 1 s; 4.5 s of a 9.8 s profile is spawnSync of the 11 remaining git starts.
