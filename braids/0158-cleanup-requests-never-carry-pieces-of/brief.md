---
id: '0158'
title: "Cleanup requests never carry pieces of local paths"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0085', '0154', '0155', '0156']
delivery: epic
---

## Goal

Requests live on the public `braid-requests` branch, so nothing braid writes there may carry a local path, a user name or a host name. Leftover 2026-12-09-4x01 found that the cleanup request's scrub (`scrub` in src/braids/cleanup-request.ts, from 0085/C) can still leak parts of a path:

- A known prefix matches inside a longer folder name: with a home of `C:\Users\John`, the text `C:\Users\John Smithson\x` leaves `son\x` behind.
- An absolute path with spaces outside the known prefixes is cut at its first space, so the part after the space stays on the public record.

Fix both, and make sure every other writer of public request text that can carry error text or paths goes through the same scrub.

## Already decided

- Match a prefix only at a separator boundary (followed by `\`, `/`, end of text, or a quote), case-insensitive on Windows.
- A quoted path (single, double or backtick quotes) is replaced whole. An unquoted absolute path with spaces: replace from the drive or root up to the end of the token run that still looks like a path; when in doubt, drop more rather than less. Replacement keeps only the folder's last name where the code already does that (`folderName`), otherwise a fixed word such as `<path>`.
- Cover Windows drive paths, UNC paths (`\\host\share`), `~` paths and POSIX absolute paths, on both platforms.
- Find the other places that write free text to request records (for example cleanup, FYI and notice text, the 0156 resume FYI, ask context made by braid itself) and route any text that can hold a path or T3 or git error text through the scrub. List them in the report. Text the user or an agent types into `braid ask` is out of scope (the skills already forbid paths there).
- Don't rewrite or purge already published records; note in the report whether any existing record on `braid-requests` in this repo carries such a fragment (read-only check, say which handles, no paths in the report).
- Don't change the skills, AGENTS.md or BRAID.md.

## Completion

- [ ] Both edges are fixed.
  Proof: unit tests for a prefix inside a longer name, a quoted path with spaces, an unquoted path with spaces, a UNC path, a POSIX path and a `~` path, each asserting no fragment of the original path remains.
- [ ] Every braid-made writer of free text to request records goes through the scrub.
  Proof: report.md lists each writer (file and function) and its test or why it can't carry a path.
- [ ] Existing records checked.
  Proof: report.md says whether any record in this repo's `braid-requests` holds a leaked fragment, by handle only.
