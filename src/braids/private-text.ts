// The one check of text a person or an agent gives for a record branch (0162/C for holds, 0093/B for every command): `braid-records`,
// `braid-inbox` and `pm/<slug>` are public, so a text that names a local path, this machine's user or host name, a Tailscale name or an
// IP address is refused before anything is written, naming the words found. It sits where the text enters, never in the record write:
// what the board writes itself, and marks on records already there, are never refused. An agent's question in T3, which the board copies, can't be
// refused either: a neutral line takes its place (src/board/t3-requests.ts, 0093/D). It knows only this machine's names: another
// person's name, a client's or another machine's bare name passes, so a passed check is no promise that the text is clean.
// What only looks private (a four-part number, an email address) is refused until a log of a braid says what it is: the writer judges
// it, once per project, and the reviewer reads the judgement.
import { readdirSync, readFileSync } from "node:fs";
import { hostname, userInfo } from "node:os";
import { join } from "node:path";
import { THREAD_FLAGS } from "../commands/thread-flags.js";
import { beforeNewPath, localPrefixes, pathsIn } from "./cleanup-request.js";
import { LockError } from "./state.js";
import { LOG_FILE } from "./store.js";

/** The kinds of private detail the check knows, each with what to write instead. */
const INSTEAD = {
  "a local path": ["a path relative to the repository (~ for the home folder)"],
  "this machine's user or host name": ['"the user"', '"the PC"'],
  "a Tailscale name": ['"the PC"', '"a phone"'],
  "an IP address": ['"the PC"', '"a phone"'],
  "an email address": ['"the user"', '"a colleague"'],
} as const;
export type PrivateKind = keyof typeof INSTEAD;

/** What a text holds of one kind: the words themselves, each once, in the order they stand. */
export interface PrivateFind {
  readonly kind: PrivateKind;
  readonly words: readonly string[];
}

/** A text refused because the record branch it would go to is public. A `LockError`, so every command and board action says it. */
export class PublicTextError extends LockError {}

let namesGiven: readonly string[] | undefined;

/** Sets, or with undefined clears, the names the check takes for this machine's, so a test can plant made-up ones. */
export function namesForTest(names: readonly string[] | undefined): void {
  namesGiven = names;
}

/** This machine's user and host names: each at least 3 characters (a host's first label too). */
export function machineNames(): readonly string[] {
  if (namesGiven !== undefined) {
    return namesGiven;
  }
  const names: string[] = [];
  try {
    names.push(userInfo().username);
  } catch {
    // no user name to read
  }
  const host = hostname();
  names.push(host, host.split(".")[0] ?? "");
  return [...new Set(names.filter((n) => n.length >= 3))];
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A Tailscale machine name (`box.tail1234.ts.net`). */
const TAILSCALE = /(?<![\w-])[\w-]+(?:\.[\w-]+)*\.ts\.net(?![\w-])/gi;
/** An IPv4 address. */
const IPV4 = /(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.]*\d)/g;
/** What stands before a four-part version number (`version 21.2.0.5`, `versions 21.2.0.5 and 21.1.2.10`): the same shape as an address, and no address. */
const VERSION_BEFORE = /(?<![\p{L}\p{N}_])versions?(?: number)?[\s:=`"'(]*(?:(?:\d{1,3}\.){3}\d{1,3}[`"')]*(?:\s*(?:,|\/)\s*(?:and |or )?|\s+(?:and|or|to)\s+)[`"'(]*)*$/iu;
/** An IPv6 address: eight groups, or a shortened one with `::` (a `:19` alone is a line number). */
const IPV6 = /(?<![\w:])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:)+|:):[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)(?![\w:])/gi;
/** An address every machine has: loopback, or "any address" to bind to; or a whole network's (`10.0.0.0`, also a .NET version). It names nothing. */
const EVERYWHERE = /^(?:127(?:\.\d+){3}|(?:10|0)\.0\.0\.0|(?:0*:){2,7}0*1)$/;
/** An address of a home, office or Tailscale network, or of one network card. It is never a version number that somebody may wave through. */
const AT_HOME = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|169\.254\.|f[cd][0-9a-f]{2}:|fe80:)/i;
/** An email address; the name before the host of a URL (`https://<name>@host`) is a sign-in name. */
const EMAIL = /(?<![\w.%+-]|:\/\/)[\w.%+-]+@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}(?![\w-])/gi;
/** An email address that names nobody: a program's, one made for examples, `git@host`, or a picture's name (`icon@2x.png`). */
const NOBODY = /^(?:git|no-?reply)@|@(?:\d+x\.[a-z]+|(?:[\w-]+\.)*(?:example(?:\.(?:com|org|net))?|test|invalid|localhost|users\.noreply\.github\.com))$/i;
/**
 * The owner in the address of a GitHub repository (`https://github.com/<owner>/<repo>`, also without the scheme, `api.github.com/repos/<owner>/<repo>`,
 * `git@github.com:<owner>/<repo>`). It is public and often the user's name on the machine too, so it passes there and nowhere else. The host must
 * be GitHub's own: no letter, dot, dash, `@` or slash before it, and its own separator right after it.
 */
const GITHUB_OWNER = /(?<=(?<![\p{L}\p{N}_.@:/-])(?:(?:https?:\/\/)?(?:github\.com\/|api\.github\.com\/repos\/)|git@github\.com:))[a-z\d][a-z\d-]*(?=\/[\w.-])/giu;
/** A path separator as a URL writes it, once encoded or more (`%5C`, `%252F`). */
const CODED = "(?:%(?:25)*(?:5c|2f))+";

/** A URL-encoded path into a home folder: on a drive anyone's (`C%3A%5CUsers%5C<name>`), else only one of `whole` (this machine's names), since `%2Fhome%2F<word>` may be a route. */
const codedHome = (whole: string): RegExp =>
  new RegExp(`(?:(?<![\\p{L}\\p{N}_])|(?<=%(?:25)*[0-9a-f]{2}))(?:[a-z](?:%(?:25)*3a|:)${CODED}(?:Users|home)${CODED}[\\p{L}\\p{N}_]${whole === "" ? "" : `|(?:Users|home)${CODED}(?:${whole})(?![\\p{L}\\p{N}_])`})[\\p{L}\\p{N}_.%~-]*`, "giu");

/** `text` with each span blanked, so what follows it keeps its place. */
const blank = (text: string, spans: readonly { readonly at: number; readonly path: string }[]): string =>
  spans.reduce((t, s) => t.slice(0, s.at) + " ".repeat(s.path.length) + t.slice(s.at + s.path.length), text);

/** `/home/<word>` with no further folder on its line is a web route as often as a folder (0197); `/private/var`, `tmp` and `etc` are macOS folders. */
const ROUTE = /^\/(?:home|media|private(?!\/(?:var|tmp|etc)\/?$))\/([\w.-]+)\/?$/;
/** The line break of a home path split directly before or after its first folder (`/home/` or `C:\Users\` at a line's end). */
const SPLIT_HOME = /(?<=[\\/](?:Users|home))\r?\n(?=[\\/])|(?<=[\\/](?:Users|home)[\\/])\r?\n(?=[\p{L}\p{N}_])|(?<=[\\/])\r?\n(?=(?:Users|home)[\\/])/giu;
/** The shape of a T3 thread id: a uuid, with the words T3 puts around it. */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const T3_THREAD = new RegExp(`^(?:(?:thread|delegated-task|command|mcp|launch|delegate-task)(?::|%3A))*${UUID}(?:(?::|%3A)(?:delegate-task|${UUID}))*$`, "i");

/** What in a text names this machine or the network, by kind: local paths (as `pathsIn` finds them), user or host names, Tailscale names, IP addresses; empty when nothing does. */
export function privateIn(text: string, root: string, names: readonly string[] = machineNames()): PrivateFind[] {
  text = text.replace(SPLIT_HOME, "");
  const spans = (t: string, re: RegExp) => [...t.matchAll(re)].map((m) => ({ at: m.index, path: m[0] }));
  // A longer name first, so a host is named whole and not by its first label. Next to a hyphen it is still the name (`fix-<name>-path`).
  const whole = [...names].sort((a, b) => b.length - a.length).map(escape).join("|");
  const prefixes = localPrefixes(root, []);
  const plain = pathsIn(text, prefixes);
  const coded = spans(blank(text, plain), codedHome(whole));
  const own = names.length === 0 ? null : new RegExp(`^(?:${whole})$`, "iu");
  // A route is left to the other checks; after `file://`, or when it is this machine's, it stays a path. So does one with a slash later on
  // its line: the path reading stops at a space, a quote or a bracket, and a folder's name may hold any of them.
  const route = (p: { readonly path: string; readonly at: number }): boolean => {
    const word = ROUTE.exec(p.path)?.[1];
    return word !== undefined && !own?.test(word) && !text.slice(0, p.at).endsWith("file://") && !prefixes.includes(p.path) && !/[\\/]/.test(beforeNewPath(text.slice(p.at + p.path.length)));
  };
  const paths = [...plain.filter((p) => !route(p)), ...coded];
  // A name or address inside a path is named with the path; the owner in a GitHub address is no private name.
  const seen = blank(text, paths);
  const rest = blank(seen, spans(seen, GITHUB_OWNER));
  const all = (...patterns: readonly RegExp[]): string[] => patterns.flatMap((re) => [...rest.matchAll(re)].map((m) => m[0]));
  const found: readonly (readonly [PrivateKind, readonly string[]])[] = [
    ["a local path", paths.map((p) => p.path)],
    ["this machine's user or host name", names.length === 0 ? [] : all(new RegExp(`(?<![\\p{L}\\p{N}_])(?:${whole})(?![\\p{L}\\p{N}_])`, "giu"))],
    ["a Tailscale name", all(TAILSCALE)],
    // A shortened IPv6 address needs a digit: `db::add` and `a::b` are code.
    ["an IP address", [...[...rest.matchAll(IPV4)].filter((m) => AT_HOME.test(m[0]) || !VERSION_BEFORE.test(rest.slice(Math.max(0, m.index - 200), m.index))).map((m) => m[0]), ...all(IPV6)].filter((a) => !EVERYWHERE.test(a) && !(a.includes("::") && !/\d/.test(a)))],
    ["an email address", all(EMAIL).filter((a) => !NOBODY.test(a))],
  ];
  return found.flatMap(([kind, words]) => (words.length === 0 ? [] : [{ kind, words: [...new Set(words)] }]));
}

/** Whether a word only looks like a private detail: the one who wrote it knows, the check doesn't. */
const unclear = (kind: PrivateKind, word: string): boolean => kind === "an email address" || (kind === "an IP address" && !AT_HOME.test(word));

/** What a `Public:` line says: the words it calls public, and the line itself. Without a word on what they are it says nothing. */
function publicLine(line: string): { readonly words: readonly string[]; readonly line: string } | null {
  const said = /^\s*(?:[-*] )?Public: (.+)$/.exec(line)?.[1];
  if (said === undefined) {
    return null;
  }
  const words = [IPV4, IPV6, EMAIL].flatMap((re) => [...said.matchAll(re)].map((m) => m[0]));
  const rest = words.reduce((t, w) => t.replaceAll(w, " "), said);
  return words.length === 0 || !/\p{L}{3}/u.test(rest) ? null : { words, line: said.trim() };
}

/** The `Public: <word>, <what it is>` lines in the logs of one folder of an item, for the reviewer and for the check. */
export function publicLines(dir: string): { readonly words: readonly string[]; readonly line: string }[] {
  const names = readdirSync(dir).filter((f) => LOG_FILE.test(f)).sort();
  return names.flatMap((f) => readFileSync(join(dir, f), "utf8").split(/\r?\n/)).flatMap((l) => publicLine(l) ?? []);
}

/** What the logs of this checkout's braids call public, so each word is judged once and not in every braid. */
function allPublicLines(root: string): { readonly words: readonly string[]; readonly line: string }[] {
  const folders = (dir: string): string[] => {
    try {
      return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dir, e.name));
    } catch {
      return [];
    }
  };
  const braids = folders(join(root, "braids"));
  return [...braids, ...braids.flatMap(folders)].flatMap(publicLines);
}

/** The `Public:` lines, of any braid, for a word that stands in a file of this item's folder: what let the word through. */
export function publicLinesFor(root: string, dir: string): string[] {
  const texts = readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), "utf8"));
  return [...new Set(allPublicLines(root).filter((p) => p.words.some((w) => texts.some((t) => t.includes(w)))).map((p) => p.line))];
}

/** One text of a command: `what` names it in the refusal (`the answer`, `--why`). `already`: what GitHub has of it; a word in there is public, so it passes. */
export type PublicField = readonly [what: string, text: string | null | undefined, already?: () => string];

/**
 * Refuses texts that would publish on `branch` what `privateIn` finds, before anything is written: which field, each word found, what to
 * write instead, and `nothing` (what didn't happen). A word that only looks private passes once a log calls it public. `typed`: the user
 * typed the text on the board, so the refusal doesn't send them to a log.
 */
export function checkPublicText(root: string, branch: string, fields: readonly PublicField[], nothing = "nothing was recorded", names: readonly string[] = machineNames(), typed = false): void {
  let known: ReadonlySet<string> | undefined;
  const bad = fields.flatMap(([what, text, already]) => {
    const all = text == null ? [] : privateIn(text, root, names);
    const there = all.length === 0 || already === undefined ? [] : privateIn(already(), root, names);
    const found = all.flatMap((f) => {
      const words = f.words.filter((w) => !there.some((t) => t.kind === f.kind && t.words.includes(w)) && !(unclear(f.kind, w) && (known ??= new Set(allPublicLines(root).flatMap((p) => p.words))).has(w)));
      return words.length === 0 ? [] : [{ kind: f.kind, words }];
    });
    return found.length === 0 ? [] : [{ what, found }];
  });
  if (bad.length === 0) {
    return;
  }
  const said = bad.map(({ what, found }) => `${what} would be published on ${branch} and name ${found.map((f) => `${f.kind} (${f.words.join(", ")})`).join(" and ")}`).join("; ");
  const instead = [...new Set(bad.flatMap((b) => b.found.flatMap((f): readonly string[] => INSTEAD[f.kind])))].join(" or ");
  const open = [...new Set(bad.flatMap((b) => b.found.flatMap((f) => f.words.filter((w) => unclear(f.kind, w)))))];
  const judge =
    open.length === 0
      ? ""
      : typed
        ? open.some((w) => /^[\d.]+$/.test(w)) ? ' (a version number: put the word "version" before it)' : ""
        : `. ${open.join(", ")} may be harmless, like a version number or a made-up example: if you know it is, say so with braid log <braid_id> "Public: ${open[0]}, <what it is>" and run this again; if you aren't sure, ask the user in your chat, not on the board, which is public too`;
  throw new PublicTextError(`${said}: write ${instead} instead${judge}; ${nothing}`);
}

/**
 * Refuses a `--thread` (or `--child`) value that names a private detail, before the command runs (0197): commands put it on the public
 * record. Every one given counts, and an id of T3's shape always passes.
 */
export function checkThreadText(command: string, args: readonly string[], root: string, names: readonly string[] = machineNames()): void {
  const flags = Object.hasOwn(THREAD_FLAGS, command) ? (THREAD_FLAGS[command] ?? []) : [];
  const fields = args.flatMap((a, i): PublicField[] =>
    flags.flatMap((f): PublicField[] => {
      const value = a === f ? args[i + 1] : a.startsWith(`${f}=`) ? a.slice(f.length + 1) : undefined;
      return value === undefined || T3_THREAD.test(value) ? [] : [[f, value]];
    }),
  );
  checkPublicText(root, "a public record branch", fields, "nothing was recorded", names);
}
