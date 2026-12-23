# Windows walk 2: the first run in a new repository

Run 2026-12-22, right after [walk 1](walk-windows-install.md), on the same scratch profile and the braid it installed (Node.js 26.13.0, braid 0.2.0 from `origin/main` at `01d6d79`). The repository is a new `git init -b main` folder named `my project` (a space in its path) under the scratch folder `<S>`. `gh` is signed out, there is no T3 on `PATH` and no `~/.t3` in the scratch home. Not run, because they reach state the brief keeps off limits: `braid t3 login` and `braid t3 status` (the OS keyring is per Windows user, not per profile folder, and the login opens T3's page in the real browser), a real `braid board` (it reads the same keyring entry at its start), `braid board service` (Task Scheduler, per user). Outputs are cut; `<S>` is the scratch folder.

```
=== braid --help                       exit=0
braid 0.2.0
Usage: braid <command>
Commands:
  list [--open|--dropped] [--fresh]  List braids and their strands in run order, dropped ones left out; --open: every unfinished braid ...
  ...                                   91 lines, 76 commands and sub-forms, 35 KB of text, many entries one paragraph long

=== gh auth status                     exit=1
You are not logged into any GitHub hosts. To log in, run: gh auth login

=== braid list (no commit yet, no BRAID.md)       exit=0
No braids.
Inbox: 0 leftovers, 0 ideas

=== braid check (no BRAID.md)          exit=0
braids OK: 0 braids, 0 strands

=== braid new 'Hello world'            exit=0
Created 0001 braids/0001-hello-world
Open braids: 0 (braid list --open)

=== braid status 0001 (no remote, gh signed out)  exit=0
not ready: BRAID.md is missing; add BRAID.md with front matter gate, main, ci, models
not ready: GitHub can't be read (gh is not logged in; run gh auth login); install gh, run gh auth login, and make sure this repository is on GitHub; until then PRs and checks are missing and lanes come from stored statuses
0001  Planned  Not started  branch -  PR -  ci -  thread ?  Hello world
note: T3 could not be read (T3 is not running ('t3' is not recognized as an internal or external command,
)); threads show as ?
remote branches: as of this clone's last fetch (it never fetched; braid does not fetch)

=== braid limits (no models in BRAID.md)          exit=1
error: BRAID.md has no models key; limits are read per provider named there

=== braid requests (no remote)         exit=0
warning: can't fetch braid-requests from origin (no remote origin); listing the local copy
no open requests

=== braid launch 0001 (no --role)      exit=1
error: usage: braid launch <id> --role worker|review|research|sprinter [--thread <coordinator thread id>] ...

=== BRAID.md copied from the README's template link (.agents/skills/braid/assets/braid-md.md), unedited
=== braid check                        exit=2
BRAID.md: autonomy must be a preset name like steady; got: <optional: the preset braids run on; careful if absent>
BRAID.md: docs.update must be one of strand, braid, both, on-demand; got: <optional: strand, braid, both or on-demand; braid if absent>
2 errors

=== braid autonomy 0001                exit=1
error: autonomy preset <optional: the preset braids run on; careful if absent>, named by BRAID.md (the project default), does not exist; available here: careful, steady, free

=== commit, then: git remote add origin https://gitlab.com/example/my-project.git
=== braid status 0001                  exit=0
not ready: GitHub can't be read (gh is not logged in; run gh auth login); install gh, run gh auth login, and make sure this repository is on GitHub; ...
(the rest as above)

=== braid ask 0001 'Pick a colour' --option 'A: blue' --option 'B: red'   exit=1
error: braid ask: a request needs context: give --context-file <file>|- (or --context <text>) ...; nothing opened

=== braid board --demo --no-open --port 47913 (8 s, then stopped)
braid board (demo: sample data; nothing is read or written): http://127.0.0.1:47913/#token=<48 hex>
Projects: demo, api, mail, notes
T3 sign-in: signed in at http://127.0.0.1:3773 · Full access · until Thu Jan 21 14:35 (in 30 d) (demo)
api: not ready: braid check reports 1 error (first: braids/0003-openapi-docs/A-spec/brief.md: status must be one of Outline, To Do, In Progress, Done; got: In Review); run braid check and fix them
notes: not ready: it has backlog/ but no braids/; run braid import-backlog
GET http://127.0.0.1:47913/                          200
GET with Host: evil.example:47913                    403
```

Readings:

- `braid check` passes with no `BRAID.md`, while `braid status` calls the folder not ready for the same reason: two answers to "is this set up?".
- The template copied as the README says fails `braid check` on two of its placeholders and passes the others: `gate.worker: <command a worker runs ...>` and `models.*: <provider / model / options>` raise nothing, so a stranger who fills in only what `check` names gets a project whose gate is a placeholder.
- The T3 note says "T3 is not running" when T3 isn't installed, and carries cmd.exe's message with a line break inside the parentheses.
- A GitLab remote gets the same GitHub line as a missing `gh` login; nothing says that braid works only with GitHub.
- The demo's sample error still names the old status words (`Outline, To Do, In Progress, Done`), while `braid --help` and the briefs use `Backlog, Planned, Working, Done, Dropped`.
- The help is the full reference: 91 lines and 35 KB, with no short form for a first look.
