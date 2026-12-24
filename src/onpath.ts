import { accessSync, constants, statSync } from "node:fs";
import { delimiter, join } from "node:path";

/** Whether `command` is a program on PATH. */
export function onPath(command: string, env: NodeJS.ProcessEnv): boolean {
  const names = process.platform === "win32" ? [".exe", ".cmd", ".bat", ".ps1"].map((e) => `${command}${e}`) : [command];
  return (env["PATH"] ?? env["Path"] ?? "").split(delimiter).filter(Boolean).some((dir) =>
    names.some((name) => {
      try {
        const file = join(dir, name);
        accessSync(file, constants.X_OK);
        return statSync(file).isFile();
      } catch {
        return false;
      }
    }),
  );
}
