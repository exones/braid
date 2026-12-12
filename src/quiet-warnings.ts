// Imported first by the CLI: Node prints "ExperimentalWarning: SQLite is an experimental feature" when `node:sqlite` loads, which the trace
// modules do at startup. That one warning is dropped; every other warning still prints.
const emit = process.emitWarning.bind(process) as (warning: string | Error, ...rest: unknown[]) => void;

process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
  const text = typeof warning === "string" ? warning : warning.message;
  if (/SQLite is an experimental feature/i.test(text)) {
    return;
  }
  emit(warning, ...rest);
}) as typeof process.emitWarning;
