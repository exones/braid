import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hashFor, metricsHash, parseHash, programmeHash, tokenOfHash } from "../src/board/route.ts";

// The page's session token (web/src/api.ts, 0190/C and 0190/K) with browser stand-ins: what an address opened in the board's own
// tab does. Every token is made up.
const made = (digits: string): string => digits.repeat(48).slice(0, 48);
const [A, B, C, D] = [made("a1"), made("b2"), made("c3"), made("d4")];
const stored = new Map<string, string>();
const listeners: (() => void)[] = [];
/** Every request the page made: its address, the token header and the body. */
const requests: { url: string; token: string; body: string }[] = [];
/** The tab's history entries; the last is the current one. */
const entries = [`/#token=${A}`];
const location = { hash: `#token=${A}`, pathname: "/", search: "" };
let session: "answers" | "unreachable" | "absent" = "answers";
/** How many of the next session checks fail, after any hold. */
let unanswered = 0;
/** Takes over the next session checks: `never` answers none (it ends only when the page gives up), `held` waits for `answer`. */
let checks: "at once" | "never" | "held" = "at once";
const held: (() => void)[] = [];
/** The running board's token. */
let accepted = A;
const reply = (status: number) => ({ status, ok: status < 300, headers: new Headers({ "content-type": "application/json" }), json: async () => (status < 300 ? {} : { error: "refused" }), text: async () => "{}" });

Object.assign(globalThis, {
  location,
  history: {
    replaceState: (_state: unknown, _title: string, url: string) => {
      entries[entries.length - 1] = url;
      location.hash = url.includes("#") ? url.slice(url.indexOf("#")) : "";
    },
  },
  sessionStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
  addEventListener: (type: string, listener: () => void) => void (type === "hashchange" && listeners.push(listener)),
  fetch: async (url: string, init: { headers: Record<string, string>; body?: string; signal?: AbortSignal }) => {
    const token = init.headers["x-braid-token"] ?? "";
    requests.push({ url, token, body: init.body ?? "" });
    if (url === "/api/session" && session === "unreachable") {
      throw new TypeError("fetch failed");
    }
    if (url === "/api/session" && checks === "never") {
      await new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    }
    if (url === "/api/session" && checks === "held") {
      await new Promise<void>((resolve) => held.push(resolve));
    }
    if (url === "/api/session" && unanswered > 0) {
      unanswered--;
      throw new TypeError("fetch failed");
    }
    if (url === "/api/session" && session === "absent") {
      return reply(404);
    }
    return reply(token !== accepted ? 403 : url === "/api/session" ? 204 : 200);
  },
});

// A computed specifier keeps the page's module, which needs the browser's types, out of the Node typecheck.
const { postAction, signInNote } = (await import(new URL("../web/src/api.ts", import.meta.url).href)) as { postAction(name: string): Promise<unknown>; signInNote(): "incomplete" | "unchecked" | null };
const { SignInLine } = (await import(new URL("../web/src/SignInLine.ts", import.meta.url).href)) as { SignInLine(props: { note: string | null }): null };
/** The line as the page renders it now. */
const line = (): string => renderToStaticMarkup(createElement(SignInLine, { note: signInNote() }));

/** Opens the address `hash` in the tab, as following a link there does; returns the address left. */
function visit(hash: string): string {
  location.hash = hash;
  entries.push(`/${hash}`);
  listeners.forEach((l) => l());
  return location.hash;
}
/** Sends an action and returns the token it carried, whether or not the board takes it. */
async function act(): Promise<string | undefined> {
  await postAction("refresh").catch(() => undefined);
  return requests.at(-1)?.token;
}

test("the page keeps the opened URL's token, replaces it only with one the board accepts, and cleans the address", async () => {
  assert.equal(location.hash, "", "the first load takes the token off the address");
  assert.deepEqual(entries, ["/"], "and off its history entry");
  assert.equal(await act(), A);
  assert.equal(visit(`#token=${B}`), "");
  assert.equal(await act(), A, "an earlier run's token leaves the working one");
  session = "unreachable";
  accepted = C;
  visit(`#token=${C}`);
  assert.equal(await act(), A, "no check, no change");
  session = "answers";
  visit(`#token=${C}`);
  assert.equal(await act(), C);
});

const BOARD = { id: null, inbox: false, tab: "brief", project: null, programme: null };
/** A damaged form of the address with the token `t`: `clean` when a usable token is left in it. */
const DAMAGED: readonly [name: string, form: (t: string) => string, clean: boolean][] = [
  ["a leading slash", (t) => `#/token=${t}`, true],
  ["two slashes", (t) => `#//token=${t}`, true],
  ["an encoded slash", (t) => `#%2Ftoken=${t}`, true],
  ["a second #", (t) => `#/#token=${t}`, true],
  ["a trailing dot", (t) => `#token=${t}.`, true],
  ["a trailing space", (t) => `#token=${t} `, true],
  ["%20", (t) => `#token=${t}%20`, true],
  ["%20 twice encoded", (t) => `#token=${t}%2520`, true],
  ["a comma", (t) => `#token=${t},`, true],
  ["a bracket after", (t) => `#token=${t})`, true],
  ["brackets around", (t) => `#(token=<${t}>)`, true],
  ["a space before the value", (t) => `#token=%20${t}`, true],
  ["upper case", (t) => `#TOKEN=${t.toUpperCase()}`, true],
  ["an encoded =", (t) => `#/Token%3D${t}`, true],
  ["a zero-width space", (t) => `#%E2%80%8Btoken=${t}%E2%80%8B`, true],
  ["a ?tab= after it", (t) => `#/token=${t}?tab=report`, true],
  ["the address twice", (t) => `#token=${t}#token=${t}`, true],
  ["after an item", (t) => `#/0190#token=${t}`, true],
  ["as an item's query", (t) => `#/0190?token=${t}`, true],
  ["a colon for the =", (t) => `#token:${t}`, true],
  ["no =", (t) => `#token${t}`, true],
  ["a letter of the word lost", (t) => `#oken=${t}`, true],
  ["the token alone", (t) => `#${t}`, true],
  ["the token as a route", (t) => `#/p/braid/${t.toUpperCase()}`, true],
  ["every character percent-encoded", (t) => `#/0190?x=${[...t].map((c) => `%${c.charCodeAt(0).toString(16)}`).join("")}`, true],
  ["run into a word", (t) => `#token=${t}thanks`, true],
  ["a stray % before it", (t) => `#%${t}`, true],
  ["a stray % after an item's token=", (t) => `#/0190?token=%${t}`, true],
  ["an encoded % before it", (t) => `#/0190/%25${t}`, true],
  ["a cut token", (t) => `#token=${t.slice(0, 20)}`, false],
  ["a cut token and a dot", (t) => `#/token=${t.slice(0, 40)}.`, false],
  ["an empty value", () => "#token=", false],
  ["one digit too many", (t) => `#token=${t}0`, false],
  ["one digit too many, alone", (t) => `#/0190/${t}0`, false],
  ["half an escape for the =", (t) => `#/0190?token%3${t}`, false],
  ["a space inside", (t) => `#token=${t.slice(0, 24)}%20${t.slice(24)}`, false],
];

test("a damaged token address is cleaned at once, and no part of its text reaches the page or a request", async () => {
  for (const [name, form, clean] of DAMAGED) {
    const hash = form(D);
    assert.deepEqual(parseHash(hash), BOARD, `${name}: the page shows the board, not the text`);
    const from = requests.length;
    assert.equal(visit(hash), "", `${name}: the address`);
    assert.equal(entries.at(-1), "/", `${name}: the history entry`);
    assert.equal(signInNote(), clean ? null : "incomplete", `${name}: the line about an incomplete address`);
    assert.equal(await act(), C, `${name}: a token the board doesn't take leaves the good one`);
    for (const r of requests.slice(from)) {
      assert.ok([C, D].includes(r.token), `${name}: the damaged text is no token`);
      assert.doesNotMatch(`${r.url} ${r.body}`, /token=|d4d4/i, `${name}: ${r.url}`);
    }
  }
});

test("a damaged address whose token the board accepts is used; a wrong or cut one gives no access", async () => {
  for (const [name, form, clean] of DAMAGED) {
    stored.set("braid-token", C);
    accepted = D;
    visit(form(D));
    assert.equal(await act(), clean ? D : C, name);
    // With nothing stored yet, a cut or damaged token is refused.
    stored.clear();
    accepted = C;
    visit(form(D));
    await assert.rejects(postAction("refresh"), name);
  }
  stored.set("braid-token", C);
  visit("#/0190");
  assert.equal(signInNote(), null, "the line goes with the next address");
});

test("the incomplete-address line is rendered with fixed words and no part of the address", () => {
  stored.set("braid-token", C);
  accepted = C;
  visit(`#/token=${D.slice(0, 20)}`);
  assert.match(line(), /role="note".*The sign-in address was incomplete; <code>braid board --url<\/code> prints a fresh one\./);
  assert.doesNotMatch(line(), /d4d4|token/i);
  visit("#/0190");
  assert.equal(line(), "");
  assert.match(readFileSync(new URL("../web/src/App.tsx", import.meta.url), "utf8"), /<SignInLine note=\{signInNote\} \/>/, "the page renders it");
});

test("ordinary addresses still open what they name, and stay", () => {
  const item = { ...BOARD, id: "0190/K" };
  for (const [hash, route] of [
    ["#0190", { ...BOARD, id: "0190" }],
    ["#0190/K", item],
    ["#/0190/K", item],
    ["#/0190/K?tab=report", { ...item, tab: "report" }],
    ["#/p/braid/0190/K", { ...item, project: "braid" }],
    ["#/programme/braid/autonomous-dev-machine", { ...BOARD, programme: "braid/autonomous-dev-machine" }],
    ["#/inbox", { ...BOARD, inbox: true }],
    ["#/metrics?programme=all&days=30&baseline=token", BOARD],
    ["#/metrics?tab=trace&thread=thread:delegated-task:command%3Amcp%3Abbf53a69-4ebd-453b-966a-3109b31c620b%3Adelegate-task%3A41f05b85-1d48-4862-ad5e-2437f908db32&day=2026-12-23", { ...BOARD, tab: "trace" }],
    [`#/p/${"a-very-long-project-name-".repeat(5)}/0190/K`, { ...item, project: "a-very-long-project-name-".repeat(5) }],
    [`#/programme/${"deadbeef".repeat(5)}/${"a-very-long-programme-slug-".repeat(5)}`, { ...BOARD, programme: `${"deadbeef".repeat(5)}/${"a-very-long-programme-slug-".repeat(5)}` }],
    ["#/", BOARD],
  ] as const) {
    assert.deepEqual(parseHash(hash), route, hash);
    assert.equal(visit(hash), hash, hash);
  }
});

/** Lets the page's pending promises run. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test("an action waits 5 s for a check, then goes with the old token; a check that never answers is given up and told", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    stored.set("braid-token", C);
    accepted = C;
    checks = "never";
    visit(`#token=${D}`);
    let sentWith: string | undefined;
    void act().then((token) => (sentWith = token));
    await settle();
    assert.equal(sentWith, undefined, "it waits for the check");
    mock.timers.tick(5000);
    await settle();
    assert.equal(sentWith, C);
    assert.equal(signInNote(), null, "the check goes on");
    mock.timers.tick(25_000);
    await settle();
    assert.equal(signInNote(), "unchecked");
    assert.match(line(), /couldn&#x27;t be checked; open it again\./);
    assert.doesNotMatch(line(), /d4d4/);
  } finally {
    checks = "at once";
    mock.timers.reset();
  }
});

test("a new token answered after more than 5 s is still taken", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    stored.set("braid-token", C);
    accepted = D;
    checks = "held";
    visit(`#token=${D}`);
    await settle();
    mock.timers.tick(20_000);
    held.shift()?.();
    await settle();
    assert.equal(await act(), D);
    assert.equal(signInNote(), null);
  } finally {
    checks = "at once";
    mock.timers.reset();
  }
});

test("a board that can't be reached is told; one that refuses the token is not", async () => {
  stored.set("braid-token", C);
  accepted = C;
  session = "unreachable";
  visit(`#token=${D}`);
  await settle();
  assert.equal(signInNote(), "unchecked");
  session = "answers";
  visit(`#token=${D}`);
  await settle();
  assert.equal(signInNote(), null);
});

test("two links opened in a row are checked in order, and the later one wins", async () => {
  stored.set("braid-token", C);
  accepted = A;
  checks = "held";
  visit(`#token=${A}`);
  visit(`#token=${B}`);
  let sentWith: string | undefined;
  void act().then((token) => (sentWith = token));
  await settle();
  assert.equal(held.length, 1, "the second check waits for the first");
  held.shift()?.();
  await settle();
  assert.equal(sentWith, undefined, "the action waits for both");
  accepted = B;
  held.shift()?.();
  await settle();
  assert.equal(sentWith, B);
  checks = "at once";
});

test("no damage around a token leaves a part of it in the address, the item id or a request", async () => {
  const token = "0123456789abcdef".repeat(3);
  const parts = new RegExp(Array.from({ length: token.length - 7 }, (_, i) => token.slice(i, i + 8)).join("|"), "i");
  stored.set("braid-token", C);
  accepted = C;
  for (const x of ["%", "%2", "%25", "%3", ".", "/", " ", "z"]) {
    for (const damaged of [`${x}${token}`, `${token}${x}`, `${x}${token}${x}`]) {
      for (const start of ["#", "#token=", "#/0190?", "#/0190?token="]) {
        const hash = `${start}${damaged}`;
        assert.doesNotMatch(parseHash(hash).id ?? "", parts, `${hash}: the item id`);
        const from = requests.length;
        assert.doesNotMatch(visit(hash), parts, `${hash}: the address`);
        assert.doesNotMatch(entries.at(-1) ?? "", parts, `${hash}: the history entry`);
        await act();
        for (const r of requests.slice(from)) {
          assert.doesNotMatch(`${r.url} ${r.body}`, parts, `${hash}: ${r.url}`);
        }
      }
    }
  }
});

test("the longest real form of every id and name a route carries stays", () => {
  const launch = `mcp:launch:${"9f3a42b6a0dead8b".repeat(4)}`;
  const uuid = "bbf53a69-4ebd-453b-966a-3109b31c620b";
  const slug = "a-very-long-programme-slug-".repeat(5);
  const project = "Long.project_name-".repeat(4).slice(0, 64);
  const threads = [
    launch,
    `claude:${uuid}`,
    `codex:${uuid}`,
    `mcp:${uuid}`,
    "title:0190/K The board's sign-in token never stays in the address or on the page worker",
    `thread:delegated-task:command%3Amcp%3A${uuid}%3Adelegate-task%3A${uuid}`,
    `thread:delegated-task:command%3A${encodeURIComponent(launch)}%3Adelegate-task%3A${uuid}`,
  ];
  const hashes = [
    ...threads.map((thread) => metricsHash(slug, 30, { tab: "trace", compare: true, provider: "Claude_Everix", group: "0190", thread, day: "2026-12-23", baseline: "before-the-usage-pacing-change-2026-12-01-to-2026-12-15" })),
    `#/metrics?thread=${launch}`,
    programmeHash(`${project}/${slug}`),
    hashFor("0190/K", "report", project),
  ];
  for (const hash of hashes) {
    assert.equal(tokenOfHash(hash), null, hash);
    assert.equal(visit(hash), hash, hash);
  }
  // Only a whole launch id: a token or a longer run in that place is still cleaned.
  for (const hash of [`#/metrics?thread=mcp%3Alaunch%3A${D}`, `#/metrics?thread=mcp:launch:${D}${D}`]) {
    assert.notEqual(tokenOfHash(hash), null, hash);
  }
});

test("a first link with no answer is told, also when the second one is refused", async () => {
  stored.set("braid-token", C);
  accepted = C;
  checks = "held";
  unanswered = 1;
  visit(`#token=${A}`);
  visit(`#token=${B}`);
  await settle();
  held.shift()?.();
  await settle();
  held.shift()?.();
  await settle();
  checks = "at once";
  assert.equal(signInNote(), "unchecked");
});

test("a page whose listener has no session check shows no line", async () => {
  stored.set("braid-token", C);
  session = "absent";
  visit(`#token=${D}`);
  await settle();
  assert.equal(signInNote(), null);
  session = "answers";
});
