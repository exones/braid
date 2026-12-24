// The switch that keeps a scratch setup (a scratch home, a test board, a live check) away from this computer's T3 (0190/H):
// `BRAID_T3`, read from the environment. Unset or empty: nothing changes. `off`: no secret store, no MCP call, no `t3` process.
// `own:<name>`: the sign-in is this setup's own entry in the OS secret store, never braid's, and no `t3` process starts either (the
// command line would reach the real T3). Any other value reads as `off`, so a typing mistake never reaches the real one. The variable
// names an entry; it never holds a token, and its value is never printed when braid doesn't understand it. Docs: development.md.

/** The entry of a normal braid. */
export const SERVICE = "braid";

export type T3Switch =
  | { readonly mode: "real" }
  | { readonly mode: "own"; readonly service: string }
  | { readonly mode: "off"; readonly why: string };

const OWN = /^own:([A-Za-z0-9-]{1,40})$/;

export function t3Switch(env: NodeJS.ProcessEnv = process.env): T3Switch {
  const value = env["BRAID_T3"];
  if (value === undefined || value === "") {
    return { mode: "real" };
  }
  if (value === "off") {
    return { mode: "off", why: "T3 is off here (BRAID_T3=off)" };
  }
  const name = OWN.exec(value)?.[1];
  return name === undefined
    ? { mode: "off", why: "T3 is off here: BRAID_T3 must be off or own:<name> (letters, digits and dashes, at most 40)" }
    : { mode: "own", service: `${SERVICE}-scratch-${name.toLowerCase()}` };
}

/** Why this process may not start `t3` or open the T3 app; null when it may. */
export function t3CommandOff(env: NodeJS.ProcessEnv = process.env): string | null {
  const s = t3Switch(env);
  return s.mode === "real" ? null : s.mode === "off" ? s.why : "the t3 command line is off here (BRAID_T3 names an entry of its own)";
}

/** The switch in one line, for `braid t3 status` and the board's start; null when it isn't set. */
export function switchLine(env: NodeJS.ProcessEnv = process.env): string | null {
  const s = t3Switch(env);
  return s.mode === "real" ? null : s.mode === "off" ? s.why : `This setup has its own T3 sign-in (BRAID_T3, secret store entry ${s.service}); the t3 command line is off here`;
}

/** The code of the error a `t3` call ends with when the switch keeps it from starting. */
export const T3_OFF_CODE = "BRAID_T3_OFF";
