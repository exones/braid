## 2026-12-16 18:56Z

Found: The brief's recognition diagnosis is half wrong: src/board/t3.ts already matches titles by the origin repository name, so a coordinator titled 'everix' is seen from a folder everix4 (the new test's coordinator assertion passed on the old code); only a running worker outside ~/.braid/worktrees/<folder> was unseen (failed: undefined !== 'wo'). Whether the reported project's origin names 'everix' is not checked (no permission to read it).

## 2026-12-16 21:26Z

Found: Merging main after 0171: 'braid wait --for pm' now writes the programme's queue line and no wait record, so 0172's idle rule no longer counts it (only older records). Left as is: a braid in the line with nothing running is work for the PM, as 0171 reads it.

## 2026-12-16 21:53Z

Fixed: The merge of main left D0162.3 and D0162.4 twice in docs/decisions.md. Cause: the conflict script chose 'keep both' for any block mentioning D0172.1, and the D0162.4 block mentioned it; neither braid check nor the docs gate sees a duplicate row. Removed the old pair and re-added the D0172.1 clause.
