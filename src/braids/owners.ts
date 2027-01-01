// Which thread owns a braid (`braid take`), on this computer: `.braid/owners.json`; and what counts as its user's yes to a merge.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mainCheckout } from "./repo.js";

export const ownersFile = (root: string): string => join(mainCheckout(root), ".braid", "owners.json");

export function readOwners(file: string): Record<string, string> {
  try {
    const all: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof all === "object" && all !== null && !Array.isArray(all) ? Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
  } catch {
    return {}; // nobody took a braid yet
  }
}

/** The thread that took the braid on this computer; null for a braid of the older skills. */
export const ownerOf = (root: string, number: string): string | null => readOwners(ownersFile(root))[number] ?? null;

/** A plain yes to a merge request and nothing else: what the board writes, a short word, or the user's words recorded after "Merge it:". */
export const saysMerge = (answer: string): boolean =>
  /^(?:[A-Z]\s*[:.)]\s*)?(?:merge(?: it)?|yes|ok|okay|go|go ahead)\s*[.!]?\s*(?:\((?:recommended|the PM merges)\))?$/i.test(answer.trim()) || /^(?:Merge #\d+ at [0-9a-f]{7,40}(?:, from the board)?\.?$|Merge it:)/i.test(answer.trim());
