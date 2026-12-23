/** Whether a refused drop can be passed with `--force`: every such refusal of `braid drop` (src/commands/moves.ts) says so in these words. */
export function canForceDrop(refusal: string): boolean {
  return /drop it anyway with --force/.test(refusal);
}
