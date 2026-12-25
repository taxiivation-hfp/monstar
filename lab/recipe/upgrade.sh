#!/bin/bash
# Angular 18 -> 21 and PrimeNG 17 -> 21 with the official migrations. Run in frontend/ on a clean branch off main:
#   bash /path/to/angular-upgrade/upgrade.sh
# Then: git am -3 after-21/*.patch (or cherry-pick what follows "drop the webpack builder package" on feat/angular-21),
# and run check-theme.sh: it fails and names each part that needs its import in src/app/primeng-aura.ts.
# With the planner (#576) on main: git apply 5-planner.patch in the root, PrimeNG 21 puts p-multiselect on the element itself.
# On a runner: set MAIN in .github/workflows/lab.yml of the fork's angular-lab-21 to the new main and push. Its "recipe"
# artifact holds the commits as patches; apply them with git am, then reset the author.
# Set OUT to keep build, lint and test logs per major version.
set -e
here=$(cd "$(dirname "$0")" && pwd)
export NG_CLI_ANALYTICS=false NG_DISABLE_VERSION_CHECK=1
save() { git add -A . && { git diff --cached --quiet || git commit -qm "$1"; }; }
check() { [ -z "$OUT" ] || { set +e
  npx ng build > "$OUT/build-$1.log" 2>&1; b=$?; npm run lint > "$OUT/lint-$1.log" 2>&1; l=$?
  npm test -- --watch=false --browsers=ChromeHeadless > "$OUT/test-$1.log" 2>&1; echo "v$1 build $b lint $l test $?" | tee -a "$OUT/majors.txt"; set -e; git checkout -q -- .; }; }
# The lockfile holds the old, mutually pinned versions: forget those entries only, then resolve. npm ci must accept the result.
install() { rm -rf node_modules; node -e '
  const fs = require("fs"), f = "package-lock.json", l = JSON.parse(fs.readFileSync(f));
  for (const k in l.packages) if (/node_modules\/(@angular|@angular-devkit|@angular-eslint|@schematics|@ngtools|@primeng|@primeuix|@swimlane|primeng|zone\.js|typescript)(\/|$)/.test(k)) delete l.packages[k];
  l.packages[""] = { ...l.packages[""], ...JSON.parse(fs.readFileSync("package.json")) }; for (const k of ["scripts", "private", "overrides"]) delete l.packages[""][k];
  fs.writeFileSync(f, JSON.stringify(l, null, 2) + "\n")'
  npm install --no-audit --no-fund || { echo "FALLBACK --force"; rm -rf node_modules; npm install --force --no-audit --no-fund; }
  npm ci --no-audit --no-fund; }
major() { # from, to, core, cli, cdk, eslint, typescript, zone, primeng, extra...
  from=$1 to=$2; a=dependencies.@angular d=devDependencies.@angular
  npm pkg set $a/{animations,common,compiler,core,forms,platform-browser,platform-browser-dynamic,router}=$3 $a/cdk=$5 $d/compiler-cli=$3 $d/cli=$4 $d-devkit/build-angular=$4 \
    $d-eslint/{eslint-plugin,eslint-plugin-template,schematics,template-parser}=^$6 devDependencies.typescript=$7 "dependencies[zone.js]=$8" dependencies.primeng=$9 "${@:10}"
  install; save "build(frontend): update angular to $to and primeng to match"
  for p in core cli cdk; do npx ng update @angular/$p --migrate-only --from=$from --to=$to --allow-dirty; done
  # The DOCUMENT migration drops this import from the spec and does not add the new one
  s=src/app/shared/navigation-error.handler.spec.ts; [ $to != 20 ] || grep -q "import.*DOCUMENT" $s || sed -i "1s#^#import { DOCUMENT } from '@angular/core';\n#" $s
  npx prettier --write $(git diff --name-only --relative -- src) > /dev/null
  save "refactor(frontend): run the official angular $to migrations"; }

npm ci --no-audit --no-fund
npm pkg delete dependencies.primeng-sass-theme; npm pkg set dependencies.primeng=^18.0.2 dependencies.@primeng/themes=^18.0.2
install; save "build(frontend): update primeng to 18 and drop the sass theme"
node "$here/primeng-codemod.mjs"; npx prettier --write $(git diff --name-only --relative -- src) > /dev/null
save "refactor(frontend): rename primeng 17 parts to their primeng 18 names"
git am -3 "$here/1-aura-preset.patch" "$here/3-script-spec.patch"
check 18
major 18 19 19.2.25 19.2.27 "$(npm view @angular/cdk@19 version --json | tr -d '[]" \n' | awk -F, '{print $NF}')" 19.8.1 5.8.3 0.15.1 19.1.4 dependencies.@primeng/themes=19.1.4 dependencies.@swimlane/ngx-graph=13.0.0
git am -3 "$here/2-popup-focus.patch"
check 19
npm pkg delete dependencies.@primeng/themes
sed -i "s#@primeng/themes#@primeuix/themes#" src/app/primeng-theme.ts
major 19 20 20.3.36 20.3.43 "$(npm view @angular/cdk@20 version --json | tr -d '[]" \n' | awk -F, '{print $NF}')" 20.7.0 5.9.3 0.15.1 20.4.0 dependencies.@primeuix/themes=~1.2.5
npx ng update @angular/cli --name use-application-builder --allow-dirty; install; save "build(frontend): use the @angular/build builders"
git am -3 "$here/4-bell-target.patch"
check 20
d='npm pkg set devDependencies.@angular/build=21.2.34'; grep -q '"@angular/build"' package.json && $d
grep -q build-angular package.json && KEEP=1
major 20 21 21.2.28 21.2.34 "$(npm view @angular/cdk@21 version --json | tr -d '[]" \n' | awk -F, '{print $NF}')" 21.4.0 5.9.3 0.15.1 21.1.10 dependencies.@primeuix/themes=~2.0.3
[ -n "$KEEP" ] || { npm pkg delete devDependencies.@angular-devkit/build-angular; install; save "build(frontend): drop the webpack builder package"; }
check 21
