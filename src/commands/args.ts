// The option parser the commands share, in a module that loads next to nothing: a command that only parses its arguments
// must not load the brief writer behind `braid edit` (0152/B). `edit.ts` re-exports it.
import { parseArgs, type ParseArgsConfig } from "node:util";
import { UsageError } from "./usage-error.js";

export type Options = NonNullable<ParseArgsConfig["options"]>;

export interface Parsed {
  readonly positionals: string[];
  readonly values: Record<string, string | boolean | (string | boolean)[] | undefined>;
}

export function parse(command: string, args: readonly string[], options: Options): Parsed {
  try {
    const { positionals, values } = parseArgs({ args: [...args], options, allowPositionals: true, strict: true });
    return { positionals, values };
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
    throw new UsageError(`${command}: ${message}`);
  }
}

export function str(values: Parsed["values"], key: string): string | undefined {
  const value = values[key];
  return typeof value === "string" ? value : undefined;
}
