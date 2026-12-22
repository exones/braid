## 2026-12-09 10:35Z

Decided: the cleanup request opens on the newest braid number among the folders' items (else the project's newest braid) and stays on its item once open, so its handle is one per project. 0084 has landed: an action request replaces nothing, so a coordinator's question or handover on the item stays open without a change to the record's rules.

## 2026-12-09 10:35Z

Found: clean printed a second line for a worker checkout it had already removed because the record's folder reached the worktree through a link: after removal the gone folder no longer resolves to git's listed path, so it was never marked removed (reproduced with a junction; the test fails with the marking reverted). The removed worktree is marked by its listed path, found before the removal.
