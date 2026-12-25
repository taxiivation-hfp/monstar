#!/bin/bash
# check-code.sh code|proofs CRATE...: has Rattle's compiler, at $RATTLE/rattle/build/rattle, check crates of the port.
#
#   code     type checks and compiles them, and the library, without proofs
#   proofs   proves their contracts, and the logic's and the library's
#
# The crates are copied into Rattle's own Bazel module, whose lock file then holds every download.
set -uo pipefail
source "$(dirname "$0")/env.sh"
mode=$1; shift
rm -rf "$RATTLE/rattle/crates"
cp -r "$PORT/crates" "$RATTLE/rattle/crates"
cd "$RATTLE/rattle"

export USE_BAZEL_VERSION=$(cat .bazelversion)
export BAZELISK_VERIFY_SHA256=7f775b54bbec487efaf0f49ccda1d2ed02cd34f582edfdd6aeeec76e39ef585c
flags=(--disk_cache="${BAZEL_CACHE:-$WORK/bazel}" --color=no --curses=no --show_progress_rate_limit=60 --verbose_failures=false)
[ "$mode" = proofs ] || flags+=(--output_groups=code)

status=0
for crate; do
  start=$SECONDS
  if timeout "${CRATE_LIMIT:-90m}" bazelisk build "${flags[@]}" "//crates/$crate" > "$WORK/$crate.log" 2>&1; then
    verdict=passed
  else
    verdict=failed status=1
  fi
  echo "::group::$crate"; tail -c 60000 "$WORK/$crate.log"; echo "::endgroup::"
  echo "$verdict $mode $crate $((SECONDS - start)) s" | tee -a "$WORK/results/$mode.txt"
done
exit $status
