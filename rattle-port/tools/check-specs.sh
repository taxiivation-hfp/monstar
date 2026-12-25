#!/bin/bash
# check-specs.sh CRATE...: has AnTT check a crate's specs/ (its definitions and the laws about them).
# That proves the laws. It says nothing about the crate's Rattle code, whose goals only the compiler can state.
set -uo pipefail
source "$(dirname "$0")/env.sh"
lib=$RATTLE/antt/lib
status=0
# project CRATE: the crate's specs as a project of AnTT, after those that it imports
project() {
  local crate=$1 dir=$WORK/specs/$1 other others=
  rm -rf "$dir"; mkdir -p "$dir"
  cp -r "$PORT/crates/$crate/specs" "$dir/src"
  for other in $(grep -rhoE '^(pub )?from Rattle\.[a-z_]+\.specs' "$dir/src" | cut -d. -f2 | sort -u); do
    [ "$other" != "$crate" ] || continue
    project "$other"
    others+=", \"Rattle.$other.specs\": \"$WORK/specs/$other\""
  done
  # Mounted in another project, a crate's own files are under that mount's name.
  local own="\"Rattle.$crate.specs\": \".\", "
  cat > "$dir/antt-project.json" <<J
{"name": "Specs_$crate", "mounts": {$own"std": "$lib", "native": "$lib/native", "text": "$lib/native-text"$others}, "native-extensions": ["nat", "char", "string"]}
J
}
for crate; do
  [ -d "$PORT/crates/$crate/specs" ] || continue
  # Only the compiler has the specs of its library, so it checks these when it checks the crate's code.
  if grep -rqE '^(pub )?from Rattle(Ieee|Sep|\.core|\.std)' "$PORT/crates/$crate/specs"; then
    echo "left to the compiler: $crate" | tee -a "$WORK/results/specs.txt"
    continue
  fi
  dir=$WORK/specs/$crate
  project "$crate"
  if timeout 600 "$ANTT" check "$dir/src" > "$dir/log" 2>&1; then verdict=proved; else verdict=failed; status=1; fi
  echo "::group::$crate"; cat "$dir/log"; echo "::endgroup::"
  echo "$verdict $crate $(tail -1 "$dir/log")" | tee -a "$WORK/results/specs.txt"
done
exit $status
