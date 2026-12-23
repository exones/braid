import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

// The page's session token (web/src/api.ts, 0190/C) with browser stand-ins: what an address opened in the board's own tab does.
const stored = new Map<string, string>();
const listeners: (() => void)[] = [];
const sent: string[] = [];
const location = { hash: "#token=aaaa", pathname: "/", search: "" };
let session: "answers" | "unreachable" = "answers";
/** The running board's token. */
let accepted = "aaaa";
const reply = (status: number) => ({ status, ok: status < 300, headers: new Headers({ "content-type": "application/json" }), json: async () => ({}), text: async () => "{}" });

Object.assign(globalThis, {
  location,
  history: { replaceState: () => void (location.hash = "") },
  sessionStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
  addEventListener: (type: string, listener: () => void) => void (type === "hashchange" && listeners.push(listener)),
  fetch: async (url: string, init: { headers: Record<string, string> }) => {
    const token = init.headers["x-braid-token"] ?? "";
    if (url === "/api/session") {
      if (session === "unreachable") {
        throw new TypeError("fetch failed");
      }
      return reply(token === accepted ? 204 : 403);
    }
    sent.push(token);
    return reply(200);
  },
});

// A computed specifier keeps the page's module, which needs the browser's types, out of the Node typecheck.
const { postAction } = (await import(new URL("../web/src/api.ts", import.meta.url).href)) as { postAction(name: string): Promise<unknown> };

/** Opens `#token=<token>` in the tab; returns the address left and the token the next action sends. */
async function open(token: string): Promise<[string, string | undefined]> {
  location.hash = `#token=${token}`;
  listeners.forEach((l) => l());
  const address = location.hash;
  await postAction("refresh");
  return [address, sent.at(-1)];
}

test("the page keeps the opened URL's token, replaces it only with one the board accepts, and cleans the address", async () => {
  assert.equal(location.hash, "", "the first load takes the token off the address");
  await postAction("refresh");
  assert.equal(sent.at(-1), "aaaa");
  assert.deepEqual(await open("bbbb"), ["", "aaaa"], "an earlier run's token leaves the working one");
  session = "unreachable";
  accepted = "cccc";
  assert.deepEqual(await open("cccc"), ["", "aaaa"], "no check, no change");
  session = "answers";
  assert.deepEqual(await open("cccc"), ["", "cccc"]);
});
