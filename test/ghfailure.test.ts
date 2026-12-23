import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// 0097/M: only a project with no GitHub to ask goes on without an answer; anything GitHub said is a refusal.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { noGithub }: any = await load("../../dist/board/ghfailure.js");
const failed = (stderr: string) => ({ status: 1, stdout: "", stderr });

test("noGithub: an HTTP status is an answer, whatever else gh says", () => {
  assert.equal(noGithub(failed("HTTP 401: Bad credentials (https://api.github.com/graphql)\nTry authenticating with:  gh auth login")), false);
  assert.equal(noGithub(failed("HTTP 502")), false);
  assert.equal(noGithub(failed("error connecting to api.github.com")), false);
  assert.equal(noGithub(failed("GraphQL: API rate limit already exceeded")), false);
  assert.equal(noGithub({ status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync gh ETIMEDOUT"), { code: "ETIMEDOUT" }) }), false);
});

test("noGithub: no gh, no login and no GitHub remote leave nothing to ask", () => {
  assert.equal(noGithub({ status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync gh ENOENT"), { code: "ENOENT" }) }), true);
  assert.equal(noGithub(failed("no git remotes found")), true);
  assert.equal(noGithub(failed("none of the git remotes configured for this repository point to a known GitHub host. To tell gh about a new GitHub host, please use `gh auth login`")), true);
  assert.equal(noGithub(failed("To get started with GitHub CLI, please run:  gh auth login")), true);
});
