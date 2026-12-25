# Where things are. Set these to override them; the workflow does.
export PORT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
export RATTLE=${RATTLE:-$PORT/build/rattle}   # a clone of github.com/anthropics/rattle at the commit in rattle.lock
export ANTT=${ANTT:-$RATTLE/antt/target/release/antt}
export WORK=${WORK:-$PORT/build/work}
mkdir -p "$WORK/results"
