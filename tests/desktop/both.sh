#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
tests/desktop/run.sh browser tabs & a=$!
tests/desktop/run.sh browser pages & b=$!
tests/desktop/run.sh browser guards & c=$!
code=0
wait $a || code=1
wait $b || code=1
wait $c || code=1
cat out/desktop-browser-tabs.log out/desktop-browser-pages.log out/desktop-browser-guards.log
exit $code
