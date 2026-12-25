#!/bin/bash
# check-rust.sh CRATE...: compiles crates as Rust with their clauses stripped, and runs their #[test] functions.
# A crate's dependencies are the //crates/NAME labels in its BUILD.bazel. They are built first.
set -uo pipefail
source "$(dirname "$0")/env.sh"
out=$WORK/rust; mkdir -p "$out"
status=0
declare -A state
say() { echo "$1 $2 $3" | tee -a "$WORK/results/rust.txt"; }
dependencies() { grep -oE '//crates/[a-z_]+' "$PORT/crates/$1/BUILD.bazel" | cut -d/ -f4 | sort -u; }
build() {
  local crate=$1 it externs=() root kind
  [ -z "${state[$crate]:-}" ] || return 0
  state[$crate]=failed
  for it in $(dependencies "$crate"); do
    build "$it"
    [ "${state[$it]}" = ok ] || { say blocked "$crate" "by $it"; status=1; return 0; }
    externs+=(--extern "$it=$out/lib$it.rlib")
  done
  rm -rf "$out/src/$crate"; python3 "$PORT/tools/strip.py" "$PORT/crates/$crate/src" "$out/src/$crate"
  root=$out/src/$crate/lib.rs kind=(--crate-type lib)
  [ -f "$root" ] || { root=$out/src/$crate/main.rs; kind=(--crate-type bin); }
  rustc --edition 2024 -Awarnings -L "$out" "${externs[@]}" --crate-name "$crate" "${kind[@]}" --out-dir "$out" "$root" ||
    { say failed "$crate" "to compile as Rust"; status=1; return 0; }
  state[$crate]=ok
  rustc --edition 2024 -Awarnings -L "$out" "${externs[@]}" --crate-name "${crate}_test" --test -o "$out/$crate.test" "$root" ||
    { say failed "$crate" "to compile its tests"; status=1; return 0; }
  if timeout 60 "$out/$crate.test" > "$out/$crate.log" 2>&1; then
    say passed "$crate" "$(sed -n 's/^test result: ok. \([0-9]* passed\).*/\1/p' "$out/$crate.log")"
  else
    cat "$out/$crate.log"; say failed "$crate" "$(sed -n 's/^test result: FAILED. \([0-9]* passed; [0-9]* failed\).*/\1/p' "$out/$crate.log")"; status=1
  fi
}
for crate; do build "$crate"; done
exit $status
