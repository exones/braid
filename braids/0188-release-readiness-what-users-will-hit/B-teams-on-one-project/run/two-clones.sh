#!/usr/bin/env bash
# 0188/B: two people, one repository. A local bare repository is `origin`; two clones, alice and bob, each with
# its own home folders, git identity, BRAID_WORKTREES_DIR and T3CODE_HOME (empty: no T3), run the installed braid CLI.
# No GitHub remote, no board, no T3. Usage: two-clones.sh <scratch folder> <braid cli.js> <node>. The scratch folder is
# created fresh and removed at the end. Each case prints what both sides see.
set -u
S="$1"; CLI="$2"; NODE="$3"
rm -rf "$S"; mkdir -p "$S"
cd "$S" || exit 1

person() { # person <name> <command...>: runs in the clone with that person's isolated environment
  local who="$1"; shift
  ( cd "$S/$who" && env HOME="$S/home-$who" USERPROFILE="$S/home-$who" APPDATA="$S/home-$who/AppData/Roaming" \
      LOCALAPPDATA="$S/home-$who/AppData/Local" XDG_CONFIG_HOME="$S/home-$who/.config" XDG_DATA_HOME="$S/home-$who/.local/share" \
      XDG_STATE_HOME="$S/home-$who/.local/state" XDG_CACHE_HOME="$S/home-$who/.cache" \
      BRAID_WORKTREES_DIR="$S/wt-$who" T3CODE_HOME="$S/t3-$who" T3CODE_THREAD_ID= GH_TOKEN= GITHUB_TOKEN= \
      GIT_CONFIG_GLOBAL="$S/home-$who/.gitconfig" "$@" )
}
braid() { local who="$1"; shift; person "$who" "$NODE" "$CLI" "$@"; }
say() { printf '\n== %s\n' "$*"; }

for who in alice bob seed; do mkdir -p "$S/home-$who/.braid" "$S/t3-$who" "$S/wt-$who"; printf '{"access":"cli","localOnly":true}\n' > "$S/home-$who/.braid/t3.json"; printf '[user]\n\tname = %s\n\temail = %s@example.test\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n' "$who" "$who" > "$S/home-$who/.gitconfig"; done

say "setup: bare origin, a seed repo with BRAID.md and braid 0001, clones alice and bob"
git init -q --bare -b main origin.git
mkdir seed && cd seed && git init -q -b main && cd ..
printf -- '---\nmain: main\n---\n\n# test project\n' > seed/BRAID.md
braid seed new "Seed braid" --no-fetch
person seed git add -A && person seed git commit -q -m "seed" && person seed git remote add origin "$S/origin.git" && person seed git push -q origin main
for who in alice bob; do git clone -q origin.git "$who"; done
braid alice --version

say "case 1: alice and bob each run braid new from the same main, nothing pushed yet"
braid alice new "Login page"
braid bob new "Billing export"

say "case 1b: each commits on a braid branch; alice pushes first, then bob"
person alice git switch -q -c braid/0002-login-page && person alice git add -A && person alice git commit -q -m "docs(braids): plan 0002" && person alice git push -q origin HEAD
person bob git switch -q -c braid/0002-billing-export && person bob git add -A && person bob git commit -q -m "docs(braids): plan 0002" && person bob git push -q origin HEAD
echo "push exit: $?"
git -C origin.git branch --list

say "case 2: carol's turn played by bob: a new braid after alice's branch is on origin (braid new fetches)"
person bob git switch -q main
braid bob new "Audit log"
person bob git status --short
person bob git clean -qfd braids

say "case 3: both add a strand to braid 0001 from the same main"
person alice git switch -q main
braid alice strand new 0001 "Alice strand"
braid bob strand new 0001 "Bob strand"
person alice git clean -qfd braids; person bob git clean -qfd braids

say "case 4: both braid branches merged into one main (as two PRs would land); then braid check and braid list"
person alice git fetch -q origin
person alice git merge -q --no-edit origin/braid/0002-login-page
person alice git merge -q --no-edit origin/braid/0002-billing-export; echo "merge exit: $?"
ls alice/braids
braid alice check; echo "check exit: $?"
braid alice list 2>&1 | head -10
person alice git reset -q --hard origin/main

say "case 5: alice and bob each open a request on 0001 at the same moment (braid-requests)"
braid alice ask 0001 "Alice: which login provider?" --context "Alice's question" --thread alice-thread > "$S/ask-alice.txt" 2>&1 &
braid bob ask 0001 "Bob: which export format?" --context "Bob's question" --thread bob-thread > "$S/ask-bob.txt" 2>&1 &
wait
cat "$S/ask-alice.txt" "$S/ask-bob.txt"
git -C origin.git log --format='%an %s' braid-requests
say "case 5b: what bob's clone lists as open requests (both people's)"
braid bob requests --fresh
say "case 5d: a second pair of simultaneous asks, now that braid-requests exists on origin"
braid alice ask 0001 "Alice: second question" --context "Alice again" --thread alice-thread > "$S/ask-alice2.txt" 2>&1 &
braid bob ask 0001 "Bob: second question" --context "Bob again" --thread bob-thread > "$S/ask-bob2.txt" 2>&1 &
wait
cat "$S/ask-alice2.txt" "$S/ask-bob2.txt"
git -C origin.git log --format='%an %s' braid-requests

say "case 5c: once alice's request reached origin (her next write pushed it), bob lists it and answers it from his clone"
name=$(head -1 "$S/ask-alice.txt" | cut -d' ' -f1)
braid bob requests --fresh
braid bob answer "$name" "Bob decided: GitHub sign-in" --thread bob-thread; echo "answer exit: $?"
braid alice requests "$name" --fresh 2>&1 | head -12
git -C origin.git log -1 --format='%an %s' braid-requests

say "case 6: both capture an idea at the same moment (braid-inbox)"
braid alice note --idea "Alice idea: dark mode" > "$S/note-alice.txt" 2>&1 &
braid bob note --idea "Bob idea: CSV import" > "$S/note-bob.txt" 2>&1 &
wait
cat "$S/note-alice.txt" "$S/note-bob.txt"
braid alice inbox --ideas
say "case 6b: a second pair of simultaneous ideas, now that braid-inbox exists on origin"
braid alice note --idea "Alice idea: themes" > "$S/note-alice2.txt" 2>&1 &
braid bob note --idea "Bob idea: XLSX import" > "$S/note-bob2.txt" 2>&1 &
wait
cat "$S/note-alice2.txt" "$S/note-bob2.txt"
git -C origin.git log --format='%an %s' braid-inbox

say "case 7: bob turns on Hold all; what alice's clone reads"
braid bob pause --all --hold "Bob: team meeting" --by user; echo "hold exit: $?"
braid alice start 0001 --no-worktree; echo "alice start before a fetch, exit: $?"
person alice git fetch -q origin
braid alice list 2>&1 | head -5
braid alice start 0001 --no-worktree; echo "alice start after a fetch, exit: $?"
braid bob resume --all-holds 2>&1 | tail -3

say "case 8: both start a programme with the same slug (pm/release)"
person alice git switch -q -c pm/release origin/main && printf 'alice plan\n' > alice/pm-release.md && person alice git add -A && person alice git commit -q -m "docs(pm): release" && person alice git push -q origin pm/release; echo "alice push exit: $?"
person bob git switch -q -c pm/release origin/main && printf 'bob plan\n' > bob/pm-release.md && person bob git add -A && person bob git commit -q -m "docs(pm): release" && person bob git push -q origin pm/release 2>&1; echo "bob push exit: $?"

say "local state: what each clone keeps in .braid/ (never shared)"
ls -a alice/.braid 2>/dev/null; ls -a bob/.braid 2>/dev/null
say "sizes"; du -sh "$S"
cd / && rm -rf "$S" && echo "scratch folder removed"
