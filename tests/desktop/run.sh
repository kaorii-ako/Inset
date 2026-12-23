#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
name="$1"; shift
log="out/desktop-$name${1:+-$1}.log"
timeout -k 3 "${LIMIT:-90}" node "tests/desktop/$name.test.ts" "$@" > "$log" 2>&1
code=$?
[ $code -ge 124 ] && echo "TIMED OUT" >> "$log"
exit $code
