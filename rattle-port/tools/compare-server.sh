#!/bin/bash
# compare-server.sh PROGRAM: asks the port's server and the original's app the same questions about the same data, with
# all units of the last scrape, and reports every difference in results/compare-server.txt, and those in the pages' heads in
# results/compare-heads.txt. It needs the original's
# packages, which compare.sh's step installs.
set -uo pipefail
source "$(dirname "$0")/env.sh"
root=$(cd "$PORT/.." && pwd)
export UNITS=$root/backend/src/docs/sample-data/processed_units.json
export PORT_AT=http://127.0.0.1:18081 COMPARE_OUT=$WORK/results/compare-server.txt CLOCK_AHEAD=$WORK/clock-ahead STUBS=$WORK/stubs
rm -rf "$COMPARE_OUT" "$CLOCK_AHEAD" "$STUBS"; mkdir -p "$STUBS"
env -C "$root" PORT=18081 DEVELOPMENT=true PRODUCTION_MACHINE=false "$1" > "$WORK/server-real.log" 2>&1 &
trap 'kill %1' EXIT
for ((i = 0; i < 300; i++)); do curl -s -o /dev/null $PORT_AT/ && break; sleep 0.1; done
cat "$WORK/server-real.log"
cp "$PORT/compare/server.api.test.ts" "$root/backend/src/domains/compare.api.test.ts"
(cd "$root/backend" && npx vitest run --project integration --dangerouslyIgnoreUnhandledErrors src/domains/compare.api.test.ts) > "$WORK/compare-server.log" 2>&1 && passed=1 || passed=0
[ ! -e "$COMPARE_OUT" ] || cat "$COMPARE_OUT" # also if it stopped halfway
[ $passed = 1 ] || { tail -60 "$WORK/compare-server.log"; exit 1; }
tail -1 "$COMPARE_OUT" | grep -q '^0 kinds' && same=1 || same=0
# The heads of the pages, of what the port holds by now.
cp "$PORT/compare/heads.mts" "$root/frontend/heads.mts"
heads=$WORK/results/compare-heads.txt; rm -f "$heads"
(cd "$root/frontend" && ../backend/node_modules/.bin/tsx --tsconfig tsconfig.json heads.mts "$heads") > "$WORK/compare-heads.log" 2>&1 && alike=1 || alike=0
[ ! -e "$heads" ] || cat "$heads"
[ $alike = 1 ] || { tail -40 "$WORK/compare-heads.log"; exit 1; }
[ $same = 1 ]
