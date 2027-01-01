// A braid command run outside the project (from a scratch folder, say) finds no repository, and answered with Git's own error or "no braid
// 0018". Its message then says where to run it instead.
import { existsSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { braidHome } from "../notify/config.js";
import { findRoot } from "../braids/store.js";
import { worktreesDir } from "../braids/worktrees.js";

const LOST = /not a git repository|^no (?:braid|strand|programme) /i;

/** The braid's folder when `cwd` is in its scratch folder, `<home>/scratch/<project>/<number>[-<letter>][-review]`; else null. */
function folderOf(cwd: string, home: string, env: NodeJS.ProcessEnv): string | null {
  const [project, name] = relative(join(home, "scratch"), cwd).split(/[\\/]/);
  if (project === undefined || name === undefined || !/^\d{4}(?:-|$)/.test(name) || name.endsWith("-review")) {
    return null;
  }
  const folder = join(worktreesDir(env), project, name);
  return existsSync(folder) ? folder : null;
}

/** The message of a failed command, or where to run it when it failed because `cwd` is in no project. */
export function whereToRun(cwd: string, message: string, home: string = braidHome(), env: NodeJS.ProcessEnv = process.env): string {
  const root = findRoot(cwd);
  if (!LOST.test(message) || existsSync(join(root, ".git")) || existsSync(join(root, "braids"))) {
    return message;
  }
  const folder = folderOf(cwd, home, env);
  return `this folder (${basename(cwd)}) is in no project; run it in the braid's folder${folder === null ? "" : `: cd "${folder}"`}; nothing changed`;
}
