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

// The user names whose home folder paths must not appear either, by hash (0093). The list is only for that: a name alone passes, and
// so does a made-up name in an example path.
const HOME_NAMES = new Set<string>(["c6298c276cf27f3b04cbec34a481e8301c72ce8dde47aa46ee5b7ae8887e30ab"]);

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

/**
 * Every line in `files` with a home folder path whose name's hash is in `names`: `Users` or `home`, then slashes of any kind and number,
 * plain or URL-encoded (`C%3A%5CUsers%5C<name>`), then the name; or a folder name made of the path, its parts joined with dashes (`C--Users-<name>-code`).
 */
export function findHomePaths(files: Iterable<{ path: string; text: string }>, names: ReadonlySet<string>): Hit[] {
  const hits: Hit[] = [];
  const homes = /(?:\b|(?<=%(?:25)*[0-9a-f]{2}))(?:Users|home)(?:[\\/]|%(?:25)*(?:5c|2f))+([\p{L}\p{N}_.-]*[\p{L}\p{N}_])/giu;
  // Where the name ends can't be told from a dash in it, so each longer reading is tried: `ann`, `ann-lee`, `ann-lee-code`.
  const joined = /(?<![\p{L}\p{N}_])(?:[a-z]-+)?(?:Users|home)-+([\p{L}\p{N}_.]+(?:-+[\p{L}\p{N}_.]+)*)/giu;
  const readings = (name: string): string[] => [...name.matchAll(/-+|$/g)].map((m) => name.slice(0, m.index));
  for (const f of files) {
    f.text.split("\n").forEach((text, i) => {
      if ([...text.matchAll(homes)].some((m) => names.has(hash(m[1]!))) || [...text.matchAll(joined)].some((m) => readings(m[1]!).some((n) => names.has(hash(n))))) hits.push({ path: f.path, line: i + 1 });
    });
  }
  return hits;
}

let tracked: { path: string; text: string }[] | undefined; // read once: two tests go through the whole tree

function trackedFiles(): { path: string; text: string }[] {
  if (tracked) return tracked;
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
  return (tracked = files);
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

test("the home folder check finds each slash, URL-encoded and dash-joined form of a planted name, and passes made-up and longer names and the name alone", () => {
  const planted = new Set([hash("Acme")]);
  const bad = [
    "C:\\Users\\acme\\.braid",
    '{"path":"C:\\\\Users\\\\acme\\\\x"}',
    "C:/Users/Acme/x",
    "cd /c/Users/acme",
    "see /home/acme.",
    "(c:\\users\\ACME)",
    "file=C%3A%5CUsers%5Cacme%5Cx",
    "?path=c%3a%2fusers%2facme%2fx",
    "%2Fhome%2Facme",
    "C%253A%255CUsers%255Cacme",
    "~/.claude/projects/C--Users-acme-code-x",
    "projects/c--users-ACME/y",
    "-home-acme-work",
  ];
  const good = ["C:\\Users\\someone\\x", "/home/fakeuser/x", "/home/acmes/x", "C:/Users/acme-two/x", "github.com/acme/braid", "~/.braid", "Users acme", "C%3A%5CUsers%5Csomeone", "C--Users-someone-acme", "C--Users-acmes-x", "back-home-someone"];
  const text = [...bad, ...good].join("\n");
  assert.deepEqual(findHomePaths([{ path: "run/a.txt", text }], planted), bad.map((_, i) => ({ path: "run/a.txt", line: i + 1 })));
});

test("the hash lists hold hashes only", () => {
  for (const h of [...BANNED, ...HOME_NAMES]) assert.match(h, /^[0-9a-f]{64}$/);
});

test("no tracked file or file name holds a banned word", () => {
  const files = trackedFiles();
  assert.ok(files.length > 500, `only ${files.length} tracked files were read`);
  const hits = findBanned(files, BANNED);
  assert.deepEqual(hits, [], `a banned word is in: ${hits.map((h) => `${h.path}:${h.line}`).join(", ")}`);
});

test("no tracked file holds a path into the user's home folder", () => {
  const hits = findHomePaths(trackedFiles(), HOME_NAMES);
  assert.deepEqual(hits, [], `write ~ for the home folder in: ${hits.map((h) => `${h.path}:${h.line}`).join(", ")}`);
});

// Broken on purpose for one CI run (0210's red proof); the next commit takes it out.
test("0210 red proof: broken on purpose", () => assert.fail("broken on purpose"));
