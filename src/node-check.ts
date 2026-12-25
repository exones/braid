// 0100/C: braid stops at once, with one line, on a Node.js outside `engines` in package.json (npm only warns at the
// install, and a command failed later with some other error). The CLI imports this module first, so it runs before any
// other module of braid does. It must load on old Node.js releases: keep its syntax plain and import nothing but builtins
// that they have.
import { readFileSync, writeSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Whether `version` (`v24.22.0`) satisfies `range`: alternatives separated by `||`, each of space-separated `>=x.y.z` and
 * `<x.y.z` parts, missing numbers 0.
 */
export function satisfies(version: string, range: string): boolean {
  const numbers = (text: string): number[] => {
    const parts = text.replace(/^v/, "").split("-")[0]!.split(".").map(Number);
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
  };
  const compare = (a: number[], b: number[]): number => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
  return range.split("||").some((alternative) => alternative.trim().split(/\s+/).every((part) => {
    const match = /^(>=|<)(\d+(?:\.\d+){0,2})$/.exec(part);
    // A form this reader doesn't know must not lock every command out; the test on package.json's range catches it.
    if (!match) return true;
    const difference = compare(numbers(version), numbers(match[2]!));
    return match[1] === "<" ? difference < 0 : difference >= 0;
  }));
}

/**
 * The range in words, for someone who doesn't read ranges: `24 (24.22.0 or newer) or 26 (26.13.0 or newer)`. Each
 * alternative has to be one major line (`>=24.22.0 <25`); any other range is given as written.
 */
export function inWords(range: string): string {
  const lines = range.split("||").map((alternative) => {
    const match = /^>=((\d+)\.\d+\.\d+) <(\d+)$/.exec(alternative.trim());
    return match && Number(match[3]) === Number(match[2]) + 1 ? `${match[2]} (${match[1]} or newer)` : null;
  });
  return lines.every((line) => line !== null) ? lines.join(" or ") : range;
}

const manifest = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")) as {
  engines: { node: string };
};
if (!satisfies(process.version, manifest.engines.node)) {
  writeSync(2, `braid needs Node.js ${inWords(manifest.engines.node)}; this is ${process.version}. Get it from https://nodejs.org/en/download. A version manager (Volta, nvm, fnm) may have picked the version this project pins.\n`);
  process.exit(1);
}
