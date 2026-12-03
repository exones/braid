## 2026-12-03 12:34Z

Found: No official source of per-thread usage exists. T3's MCP tool list, its thread listing, braid's T3 client and docs carry no contextUsage or tokenUsage (the t3 CLI isn't installed here), so usage reads the local database read-only.

## 2026-12-03 12:34Z

Found: The real database's column and field names beyond the brief could not be checked (no real reads allowed), so t3db.ts finds the time column with PRAGMA table_info, falls back to filtering in code, and every field it needs is optional or a reason for the transcript fallback. The PM's live check should confirm titles and context.

## 2026-12-03 12:34Z

Fixed: usage.test.ts would have opened the real T3 database now that auto is the default. Each existing test passes a missing database path (t3Db option), so they never touch ~/.t3.
