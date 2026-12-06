## 2026-12-03 19:56Z

Found: the docs gate already rejected markdown links leaving a skill folder, but never looked at backticked paths, which is how docs/braids-format.md got through. Extended Add-SkillContainmentFindings with a backtick check (docs/ src/ scripts/ test/ ../../, bare docs/ allowed); it flagged 7 hits before the fixes and none after.

## 2026-12-03 20:23Z

Fixed: the first spaced-span version trimmed leading dots off every word, so `../../scripts/x.ps1` became `/scripts/x.ps1` and the older Pester case failed. Leading punctuation is now trimmed separately from trailing.
