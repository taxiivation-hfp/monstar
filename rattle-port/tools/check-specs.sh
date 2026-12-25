#!/bin/bash
# check-specs.sh CRATE...: has AnTT check a crate's specs/ (its definitions and the laws about them).
# That proves the laws. It says nothing about the crate's Rattle code, whose goals only the compiler can state.
set -uo pipefail
source "$(dirname "$0")/env.sh"
lib=$RATTLE/antt/lib
status=0
for crate; do
  dir=$WORK/specs/$crate
  rm -rf "$dir"; mkdir -p "$dir"
  cp -r "$PORT/crates/$crate/specs" "$dir/src"
  others= # the specs that this one imports
  for other in $(grep -rhoE '^from Rattle\.[a-z_]+\.specs' "$dir/src" | cut -d. -f2 | sort -u); do
    [ "$other" = "$crate" ] || others+=", \"Rattle.$other.specs\": \"$PORT/crates/$other/specs\""
  done
  cat > "$dir/antt-project.json" <<J
{"name": "Specs_$crate", "mounts": {"Rattle.$crate.specs": ".", "std": "$lib", "native": "$lib/native", "text": "$lib/native-text"$others}, "native-extensions": ["nat", "char", "string"]}
J
  if timeout 600 "$ANTT" check "$dir/src" > "$dir/log" 2>&1; then verdict=proved; else verdict=failed; status=1; fi
  echo "::group::$crate"; cat "$dir/log"; echo "::endgroup::"
  echo "$verdict $crate $(tail -1 "$dir/log")" | tee -a "$WORK/results/specs.txt"
done
exit $status
