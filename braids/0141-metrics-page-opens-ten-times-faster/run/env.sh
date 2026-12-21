# Source with: TH=<temp home dir>; . env.sh   (isolated environment of every measured process)
W=$(cygpath -w "$TH"); export HOME=$W USERPROFILE=$W APPDATA=$W/AppData/Roaming LOCALAPPDATA=$W/AppData/Local CLAUDE_CONFIG_DIR=$W/.claude CODEX_HOME=$W/.codex T3CODE_HOME=$W/.t3 BRAID_T3_DB=$W/.t3/userdata/statev2.sqlite BRAID_WORKTREES_DIR=$W/worktrees
