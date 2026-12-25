#!/bin/bash
# Angular 18 -> 21 with the official migrations. Run in frontend/ on a clean branch that already has PrimeNG 18.
# Set OUT to keep build, lint and test logs per major version.
set -e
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
    $d-eslint/{builder,eslint-plugin,eslint-plugin-template,schematics,template-parser}=^$6 devDependencies.typescript=$7 "dependencies[zone.js]=$8" dependencies.primeng=$9 "${@:10}"
  install; save "build(frontend): update angular to $to and primeng to match"
  for p in core cli cdk; do npx ng update @angular/$p --migrate-only --from=$from --to=$to --allow-dirty; done
  save "refactor(frontend): run the official angular $to migrations"; }

npm ci --no-audit --no-fund
major 18 19 19.2.25 19.2.27 "$(npm view @angular/cdk@19 version --json | tr -d '[]" \n' | awk -F, '{print $NF}')" 19.8.1 5.8.3 0.15.1 19.1.4 dependencies.@primeng/themes=19.1.4 dependencies.@swimlane/ngx-graph=13.0.0
check 19
npm pkg delete dependencies.@primeng/themes
sed -i "s#@primeng/themes#@primeuix/themes#" src/app/primeng-theme.ts
major 19 20 20.3.36 20.3.43 "$(npm view @angular/cdk@20 version --json | tr -d '[]" \n' | awk -F, '{print $NF}')" 20.7.0 5.9.3 0.15.1 20.4.0 dependencies.@primeuix/themes=~1.2.5
npx ng update @angular/cli --name use-application-builder --allow-dirty; install; save "build(frontend): use the @angular/build builders"
check 20
d='npm pkg set devDependencies.@angular/build=21.2.34'; grep -q '"@angular/build"' package.json && $d
grep -q build-angular package.json && KEEP=1
major 20 21 21.2.28 21.2.34 "$(npm view @angular/cdk@21 version --json | tr -d '[]" \n' | awk -F, '{print $NF}')" 21.4.0 5.9.3 0.15.1 21.1.10 dependencies.@primeuix/themes=~2.0.3
[ -n "$KEEP" ] || { npm pkg delete devDependencies.@angular-devkit/build-angular; install; save "build(frontend): drop the webpack builder package"; }
check 21
