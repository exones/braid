// The options whose value a command records as a thread (0152/B: in a module of its own, so the CLI can tell without
// loading the T3 sign-in and its client that no command argument names a thread).

/** The options of each command whose value is recorded as a thread; each one given is checked. */
export const THREAD_FLAGS: Readonly<Record<string, readonly string[]>> = {
  ask: ["--thread"],
  handover: ["--thread"],
  answer: ["--thread"],
  review: ["--thread"],
  pause: ["--thread"],
  start: ["--thread"],
  long: ["--thread"],
  launch: ["--child", "--thread"],
  log: ["--thread"],
  handoff: ["--thread"],
  wait: ["--thread"],
  queue: ["--thread"],
  hold: ["--thread"],
  accept: ["--thread"],
  backlog: ["--thread"],
  drop: ["--thread"],
  programme: ["--thread"],
  title: ["--thread"],
  worklist: ["--thread"],
};

/** Whether the command's arguments name one of its thread options (`--thread x` or `--thread=x`); if not there is nothing to check. */
export function namesThread(command: string, args: readonly string[]): boolean {
  const flags = Object.hasOwn(THREAD_FLAGS, command) ? (THREAD_FLAGS[command] ?? []) : [];
  return args.some((a) => flags.some((f) => a === f || a.startsWith(`${f}=`)));
}
