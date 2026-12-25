// 0100/H: `braid skills install` into a home folder whose path has non-ASCII letters, as a user name with an accent makes it.
// Before Node.js 24.15.0 on Windows a recursive cpSync to such a folder copies nothing and says nothing, and before 24.13.1
// rmSync ends the process. The CLI runs as its own process, so such an end fails here.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const skills = readdirSync(new URL("../.agents/skills/", import.meta.url), { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name.startsWith("braid"))
  .map((e) => e.name)
  .sort();
const scratch = mkdtempSync(join(tmpdir(), "braid-non-ascii-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

test("skills install fills and tidies a home folder with non-ASCII letters in its path", () => {
  const home = join(scratch, "é思");
  const targets = [join(home, ".claude", "skills"), join(home, ".braid", "skills")];
  mkdirSync(join(home, ".claude"), { recursive: true });
  const install = (): void => {
    const r = spawnSync(process.execPath, [cli, "skills", "install"], { encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    for (const target of targets) {
      assert.deepEqual(readdirSync(target).sort(), skills, target);
      for (const name of skills) {
        assert.ok(existsSync(join(target, name, "SKILL.md")), join(target, name));
      }
    }
  };
  assert.ok(skills.length > 1);
  install();
  // A stamped skill braid no longer has goes; the second run also replaces every skill and removes the old copy.
  const gone = join(home, ".claude", "skills", "braid-gone");
  mkdirSync(join(gone, "é思"), { recursive: true });
  writeFileSync(join(gone, "é思", "é思.md"), "old\n");
  writeFileSync(join(gone, ".braid-install.json"), "{}\n");
  install();
  rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  assert.equal(existsSync(home), false);
});
