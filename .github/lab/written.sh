#!/usr/bin/env bash
# Breaks one line at a time. The tests must pass before, and fail after each.
set -u
failed=0
mutate() { # name, file, perl expression, test command
  cp "$2" /tmp/original
  perl -0pi -e "$3" "$2"
  if cmp -s "$2" /tmp/original; then echo "NOT APPLIED: $1"; failed=1; return; fi
  if (eval "$4") > /tmp/out 2>&1; then echo "SURVIVED: $1"; failed=1
  else echo "CAUGHT: $1"; grep -E -- '--- FAIL|FAILED$|^ *(×|FAIL) |error TS|cannot|undefined:' /tmp/out | sort -u | head -6; fi
  cp /tmp/original "$2"
}
S=backend/scrapers/unit; U=backend/src/domains/academics/units; P=frontend/src/app/features/planner
GO="cd $S && go test ./..."
BE="cd backend && npx vitest run writtenRules plannerCatalogue unitSync"
FE="cd frontend && npx ng test --watch=false --browsers=ChromeHeadless --include='src/app/features/planner/**/*.spec.ts'"
echo "gofmt:"; f=$(gofmt -l $S); echo "${f:-clean}"; [ -z "$f" ] || { gofmt -d $S; failed=1; }
if [ "$1" = back ]; then
  for t in "$GO" "$BE"; do (eval "$t") > /tmp/out 2>&1 && echo "BASELINE OK" || { echo "BASELINE FAILS: $t"; tail -60 /tmp/out; exit 1; }; done
  mutate 'loosened not marked' $S/format/format_units.go 's/groups\[0\]\["loosened"\] = true/_ = groups/' "$GO"
  mutate 'every nested or marked' $S/format/format_units.go 's/!asksForOne\(container\) \{\n\t\t\tgroups/true {\n\t\t\tgroups/' "$GO"
  mutate 'text not read' $S/format/format_units.go 's/writtenRules\(raw_unit\),/[]string{},/' "$GO"
  mutate 'unknown message dropped' $S/process/process_units.go 's/default:\n\t+parsedRequisites\[unit\]\.keepMessage\(unitRule\)/default:/' "$GO"
  mutate 'message without units dropped' $S/process/process_units.go 's/\t\trequisites\.keepMessage\(message\)\n//' "$GO"
  mutate 'no length limit' $S/process/process_units.go 's/len\(text\) > left/false/' "$GO"
  mutate 'select false gone' $U/unit.model.ts 's/, select: false//' "$BE"
  mutate 'list unset gone' $U/unit.repository.ts "s/(limit: Number\(limit\) \},\n) *\{ .unset: 'requisites.written' \},\n/\$1/" "$BE"
  mutate 'popular unset gone' $U/unit.repository.ts "s/(limit: n \},\n) *\{ .unset: 'requisites.written' \},\n/\$1/" "$BE"
  mutate 'sync drops text' $U/unitSync.service.ts "s/\n *written: unit.requisites\?\.written \?\? \[\],//" "$BE"
  mutate 'flag not sent' $U/plannerCatalogue.ts 's/\n *written: unit.requisites\?\.written\?\.length \? true : undefined,//' "$BE"
else
  (eval "$FE") > /tmp/out 2>&1 && { echo "BASELINE OK"; tail -3 /tmp/out; } || { echo "BASELINE FAILS"; tail -80 /tmp/out; exit 1; }
  mutate 'written not a check' $P/engine/rules.ts 's/if \(unit\.written\)/if (false)/' "$FE"
  mutate 'loosened not a check' $P/engine/rules.ts 's/if \(met && !group\.loosened\) return/if (met) return/' "$FE"
  mutate 'solver ignores written' $P/engine/auto-plan.ts 's/Number\(unit\.written\) \+//' "$FE"
  mutate 'solver ignores loosened' $P/engine/auto-plan.ts 's/group\.loosened \|\| undecidable/undecidable/' "$FE"
  mutate 'solver counts loosened twice' $P/engine/auto-plan.ts 's/needSure > 0 && !group\.loosened/needSure > 0/' "$FE"
  mutate 'like units: written' $P/engine/auto-plan.ts 's/      unit\.written,\n//' "$FE"
  mutate 'like units: loosened' $P/engine/auto-plan.ts 's/\(\{ loosened \}\) => loosened/() => 0/' "$FE"
  mutate 'unlocks' $P/engine/unlocks.ts 's/ && !group\.loosened//' "$FE"
  mutate 'text as HTML' $P/unit-panel/unit-panel.component.html 's/<p class="written">\{\{ rule \}\}<\/p>/<p class="written" [innerHTML]="rule"><\/p>/' "$FE"
  mutate 'always asks' $P/unit-panel/unit-panel.component.ts 's/unit\?\.written\n/unit\n/' "$FE"
fi
exit $failed
