import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// A word that must not appear in a tracked file (0181): the repository is public, and a client's name was asked to stay out of
// it. Only the SHA-256 of each lowercased word is kept here, never the word. To ban a second word, add the hash of its
// lowercase form to BANNED (`node -e "console.log(require('crypto').createHash('sha256').update('word').digest('hex'))"`);
// the test then names every file and line that holds it as a whole word in any case, and the file names too.
const BANNED = new Set<string>([
  "ef596afecad3574a7a72da11290c175db1d16accba53d1ab085f9ad438c19ab8", // the name
  "64f8be2b502aec73349400fb7ecd201c922e857f0e7c332b7fe2a91f6bd7b83f", // its long form
]);

const hash = (word: string): string => createHash("sha256").update(word.toLowerCase()).digest("hex");

interface Hit {
  path: string;
  line: number;
}

/** Every place in `files` that holds a word whose hash is in `banned`; line 0 is the file's own name. */
export function findBanned(files: Iterable<{ path: string; text: string }>, banned: ReadonlySet<string>): Hit[] {
  const hits: Hit[] = [];
  const words = /[A-Za-z]+/g;
  for (const f of files) {
    if ([...f.path.matchAll(words)].some((m) => banned.has(hash(m[0])))) hits.push({ path: f.path, line: 0 });
    f.text.split("\n").forEach((text, i) => {
      if ([...text.matchAll(words)].some((m) => banned.has(hash(m[0])))) hits.push({ path: f.path, line: i + 1 });
    });
  }
  return hits;
}

function trackedFiles(): { path: string; text: string }[] {
  const out = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 });
  const files: { path: string; text: string }[] = [];
  for (const path of out.split("\0").filter(Boolean)) {
    let buf: Buffer;
    try {
      buf = readFileSync(path);
    } catch {
      continue; // listed but absent (a submodule or a file deleted in the working tree)
    }
    if (buf.includes(0)) files.push({ path, text: "" }); // binary: only its name is checked
    else files.push({ path, text: buf.toString("utf8") });
  }
  return files;
}

test("the check finds a planted copy, names its file and line, and ignores longer words", () => {
  const planted = new Set([hash("Acme")]);
  const files = [
    { path: "docs/a.md", text: "one\ntwo ACME three\nthree" },
    { path: "docs/acme.md", text: "clean" },
    { path: "docs/b.md", text: "acmeish and pacme and acme_x" },
    { path: "docs/c.md", text: "nothing here" },
  ];
  assert.deepEqual(findBanned(files, planted), [
    { path: "docs/a.md", line: 2 },
    { path: "docs/acme.md", line: 0 },
    { path: "docs/b.md", line: 1 },
  ]);
});

test("the hash list holds hashes only", () => {
  for (const h of BANNED) assert.match(h, /^[0-9a-f]{64}$/);
});

test("no tracked file or file name holds a banned word", () => {
  const files = trackedFiles();
  assert.ok(files.length > 500, `only ${files.length} tracked files were read`);
  const hits = findBanned(files, BANNED);
  assert.deepEqual(hits, [], `a banned word is in: ${hits.map((h) => `${h.path}:${h.line}`).join(", ")}`);
});
