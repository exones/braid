import assert from "node:assert/strict";
import { test } from "node:test";
import { assertClean, scrub } from "../lib/scrub.mjs";

// every value below is made up
const PLANTED = [
  "sk-ant-api03-FAKEFAKEFAKEFAKEFAKE0123",
  "ghp_FAKEFAKEFAKEFAKEFAKEFAKE0123456789ab",
  "AKIAFAKEFAKEFAKE0123",
  "AIzaFAKEFAKEFAKEFAKEFAKEFAKEFAKE012345",
  "eyJhbGciOiJGQUtFIn0.eyJzdWIiOiJmYWtlIn0.ZmFrZXNpZ25hdHVyZQ",
  "Zm9vYmFyRkFLRXRva2VuMDEyMzQ1Njc4OWFiY2RlZg",
  "hunter2-fake-pass",
  "fake.person@example.test",
  "C:\\Users\\fakeuser\\code\\proj\\file.ts",
  "/home/fakeuser/work/notes.md",
  "my-box.tail1234.ts.net",
  "100.101.102.103",
  "topic-FAKE-9f8e7d",
  "FAKEKEYBODYLINE",
  "fakeuser",
  "s3cr3tvalue",
];
const text = `
Authorization: Bearer ${PLANTED[4]}
anthropic key ${PLANTED[0]} and github ${PLANTED[1]} and aws ${PLANTED[2]} and google ${PLANTED[3]}
opaque token ${PLANTED[5]}
https://user:${PLANTED[6]}@git.example.test/repo.git
password=${PLANTED[15]}
mail ${PLANTED[7]} wrote from ${PLANTED[8]} and ${PLANTED[9]} on ${PLANTED[10]} at ${PLANTED[11]}
push to https://ntfy.sh/${PLANTED[12]}
-----BEGIN PRIVATE KEY-----
${PLANTED[13]}
-----END PRIVATE KEY-----
user fakeuser said hi
`;

test("a scrubbed text holds none of the planted fake secrets", () => {
  const { text: out, redactions } = scrub(text, { names: ["fakeuser"] });
  assertClean(out, PLANTED);
  assert.ok(Object.keys(redactions).length >= 8);
});

test("the check fails when a planted token survives (an identity scrubber)", () => {
  assert.throws(() => assertClean(text, PLANTED), /planted secret/);
  const weak = text.replace("ghp_", "ghp_"); // unchanged: still holds the token
  assert.throws(() => assertClean(weak, [PLANTED[1]]));
});

test("ordinary text, commit ids after a sha word and short ids stay", () => {
  const ok = "PR #584 at 44942704b79329fc8568b9e6c9d2bbd2b5f1a4cd, merge a30fb42e, braid 0166/E, see docs/board.md and q-4rxg: the board answers in 1.2 s.";
  const { text: out } = scrub(ok, { names: [] });
  assert.equal(out, ok);
});
