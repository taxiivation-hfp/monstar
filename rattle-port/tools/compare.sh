#!/bin/bash
# compare.sh [SEED]: runs the original's functions and the port's on the same made-up inputs, and reports every
# difference in results/compare.txt. It installs the original's packages from their lock files, so run it in a checkout
# that you can throw away. It needs Node, Go, and the crate `compare` built by check-code.sh.
set -euo pipefail
source "$(dirname "$0")/env.sh"
root=$(cd "$PORT/.." && pwd)
work=$WORK/compare
mkdir -p "$work"
trap 'rm -f "$work"/*.jsonl' EXIT # large, and the same seed gives them again
export COMPARE_CASES=$work/cases.jsonl
node "$PORT/compare/cases.mjs" "$COMPARE_CASES" "${1:-1}" | tee "$WORK/results/compare.txt"

"$RATTLE/rattle/bazel-bin/crates/compare/compare" < "$COMPARE_CASES" > "$work/port.jsonl"

cp "$PORT/compare/backend.service.test.ts" "$root/backend/src/compare.service.test.ts"
rm -f "$work/backend.jsonl"
(cd "$root/backend" && COMPARE_OUT=$work/backend.jsonl npx vitest run --project services src/compare.service.test.ts) > "$work/backend.log" 2>&1 ||
  { tail -50 "$work/backend.log"; exit 1; }

cp "$PORT/compare/frontend.mts" "$root/frontend/compare.mts"
(cd "$root/frontend" && ../backend/node_modules/.bin/tsx --tsconfig tsconfig.json compare.mts "$COMPARE_CASES" "$work/frontend.jsonl")

for package in process format; do
  to=$root/backend/scrapers/unit/$package
  { sed "s/^package PACKAGE/package $package/" "$PORT/compare/scraper_test.go"; cat "$PORT/compare/$package.go.txt"; } > "$to/compare_test.go"
  (cd "$to" && COMPARE_OUT=$work/$package.jsonl go test -count=1 -run '^TestCompare$' .)
done

cd "$work"
node "$PORT/compare/differ.mjs" cases.jsonl port.jsonl backend.jsonl frontend.jsonl process.jsonl format.jsonl | tee -a "$WORK/results/compare.txt"
