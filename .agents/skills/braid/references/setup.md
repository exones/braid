# Setup problems

Read this when the project isn't ready for braid. For the first three, stop and tell the user what to run.

- `braid --version` fails, or `braid` doesn't know a command a skill names: the user [installs braid](https://github.com/exones/braid/blob/main/docs/getting-started.md), which also updates an old one.
- A braid skill is missing: where another braid skill's `.braid-install.json` has a `ref`, `Install-Skills.ps1` from the user's braid checkout; without one (braid from the package), `braid skills install`. Then a new thread.
- The project has `backlog/` and no `braids/`: `braid import-backlog --dry-run`, then the same without `--dry-run`, and a commit.
- `BRAID.md` or `braids/` is missing: on the user's yes, run `braid init`. Fill in what it lists as open ([the keys](../assets/braid-md.md)) until `braid check` passes, and commit before the first braid starts.
- `BRAID.md` has no `ci:` → `braids-only:`: if the project's full CI runs on a PR that changes only `braids/` (a plan), planning waits for it every time, so point the user to [the recipe](https://github.com/exones/braid/blob/main/docs/ci-plan-only.md). Record the outcome as `braids-only:` under `ci:` (the workflow file that holds the plan-only path, or `none` if the user chose not to have one).
