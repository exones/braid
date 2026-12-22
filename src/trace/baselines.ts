// Named baselines (0132/G): a saved period to compare later periods with. Stored in `~/.braid/baselines.json` next to
// `trace.json`, so the trace schema stays at version 1; a baseline holds the period and its scope, never numbers: the numbers
// are read from the calls each time (so a price change or a late collect shows in both sides alike).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { braidHome } from "../notify/config.js";

export interface Baseline {
  readonly name: string;
  /** The scope: a programme and/or a project; null is everything. */
  readonly programme: string | null;
  readonly project: string | null;
  /** The period, ISO times: from (inclusive) until (exclusive). */
  readonly since: string;
  readonly until: string;
  readonly created: string;
}

export const baselinesFile = (home: string = braidHome()): string => join(home, "baselines.json");

export function readBaselines(home: string = braidHome()): Baseline[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(baselinesFile(home), "utf8"));
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.flatMap((b: unknown): Baseline[] => {
      const r = b as Record<string, unknown>;
      const text = (v: unknown): v is string => typeof v === "string" && v !== "";
      if (!text(r.name) || !text(r.since) || !text(r.until) || !text(r.created) || Number.isNaN(Date.parse(r.since)) || Number.isNaN(Date.parse(r.until))) {
        return [];
      }
      return [{ name: r.name, programme: text(r.programme) ? r.programme : null, project: text(r.project) ? r.project : null, since: r.since, until: r.until, created: r.created }];
    });
  } catch {
    return [];
  }
}

function write(list: readonly Baseline[], home: string): void {
  mkdirSync(home, { recursive: true });
  const file = baselinesFile(home);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(list, null, 2)}\n`);
  renameSync(tmp, file);
}

/** Saves a baseline; a name already used is refused (`replace` overwrites on purpose). */
export function saveBaseline(b: Baseline, home: string = braidHome(), replace = false): void {
  const list = readBaselines(home);
  if (list.some((x) => x.name === b.name) && !replace) {
    throw new Error(`a baseline named "${b.name}" exists; delete it first (braid stats baseline delete "${b.name}") or save under another name`);
  }
  write([...list.filter((x) => x.name !== b.name), b], home);
}

export function deleteBaseline(name: string, home: string = braidHome()): boolean {
  const list = readBaselines(home);
  if (!list.some((x) => x.name === name)) {
    return false;
  }
  write(list.filter((x) => x.name !== name), home);
  return true;
}
