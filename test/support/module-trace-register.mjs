// `node --import <this file>` registers the hook that lists the modules a run loads (test/support/module-trace-hook.mjs).
import { register } from "node:module";

register(new URL("./module-trace-hook.mjs", import.meta.url));
