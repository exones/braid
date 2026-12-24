// The stand-in for a signed-in T3 of 0097/E's load run, the same for both sides. No real T3, sign-in or token.
// `node standin.mjs seed <work folder>`: once, after data.mjs. In the saved data, names the record branch `braid-records` (as a
//   project of today has it) and makes the asking threads of the open requests known to the `t3` stub, so their wake is sent.
// `node standin.mjs <data folder> <port> <log.jsonl>`: T3's MCP endpoint on 127.0.0.1 over the same made-up threads the `t3` stub
//   answers from (`stub/<project>/t3/`), with a fixed delay per tool. One log row per tool call.
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

// A send and a read take T3's own work as 0097/S set it for "other t3" (0.5 s), the same as the stub's command line. The list is 1 s:
// measured about 1 s over MCP (background.md), against the stub's 2 s for the command line; no answer waits for a list.
const MS = { t3_thread_send: 500, t3_thread_read: 500, t3_project_list: 500, t3_pending_request: 500, t3_thread_list: 1000 };
const read = (file) => JSON.parse(readFileSync(file, "utf8"));

function seed(work) {
  const git = (cwd, ...args) => {
    const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, windowsHide: true });
    if (r.status !== 0) {
      throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
    }
    return r.stdout.trim();
  };
  const saved = join(work, "saved");
  for (const { name } of read(join(saved, "map.json"))) {
    const copy = join(saved, "code", name);
    for (const [repo, refs] of [[join(saved, "origins", `${name}.git`), ["refs/heads/"]], [copy, ["refs/heads/", "refs/remotes/origin/"]]]) {
      for (const prefix of refs) {
        git(repo, "update-ref", `${prefix}braid-records`, git(repo, "rev-parse", `${prefix}braid-requests`));
        git(repo, "update-ref", "-d", `${prefix}braid-requests`);
      }
    }
    const t3 = join(saved, "stub", name, "t3");
    const listed = read(join(t3, "list.json"));
    mkdirSync(join(t3, "show"), { recursive: true });
    let added = 0;
    for (const path of git(copy, "ls-tree", "--name-only", "braid-records", "requests/").split("\n").filter(Boolean)) {
      const request = JSON.parse(git(copy, "show", `braid-records:${path}`));
      if (request.events.some((e) => e.event !== "opened")) {
        continue;
      }
      const thread = { threadId: request.thread, status: "idle", title: `${name} ${request.item} coordinator`, worktreePath: null, branch: null, pendingRequestCount: 0, providerInstanceId: "claude", model: "made-up", relationshipToParent: null, updatedAt: "2026-12-20T10:00:00.000Z" };
      writeFileSync(join(t3, "show", `${request.thread.replaceAll(":", "_")}.json`), JSON.stringify({ thread }));
      listed.push(thread);
      added += 1;
    }
    writeFileSync(join(t3, "list.json"), JSON.stringify(listed));
    console.log(`${name}: ${added} asking threads known`);
  }
}

function serve(data, port, log) {
  const projects = read(join(data, "map.json")).map((m) => ({ id: m.name, title: m.name, workspaceRoot: m.copy }));
  const threads = projects.flatMap(({ id }) => {
    const dir = join(data, "stub", id, "t3", "show");
    return readdirSync(dir).map((f) => ({ ...read(join(dir, f)).thread, projectId: id, settled: read(join(dir, f)).thread.status === "completed", pendingBackgroundTasks: [], blockedOnThreadWait: false }));
  });
  const tools = {
    t3_project_list: () => ({ projects, nextCursor: null }),
    t3_thread_list: (a) => {
      const all = threads
        .filter((t) => a.allProjects === true || t.projectId === a.projectId)
        .filter((t) => a.includeSubagents !== false || t.relationshipToParent !== "subagent")
        .filter((t) => a.statuses === undefined || a.statuses.includes(t.status))
        .filter((t) => a.settled === undefined || t.settled === a.settled);
      const from = a.cursor ?? 0;
      const to = from + (a.limit ?? 50);
      return { threads: all.slice(from, to), nextCursor: to < all.length ? to : null, total: all.length };
    },
    t3_thread_read: (a) => {
      const thread = threads.find((t) => t.threadId === a.threadId);
      return thread === undefined ? undefined : { thread: { ...thread, parentThreadId: null, archived: false }, recentRuns: [], items: [] };
    },
    t3_pending_request: () => ({ requestIds: [] }),
    t3_thread_send: (a) => ({ threadId: a.threadId }),
  };
  createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
    }
    const { id, method, params } = JSON.parse(raw);
    const reply = (message) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, ...message }));
    if (method === "events/poll") {
      return reply({ result: { events: [], cursor: params.cursor ?? "a.0", truncated: false, hasMore: false, nextPollMs: 30_000 } });
    }
    const tool = tools[params.name];
    appendFileSync(log, `${JSON.stringify({ at: new Date().toISOString(), tool: params.name })}\n`);
    await new Promise((done) => setTimeout(done, MS[params.name] ?? 500));
    const value = tool?.(params.arguments ?? {});
    const failed = { code: tool === undefined ? "not_supported" : "thread_not_found", message: "stand-in" };
    return reply({ result: value === undefined ? { isError: true, structuredContent: failed, content: [{ type: "text", text: JSON.stringify(failed) }] } : { isError: false, structuredContent: value, content: [{ type: "text", text: JSON.stringify(value) }] } });
  }).listen(Number(port), "127.0.0.1");
}

const [first, ...rest] = process.argv.slice(2);
if (first === "seed") {
  seed(rest[0]);
} else {
  serve(first, ...rest);
}
