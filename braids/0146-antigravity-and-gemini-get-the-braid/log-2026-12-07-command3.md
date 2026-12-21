## 2026-12-07 16:58Z

Found: Incident: my first "fails before" run of the new default-target test used the old installer with no -Target; it ignored the test USERPROFILE/HOME and installed the Pester fixture skills into the real home, removing the real braid skills (PM reinstalled). The test now uses a -ListTargets switch that cannot install; all installer tests pass -Target (see report.md Surprises).
