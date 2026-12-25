#!/bin/bash
# rust.sh: installs the Rust toolchain that AnTT names, with an installer whose hash is checked. rustup checks what it downloads.
set -euo pipefail
version=1.29.4 sum=dd881cd289f588cae10e098b675fe77e2dc66cba7246a2ef2381f33a0f363c13
file=$(mktemp -d)/rustup-init
curl -sSfL --retry 3 -o "$file" "https://static.rust-lang.org/rustup/archive/$version/x86_64-unknown-linux-gnu/rustup-init"
echo "$sum  $file" | sha256sum --check
chmod +x "$file"
"$file" -y --no-modify-path --profile minimal --default-toolchain nightly-2026-08-15
"${CARGO_HOME:-$HOME/.cargo}/bin/rustup" target add x86_64-unknown-linux-musl
