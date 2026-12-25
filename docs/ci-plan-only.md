# A plan-only path in a project's CI

A braid's plan is only Markdown under `braids/`, yet in a project using braid every planning pull request starts the project's whole CI, often tens of minutes. This page shows how to cut that to seconds with a docs check in its place, without breaking required checks. braid's own CI does this ([D58 and D0112.1](decisions.md)) with a fuller link check in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

## The rule

The required checks still run and report success; only their body is cut short when every changed path is under `braids/`. A check that doesn't run at all isn't "skipped" for branch protection: it stays "Expected" and blocks the merge.

**The trap:** `paths-ignore` or `paths` on a workflow whose checks are required leaves those checks "Expected" forever on a plan-only PR, and the PR can't merge. Never put it on a workflow that holds a required check. With a matrix, every job needs the plan-only step, because each job name is its own required check.

## GitHub Actions

Put this inside the existing required job (keep its name), as its first steps, and add the `if:` to every step after them. Use `fetch-depth: 0` (or fetch the base commit) so the diff works.

```yaml
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Decide plan-only
        id: plan
        shell: bash
        env:
          BASE_SHA: ${{ github.event.pull_request.base.sha }}
        run: |
          # plan-only: a pull request whose changes are all under braids/ (never an empty diff, never a push)
          plan=false
          if [ -n "$BASE_SHA" ]; then
            changed=$(git diff --no-renames --name-only "$BASE_SHA...HEAD")
            if [ -n "$changed" ] && ! printf '%s\n' "$changed" | grep -qv '^braids/'; then plan=true; fi
          fi
          echo "plan-only=$plan" >> "$GITHUB_OUTPUT"

      - name: Docs check (plan-only)
        if: steps.plan.outputs.plan-only == 'true'
        shell: bash
        env:
          BASE_SHA: ${{ github.event.pull_request.base.sha }}
          BRAID_REF: <a commit of the braid repository, pinned>
        run: |
          # The npm package isn't current (docs/npm-distribution.md), so build the CLI from a pinned commit.
          git init -q "$RUNNER_TEMP/braid" && cd "$RUNNER_TEMP/braid"
          git fetch -q --depth 1 https://github.com/exones/braid.git "$BRAID_REF" && git checkout -q FETCH_HEAD
          npm ci && npx tsc -p tsconfig.build.json
          cd "$GITHUB_WORKSPACE"
          node "$RUNNER_TEMP/braid/dist/cli.js" check --changed "$BASE_SHA"

      # every other step of the job, unchanged except for this line:
      - name: Build
        if: steps.plan.outputs.plan-only != 'true'
        run: ...
```

The docs check needs a Node.js that braid runs on (24 or 26) on `PATH`, so a project on another runtime adds an `actions/setup-node` step with `node-version: "26"` and the same `if:` as the docs check. The install is the same one [getting-started](getting-started.md#install-the-skills-and-the-cli) describes for a machine, from a commit instead of a checkout. What it costs in time on a hosted runner is not measured here; it is a `npm ci` and a `tsc` run of one package, and the runner's npm cache (`cache: npm` on setup-node) shortens it.

A push to the default branch isn't a pull request, so `BASE_SHA` is empty and the full CI runs: that is the intent.

## The docs check

`braid check --changed <base>` ([the CLI](cli.md#commands)) runs `braid check` (every brief under `braids/`) and then checks that every relative link in the Markdown under `braids/` that changed since `<base>` names a file or folder that exists. It skips links in code spans and fenced code, URLs, `mailto:` and pure `#anchor` links, and it doesn't check anchors: a link to a heading that was renamed passes. It needs nothing but the `braid` CLI. Errors name the file, line and target, and the exit code is 2.

## Other CI systems

The principle is the same: keep every required check reporting success, and cut only its body short when the diff is all under `braids/`; run `braid check --changed <base>` there instead. Don't remove the job by path filters if its result is required.

## Tell braid

Set `braids-only:` under `ci:` in `BRAID.md` to the workflow file that holds this path, or to `none` when the project chose not to have one (`ci:` then has the section form: `checks: [...]` holds what `ci:` held before, and the old single-line form still works). Without `braids-only`, the braid skill mentions this page once with each plan ([the template's notes](../.agents/skills/braid/assets/braid-md.md)).
