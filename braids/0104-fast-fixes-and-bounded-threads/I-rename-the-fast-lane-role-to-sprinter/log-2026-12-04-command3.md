## 2026-12-04 21:23Z

Plan: Rename the role to sprinter in src, tests, skills and docs; the title role is sprinter with 🏃.

## 2026-12-04 21:23Z

Decided: Relayed from the user (through the PM and coordinator, 2026-12-04): the item label becomes `sprinter` too, instead of `fast`. launch requires it and refuses `fast`, naming the label needed. The 20 finished items labelled `fast` on main are relabelled in this strand. No alias, as for the role.

## 2026-12-04 21:23Z

Fixed: Bulk `sed` over docs and skills corrupted them: an empty alternation (`\|` in a basic regex) matched every line, and a `\r` conversion hit two tests. Cause: sed regex dialect; fix: restored the files with git and redid the edits with exact string replaces, then checked the diff.
