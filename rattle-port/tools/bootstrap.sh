#!/bin/bash
# bootstrap.sh PHASE: builds Rattle's compiler on machines of 16 GiB, in jobs of under 6 hours.
#
#   names          AnTT, the generated sources, and stage 1 up to the names of all crates
#   mir I N        stage 1's MIR, every Nth batch from the Ith. Each batch is a process of its own, so machines can share them.
#   assemble       the rest of stage 1
#   full           stage 2, the whole compiler, which is enough to check crates. Stages 3 to 5 make it faster.
#   all            each of these in turn
#
# Rattle's own script asks for 32 GiB: stage 1 runs 8 processes of 4 GiB, and stage 2 starts every crate at once.
# The phases do the same work with as many processes as fit. Each goes on from the results that it finds.
set -euo pipefail
source "$(dirname "$0")/env.sh"
if [ "$1" = all ]; then
  self=$(realpath "$0")
  for phase in names "mir 0 1" assemble full; do
    echo "phase $phase: $(date -u +%T)"
    "$self" $phase || exit
  done
  exit
fi
cd "$RATTLE/rattle"
source bootstrap/steps.sh
export JOBS=${JOBS:-4}
stage1=$PWD/build/stage1
export ANTT_CACHE_DIR=$stage1/antt-cache
mkdir -p build/stage{1,2} build/measured

# Lets each process write its peak memory and time.
cat > build/timed.sh <<'S'
#!/bin/bash
exec /usr/bin/time -a -o "$MEASURED" -f '%M KB %e s %C' "$@"
S
chmod +x build/timed.sh
export TIME=$PWD/build/timed.sh MEASURED=$PWD/build/measured/$(IFS=-; echo "$*").txt

# Rattle's script for stage 1, which stops where a phase ends. The proof of the backend is checked once.
sed -e 's|^"$ANTT" check --step-limit 400000000000 --memory-limit 256GiB "$here/../../bootstrap/proof|[ -e proof.ok ] \|\| &|' \
  -e "s|^# Writes \"104|touch proof.ok\n&|" \
  -e 's/^done | each translate$/done > batches\ncase $PHASE in names) exit 0 ;; mir) awk "NR % $OF == $PART" batches | each translate; exit 0 ;; esac\neach translate < batches/' \
  reference/stage0/stage0.sh > reference/stage0/phase.sh
[ "$(grep -c 'proof.ok\|PHASE' reference/stage0/phase.sh)" = 3 ] || { echo "stage0.sh has changed"; exit 1; }
chmod +x reference/stage0/phase.sh

stage1() {
  local crate dependency
  for crate in $(crates compiler/cli/bootstrap); do
    echo "$(name "$crate") $PWD/$(root "$crate")" $(for dependency in $(dependencies "$crate"); do name "$dependency"; done)
  done > "$stage1/bootstrap.crates"
  ANTT=$(command -v antt) WORK=$stage1/bootstrap.work SKIPPED=$PWD/bootstrap/skipped UNCOMPILED=$PWD/bootstrap/uncompiled \
    reference/stage0/phase.sh --unproved "$stage1/bootstrap.crates" "$stage1/bootstrap"
}

case $1 in
  names)
    if [ ! -e build/sources.ok ]; then
      [ -x build/cargo/release/antt ] || build_antt
      generate_sources
      bootstrap/mounts/generate.sh
      touch build/sources.ok
    fi
    PHASE=names stage1
    ;;
  mir) PHASE=mir PART=$2 OF=$3 stage1 ;;
  assemble)
    # The batches come from other machines, so the module that lists them lacks their names.
    ( cd "$stage1/bootstrap.work/src"
      for it in Mir*.antt; do grep -qx "pub mod ${it%.antt}" Lib.antt || echo "pub mod ${it%.antt}" >> Lib.antt; done )
    PHASE=assemble stage1
    ;;
  full)
    [ -d build/cargo/$musl ] || build_antt # its crates are downloaded, which the image needs
    # At most $JOBS of the compiler's processes at once: each waits for one of as many files.
    cat > build/slot.sh <<'S'
#!/bin/bash
while :; do
  for ((i = 0; i < JOBS; i++)); do
    exec 9> "$SLOTS/$i"
    if flock -n 9; then "$TIME" "$@"; exit; fi
  done
  sleep 0.5
done
S
    chmod +x build/slot.sh
    export SLOTS=$PWD/build/slots RUN_UNDER=$PWD/build/slot.sh; mkdir -p "$SLOTS"
    compile_with_prover build/stage1/bootstrap build/stage2
    build_image
    link build/stage1/bootstrap build/stage2 rattle --image $image
    sha256sum build/stage2/rattle
    ;;
esac
