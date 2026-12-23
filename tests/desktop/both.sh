#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
tests/desktop/run.sh browser tabs & a=$!
tests/desktop/run.sh browser pages & b=$!
code=0
wait $a || code=1
wait $b || code=1
cat out/desktop-browser-tabs.log out/desktop-browser-pages.log
exit $code
