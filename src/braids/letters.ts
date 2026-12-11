/** Strand letters: `A` to `Z`, then `AA` to `ZZ`. Shorter ids sort first, then alphabetically. */

/** Order two strand letters: `Z` before `AA`, `AZ` before `BA`. */
export const compareLetters = (a: string, b: string): number => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);

/** The letter after `last` (`Z` → `AA`, `AZ` → `BA`); null after `ZZ`. */
export function letterAfter(last: string | undefined): string | null {
  if (last === undefined) {
    return "A";
  }
  const code = (c: string): number => c.charCodeAt(0) - 65;
  if (last.length === 1) {
    return last === "Z" ? "AA" : String.fromCharCode(65 + code(last) + 1);
  }
  const [x = "A", y = "A"] = last;
  if (y !== "Z") {
    return x + String.fromCharCode(y.charCodeAt(0) + 1);
  }
  return x === "Z" ? null : `${String.fromCharCode(x.charCodeAt(0) + 1)}A`;
}

/** Order two item ids (`0151`, `0151/Z`, `0151/AA`): by braid number, the braid before its strands, strands by `compareLetters`. */
export function compareIds(a: string, b: string): number {
  const [na = "", la = ""] = a.split("/");
  const [nb = "", lb = ""] = b.split("/");
  return na < nb ? -1 : na > nb ? 1 : compareLetters(la, lb);
}
