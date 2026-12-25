#!/bin/bash
# check-code.sh code|dev|proofs|run|program CRATE...: has Rattle's compiler, at $RATTLE/rattle/build/rattle, check crates of the port.
#
#   code     type checks and compiles them, and the library, without proofs
#   dev      tries the proofs of their contracts and tests, in seconds; a pass is no verdict
#   proofs   proves their contracts, and the logic's and the library's
#   program  builds a program that skips its proofs, so it promises nothing
#   run      runs their tests, in a program that gets a verdict of its own. The proofs of a test don't cover its
#            asserts, and only a program's verdict refuses what the library has not proved.
#
# The crates are copied into Rattle's own Bazel module, whose lock file then holds every download.
set -uo pipefail
source "$(dirname "$0")/env.sh"
mode=$1; shift
rm -rf "$RATTLE/rattle/crates"
cp -r "$PORT/crates" "$RATTLE/rattle/crates"
cd "$RATTLE/rattle"
[ "$mode" != program ] || for crate; do grep -q "proved = False" crates/$crate/BUILD.bazel || sed -i "s/^    name = .*/&\n    proved = False,/" crates/$crate/BUILD.bazel; done

export USE_BAZEL_VERSION=$(cat .bazelversion)
export BAZELISK_VERIFY_SHA256=7f775b54bbec487efaf0f49ccda1d2ed02cd34f582edfdd6aeeec76e39ef585c
flags=(--disk_cache="${BAZEL_CACHE:-$WORK/bazel}" --color=no --curses=no --show_progress_rate_limit=60 --verbose_failures=false)
[ "$mode" != code ] || flags+=(--output_groups=code)

status=0
for crate; do
  start=$SECONDS
  what=(build "${flags[@]}" "//crates/$crate")
  [ "$mode" != dev ] || what=(run "${flags[@]}" "//crates/$crate:$crate.tests.dev")
  [ "$mode" != run ] || what=(test "${flags[@]}" --test_output=all "//crates/$crate:${crate}_test")
  if timeout "${CRATE_LIMIT:-90m}" bazelisk "${what[@]}" > "$WORK/$mode-$crate.log" 2>&1; then
    verdict=passed
  else
    verdict=failed status=1
  fi
  echo "::group::$crate"; tail -c 20000 "$WORK/$mode-$crate.log"; echo "::endgroup::"
  open=$(grep -c '^    goal' "$WORK/$mode-$crate.log")
  echo "$verdict $mode $crate $((SECONDS - start)) s, $open goals open" | tee -a "$WORK/results/$mode.txt"
done
exit $status
