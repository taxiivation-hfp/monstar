#!/bin/bash
# check-rust.sh CRATE...: compiles crates as Rust with their clauses stripped, and runs their #[test] functions.
# Name a crate's dependencies in `deps` of its BUILD.bazel as //crates/NAME; they are built first.
set -euo pipefail
source "$(dirname "$0")/env.sh"
out=$WORK/rust; mkdir -p "$out"
status=0
declare -A done
build() {
  local crate=$1 it externs=() root
  [ -z "${done[$crate]:-}" ] || return 0
  done[$crate]=yes
  for it in $(grep -oE '//crates/[a-z_]+' "$PORT/crates/$crate/BUILD.bazel" | cut -d/ -f4 | sort -u); do
    build "$it" || return 1
  done
  for it in "${!done[@]}"; do [ -f "$out/lib$it.rlib" ] && [ "$it" != "$crate" ] && externs+=(--extern "$it=$out/lib$it.rlib"); done
  rm -rf "$out/$crate"; python "$PORT/tools/strip.py" "$PORT/crates/$crate/src" "$out/$crate"
  root=$out/$crate/lib.rs kind=(--crate-type lib)
  [ -f "$root" ] || { root=$out/$crate/main.rs; kind=(--crate-type bin); }
  rustc --edition 2024 -Awarnings -L "$out" "${externs[@]}" --crate-name "$crate" "${kind[@]}" --out-dir "$out" "$root" || return 1
  rustc --edition 2024 -Awarnings -L "$out" "${externs[@]}" --crate-name "${crate}_test" --test -o "$out/$crate.test.exe" "$root" || return 1
  timeout 30 "$out/$crate.test.exe" --quiet || return 1
  echo "rust-ok $crate"
}
for crate; do build "$crate" || { echo "FAILED  $crate"; status=1; }; done
exit $status
