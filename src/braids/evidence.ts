// The two checks in code of what 0090 asks for (D0091.1): the shape of a brief's proof lines (`braid check`) and of a
// report's evidence sections (`braid accept`), never what they say. Items below the cutoff are not checked.
import { parseSections, sectionLines } from "./brief.js";
import type { Tree } from "./store.js";

/** The first braid number the checks apply to, unless BRAID.md's `evidence-from` names another. */
export const EVIDENCE_FROM = "0091";

export const REPORT_SECTIONS = ["Verified", "Assumed or not checked"] as const;

/** The cutoff of this project; `error` says why BRAID.md's `evidence-from` can't be used (`from` is then the default). */
export function evidenceFrom(tree: Tree): { readonly from: string; readonly error: string | null } {
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(tree.read("BRAID.md") ?? "")?.[1] ?? "";
  const raw = /^evidence-from:[ \t]*(.*?)[ \t\r]*$/m.exec(front)?.[1]?.replace(/^(["'])(.*)\1$/, "$2");
  if (raw === undefined) {
    return { from: EVIDENCE_FROM, error: null };
  }
  if (!/^\d{4}$/.test(raw)) {
    return { from: EVIDENCE_FROM, error: `BRAID.md: evidence-from must be a 4-digit braid number like ${EVIDENCE_FROM}; got: ${raw === "" ? "nothing" : raw}` };
  }
  return { from: raw, error: null };
}

/** Whether a braid (`0092`) or a strand (`0092/A`, by its braid's number) is checked. */
export function isChecked(id: string, from: string): boolean {
  return Number(id.slice(0, 4)) >= Number(from);
}

/** Why an item is checked, for the end of an error message. */
export function checkedFrom(from: string): string {
  return `(checked from braid ${from}; set evidence-from in BRAID.md to move the cutoff)`;
}

/** The boxes under `## Completion` whose next line isn't their `Proof:` line, two spaces further in; `line` is 1-based. */
export function missingProofs(brief: string): { line: number; box: string }[] {
  const lines = sectionLines(brief);
  return lines.flatMap(({ text, section, fenced }, i) => {
    const box = /^([ \t]*)[-*][ \t]+\[[ xX]\][ \t]+(.*?)\s*$/.exec(text);
    if (box === null || fenced || section?.toLowerCase() !== "completion" || lines[i + 1]?.text.startsWith(`${box[1] ?? ""}  Proof:`) === true) {
      return [];
    }
    return [{ line: i + 1, box: box[2] ?? "" }];
  });
}

/** What a report lacks of its two evidence sections, like `lacks ## Verified`, or null. */
export function reportProblem(report: string): string | null {
  const sections = parseSections(report.replace(/^\uFEFF/, ""));
  const lacks: string[] = [];
  const empty: string[] = [];
  for (const title of REPORT_SECTIONS) {
    const found = sections.filter((s) => s.title === title);
    if (found.length === 0) {
      lacks.push(`## ${title}`);
    } else if (found.every((s) => s.text === "")) {
      empty.push(`## ${title}`);
    }
  }
  const parts = [...(lacks.length > 0 ? [`lacks ${lacks.join(" and ")}`] : []), ...(empty.length > 0 ? [`has an empty ${empty.join(" and ")}`] : [])];
  return parts.length > 0 ? parts.join(" and ") : null;
}
