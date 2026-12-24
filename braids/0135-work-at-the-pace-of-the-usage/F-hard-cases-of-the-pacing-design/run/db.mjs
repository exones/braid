// Read-only access to the trace database (~/.braid/trace.sqlite). Never writes.
import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";
import { join } from "node:path";
export function openRO() {
  return new DatabaseSync(process.env.BRAID_TRACE ?? join(homedir(), ".braid", "trace.sqlite"), { readOnly: true });
}
export const iso = (ms) => (ms == null ? null : new Date(ms).toISOString().slice(0, 16) + "Z");
export const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
