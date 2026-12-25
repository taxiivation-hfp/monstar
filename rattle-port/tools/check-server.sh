#!/bin/bash
# check-server.sh PROGRAM: starts the server, and calls it over HTTP.
set -uo pipefail
source "$(dirname "$0")/env.sh"
export PORT_NUMBER=18080
env -C "$PORT/.." PORT=$PORT_NUMBER DEVELOPMENT=true "$1" > "$WORK/server.log" 2>&1 &
trap 'kill %1' EXIT
at=http://localhost:$PORT_NUMBER status=0
for ((i = 0; i < 50; i++)); do curl -s -o /dev/null $at/ && break; sleep 0.1; done
# expect CODE TEXT CURL-ARGUMENT...: the answer has that status, and holds the text.
expect() {
  local code
  code=$(curl -s --max-time 10 -o "$WORK/answer" -w '%{http_code}' "${@:3}")
  if [ "$code" = "$1" ] && grep -qF -- "$2" "$WORK/answer"; then echo "passed http ${*:3}"; else
    echo "failed http ${*:3}: got $code, wanted $1 with '$2'"; head -c 600 "$WORK/answer"; echo; status=1; fi | tee -a "$WORK/results/http.txt"
  [ "$code" = "$1" ] || status=1
}
for page in / /list /jobs /about /changelog /terms-and-conditions /privacy /auth; do expect 200 '</html>' $at$page; done
expect 404 '</html>' $at/nowhere
expect 200 '"units"' "$at/api/v2/units/filter?limit=5"
expect 400 '' "$at/api/v2/units/filter?sort=Bogus"
expect 403 '' -X POST -H 'Content-Type: application/json' -d '{"idToken":"fake:abcd0001@student.monash.edu"}' $at/api/v2/users/google/authenticate
expect 421 'localhost' -H 'Host: example.com' $at/
code=$(curl -s "$at/api/v2/units/filter?limit=1" | grep -oE '"unitCode":"[a-z0-9]+"' | head -1 | cut -d'"' -f4)
expect 200 "${code^^}" "$at/unit/$code"
expect 200 '<svg' "$at/map/$code"
# Signing in: the token of the cookie, then the session's cookie.
jar=$WORK/cookies; rm -f "$jar"
token=$(curl -s -c "$jar" $at/api/v1/csrf-token | grep -oE '[A-Za-z0-9_-]{16,}' | head -1)
expect 200 'abcd0001' -b "$jar" -c "$jar" -H "X-CSRF-Token: $token" -H 'Content-Type: application/json' \
  -d '{"idToken":"fake:abcd0001@student.monash.edu"}' $at/api/v2/users/google/authenticate
expect 200 'abcd0001' -b "$jar" $at/api/v2/users/validate
grep '^failed' "$WORK/results/http.txt" && status=1
exit $status
