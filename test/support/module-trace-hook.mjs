// A module-load hook for test/startup-modules.test.ts: appends the path under dist/ of every module the CLI loads to the file in MODULE_TRACE_OUT.
import { appendFileSync } from "node:fs";

export async function load(url, context, next) {
  const at = url.indexOf("/dist/");
  if (at >= 0 && process.env.MODULE_TRACE_OUT) {
    appendFileSync(process.env.MODULE_TRACE_OUT, `${url.slice(at + 6)}\n`);
  }
  return next(url, context);
}
