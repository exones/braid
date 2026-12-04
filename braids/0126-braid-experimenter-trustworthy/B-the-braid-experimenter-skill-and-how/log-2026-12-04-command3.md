## 2026-12-04 15:09Z

Decided: (architecture, decide yourself under free) The skill carries a short references/sources.md (one line per S id, U rule and field lesson, links, no quotes): the citations must resolve where the skill is installed in another project, and 0126/A's folder isn't installed. Options were bare ids pointing at this repository's braids/ (dead outside it) or copying sources.md whole (quotes not re-checked). ~60 lines.

## 2026-12-04 15:09Z

Decided: (scope, decide yourself) All 15 of 0126/A's rules kept, none dropped; renumbered into the brief's groups: A's rule 12 (memory metric) moved to Setup as rule 6, so A's 6-11 became 7-12. Field lessons L16 and L17 (no maintenance, disk floor) folded into the quiet-machine rule, L18 (estimates labelled) into the machinery rule. Added a Reviewing section with the blocking cases, which the reviewer pointer names.

## 2026-12-04 15:17Z

Found: `npm run verify -- -Tests` with a Pester file (test/pester/Install-Skills.Tests.ps1) passes it to node --test, which fails with ERR_UNKNOWN_FILE_EXTENSION in 60 ms; the gate's explicit set takes Node tests only. Ran the two Pester suites through scripts/Test-Pester.ps1 -Path instead (32 and 19 passed).
