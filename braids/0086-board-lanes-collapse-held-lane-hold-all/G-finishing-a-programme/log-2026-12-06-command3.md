## 2026-12-06 08:49Z

Decided: A finished programme is read from a close request (key programme-close) on braid-requests, answered Close, so who and when are the answer event and nothing is written to the PM's branch. 0086/H's skill text must use that key for the PM's close question. Why: the parent brief's Closing a programme line asks for a record and no new store.

## 2026-12-06 08:49Z

Found: braid check --plan reads one file, with no lanes, so its note for a disagreeing hand-kept state can only use what the working tree knows: a braid's Done status and rows with no braid. A mismatch with Working or Held lanes shows only on the board, where the hand-kept state is ignored. Decided: kept that scope rather than make check read the board.

## 2026-12-06 08:49Z

Fixed: braid programme close could be run twice and the close tests saw no closed request. Symptom: second close accepted; cause: loadRequests returns open requests only, so the closed one was invisible; fix: read loadRecord (closed too). Also an answered option is stored as 'A. Close', so closedBy strips the letter before comparing.

## 2026-12-06 09:05Z

Fixed: braid programme close answered unknown command and CI's help test failed. Cause: programme was in the dispatch switch but not in BRAID_COMMANDS, which run() checks first; added it. The review also found a programme closed by record still counted as live (the unnamed PM checker's only rule, forwards through the PM); both now read the close record, with a test that fails without it.
