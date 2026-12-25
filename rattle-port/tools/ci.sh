#!/bin/bash
# ci.sh laws|syntax: what the workflow's two AnTT jobs run.
set -uo pipefail
cd "$(dirname "$0")/.."
source tools/env.sh
case $1 in
  laws) tools/check-specs.sh $(ls -d crates/*/specs | cut -d/ -f2) ;;
  syntax)
    # The check has to tell a file of Rattle's own from a broken copy of it.
    good=$RATTLE/rattle/tests/programs/cat/src/main.rt bad=$WORK/broken.rt
    sed 's/^fn main(/fn main((/' "$good" > "$bad"
    ! cmp -s "$good" "$bad" || { echo "the broken copy isn't broken"; exit 1; }
    time python3 tools/check-syntax.py "$good" || { echo "a good file failed"; exit 1; }
    ! python3 tools/check-syntax.py "$bad" || { echo "a broken file passed"; exit 1; }
    ls crates/*/src/*.rt | xargs -P 3 -n 1 python3 tools/check-syntax.py | tee "$WORK/results/syntax.txt"
    ;;
esac
