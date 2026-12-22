// The `limits` table (0132/D): snapshots of each provider window, read from T3's provider caches
// (`<T3CODE_HOME>/caches/<instance>.json`, `usageLimits.windows`) by the collector, at most every 5 minutes. A snapshot is
// stamped with the cache's own `checkedAt` (when T3 measured), so a cache that did not refresh adds nothing. A window whose
// reset time has passed is skipped (its cached percentage is the last period's). Only the instance id, the window id, a
// percentage and times are stored: never the account (email, workspace) the cache also holds.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { t3Home } from "../braids/limits.js";

export const SNAPSHOT_EVERY_MS = 5 * 60_000;
const META_KEY = "limits_last";

export interface Snapshot {
  readonly provider: string;
  readonly window: string;
  readonly at: number;
  readonly usedPct: number;
  readonly resetsAt: number | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The windows every provider cache shows now: one entry per window with a usable percentage and a reset still ahead (or none). */
export function readSnapshots(caches: string, now: number): Snapshot[] {
  if (!existsSync(caches)) {
    return [];
  }
  const out: Snapshot[] = [];
  for (const name of readdirSync(caches).filter((n) => n.endsWith(".json")).sort()) {
    let usage: unknown;
    try {
      const parsed: unknown = JSON.parse(readFileSync(join(caches, name), "utf8").replace(/^﻿/, ""));
      usage = isRecord(parsed) ? parsed.usageLimits : undefined;
    } catch {
      continue;
    }
    if (!isRecord(usage) || isRecord(usage.unavailable) || typeof usage.checkedAt !== "string") {
      continue;
    }
    const at = Date.parse(usage.checkedAt);
    const list = Array.isArray(usage.windows) ? usage.windows : isRecord(usage.windows) ? Object.values(usage.windows) : [];
    if (Number.isNaN(at)) {
      continue;
    }
    for (const w of list) {
      if (!isRecord(w) || typeof w.id !== "string" || typeof w.usedPercent !== "number" || !Number.isFinite(w.usedPercent)) {
        continue;
      }
      const resets = typeof w.resetsAt === "string" && !Number.isNaN(Date.parse(w.resetsAt)) ? Date.parse(w.resetsAt) : null;
      if (resets !== null && resets <= now) {
        continue;
      }
      out.push({ provider: name.slice(0, -".json".length), window: w.id, at, usedPct: w.usedPercent, resetsAt: resets });
    }
  }
  return out;
}

/**
 * Takes the snapshots when the last take is at least 5 minutes old (`meta.limits_last`, the time of the take). Returns the
 * rows added. `caches` defaults to T3's folder; a missing folder adds nothing.
 */
export function snapshotLimits(db: DatabaseSync, now: Date, caches: string = join(t3Home(), "caches")): number {
  const last = Number((db.prepare("SELECT value FROM meta WHERE key = ?").get(META_KEY) as { value?: string } | undefined)?.value ?? 0);
  if (now.getTime() - last < SNAPSHOT_EVERY_MS) {
    return 0;
  }
  // A reading within 5 minutes of one stored (before or after, the same reading included) adds nothing: two snapshots of a window are at least 5 minutes apart by their own times.
  const have = db.prepare("SELECT 1 FROM limits WHERE provider = ? AND window = ? AND at > ? AND at < ?");
  const insert = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, ?, ?, ?, ?)");
  let added = 0;
  for (const s of readSnapshots(caches, now.getTime())) {
    if (have.get(s.provider, s.window, s.at - SNAPSHOT_EVERY_MS, s.at + SNAPSHOT_EVERY_MS) === undefined) {
      insert.run(s.at, s.provider, s.window, s.usedPct, s.resetsAt);
      added += 1;
    }
  }
  db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(META_KEY, String(now.getTime()));
  return added;
}
