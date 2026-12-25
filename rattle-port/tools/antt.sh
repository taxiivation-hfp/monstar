#!/bin/bash
# antt.sh: clones Rattle at the commit in rattle.lock, and builds AnTT from it.
set -euo pipefail
source "$(dirname "$0")/env.sh"
commit=$(cat "$PORT/tools/rattle.lock")
if [ "$(git -C "$RATTLE" rev-parse HEAD 2> /dev/null)" != "$commit" ]; then
  git init -q "$RATTLE"
  # Git checks what it fetches against the commit's hash.
  git -C "$RATTLE" fetch -q --depth 1 https://github.com/anthropics/rattle "$commit"
  git -C "$RATTLE" checkout -q FETCH_HEAD
fi
[ "${1:-}" = --source-only ] || [ -x "$ANTT" ] ||
  env -C "$RATTLE/antt" cargo build --release --locked -p antt --config 'profile.release.lto=false' --config 'profile.release.codegen-units=16'
