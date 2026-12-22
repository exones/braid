// Imported right after the git pin by a test file whose code reads the machine's ~/.braid without a `home` argument
// (the thresholds in limits.json, read by `braid pauses`, the steerer and the board's limits view, 0135): HOME and
// USERPROFILE point at a fresh temp folder for this process and what it spawns, so no test reads or writes the real
// ~/.braid. The git pin removes the folder at exit; tests set their git identity themselves.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const scratchHome = mkdtempSync(join(tmpdir(), "braid-home-"));
process.env["HOME"] = scratchHome;
process.env["USERPROFILE"] = scratchHome;
