# The project-local toolchain. Nothing is installed system-wide.
export TOOLCHAINS=${TOOLCHAINS:-/e/MONSTAR/toolchains}
export RUSTUP_HOME=E:/MONSTAR/toolchains/rustup CARGO_HOME=E:/MONSTAR/toolchains/cargo
export PATH=$TOOLCHAINS/cargo/bin:$PATH
export ANTT_CACHE_DIR=E:/MONSTAR/toolchains/antt-cache
export ANTT=$TOOLCHAINS/antt-target/release/antt.exe
export PORT=$(cygpath -m "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)")
export WORK=E:/MONSTAR/toolchains/work
