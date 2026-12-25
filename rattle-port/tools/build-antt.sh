#!/bin/bash
# Builds AnTT for Windows with the shims in ../toolchain.
# To build in slices, stop it at any time and run it again: finished crates are kept.
set -euo pipefail
source "$(dirname "$0")/env.sh"
cd "$TOOLCHAINS/rattle/antt"
cargo build --release -p antt -j3 --target-dir E:/MONSTAR/toolchains/antt-target \
  --config 'profile.release.lto=false' --config 'profile.release.codegen-units=16' \
  --config "patch.crates-io.libc.path='$PORT/toolchain/shims/libc'" \
  --config "patch.crates-io.mimalloc.path='$PORT/toolchain/shims/mimalloc'"
