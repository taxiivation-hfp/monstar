#!/bin/bash
# Run in frontend/: fails and names the PrimeNG parts the app imports whose styles primeng-aura.ts does not load.
[ -f src/app/primeng-aura.ts ] || { echo "run this in frontend/ of a branch with primeng-aura.ts"; exit 2; }
missing=$(comm -23 <(grep -rhoE "from 'primeng/[a-z]+'" src | grep -oE "/[a-z]+" | tr -d / | sort -u) \
  <({ grep -oE "aura/[a-z]+" src/app/primeng-aura.ts | cut -d/ -f2; printf '%s\n' api config scrolltop styleclass; } | sort -u))
[ -z "$missing" ] || { echo "Add to src/app/primeng-aura.ts:" $missing; exit 1; }
