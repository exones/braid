# Setup problems

Read this when the project isn't ready for braid: the `braid` tool, the `braids/` folder or `BRAID.md` is missing. In the first two cases, stop and tell the user what to run.

- `braid --version` fails: the user installs it with the braid skills ([install the skills and the CLI](https://github.com/exones/braid/blob/main/docs/getting-started.md)).
- The project has `backlog/` and no `braids/`: the user runs `braid import-backlog --dry-run`, then the same without `--dry-run`, and commits.
- `BRAID.md` has no `ci:` → `braids-only:` (a plan, a PR that changes only `braids/`, may still run the project's whole CI): look at the project's CI. If its full suite runs on such PRs, planning waits for it every time, so point the user to [the recipe](https://github.com/exones/braid/blob/main/docs/ci-plan-only.md). Then record the outcome in `BRAID.md` as `braids-only:` under `ci:` (the workflow file that holds the plan-only path, or `none` if the user chose not to have one); the section form is in [the template](../assets/braid-md.md).
- `BRAID.md` is missing: offer [the template](../assets/braid-md.md). It is committed before workers launch, with `braids/**/temp/` in `.gitignore`.
