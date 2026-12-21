import "./git-pin.ts";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Sets a test repo's identity and `origin` by appending to its `.git/config`, which is what
 * `git config user.name …`, `git config user.email …` and `git remote add origin …` would write, without
 * starting a git process for each. `dir` is a repo made by `git init` or `git clone` (a clone already has `origin`).
 */
export function configureRepo(dir: string, opts: { user?: [name: string, email: string]; origin?: string }): void {
  let text = "";
  if (opts.user) {
    text += `[user]\n\tname = ${opts.user[0]}\n\temail = ${opts.user[1]}\n`;
  }
  if (opts.origin) {
    text += `[remote "origin"]\n\turl = ${opts.origin.replaceAll("\\", "\\\\")}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`;
  }
  appendFileSync(join(dir, ".git", "config"), text);
}

/** Points a copied repo's `origin` at `url`, as `git remote set-url origin <url>` would. */
export function retargetOrigin(dir: string, url: string): void {
  const file = join(dir, ".git", "config");
  const text = readFileSync(file, "utf8");
  const next = text.replace(/(\[remote "origin"\][^[]*?\n\turl = )[^\n]*/, (_m, pre: string) => pre + url.replaceAll("\\", "\\\\"));
  if (next === text) {
    throw new Error(`no origin url in ${file}`);
  }
  writeFileSync(file, next);
}
