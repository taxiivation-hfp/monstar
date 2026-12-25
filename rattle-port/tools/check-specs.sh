#!/bin/bash
# check-specs.sh CRATE...: has AnTT check a crate's specs/ (its definitions and the laws about them).
# That proves the laws. It says nothing about the crate's Rattle code, whose goals only the compiler can state.
set -euo pipefail
source "$(dirname "$0")/env.sh"
antt_root=E:/MONSTAR/toolchains/rattle/antt
status=0
for crate; do
  dir=$WORK/specs/$crate
  rm -rf "$dir"; mkdir -p "$dir"
  cp -r "$PORT/crates/$crate/specs" "$dir/src"
  mounts=
  for other in $(grep -rhoE 'Rattle\.[a-z_]+\.specs' "$dir/src" | sort -u | cut -d. -f2); do
    [ "$other" = "$crate" ] && at=. || { at=../$other; [ -d "$dir/../$other" ] || "$0" "$other"; }
    mounts+="\"Rattle.$other.specs\": \"$at\", "
  done
  cat > "$dir/antt-project.json" <<J
{"name": "Specs_$crate", "mounts": {$mounts"std": "$antt_root/lib", "native": "$antt_root/lib/native", "text": "$antt_root/lib/native-text"}, "native-extensions": ["nat", "char", "string"]}
J
  if "$ANTT" check "$dir/src" > "$dir/log" 2>&1; then echo "proved  $crate"; else echo "FAILED  $crate"; cat "$dir/log"; status=1; fi
done
exit $status
