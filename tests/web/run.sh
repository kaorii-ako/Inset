#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")/../.."
npx tsc && npx vite build --outDir out/web --emptyOutDir --logLevel error || exit 1
npx vite preview --outDir out/web --port 5174 --strictPort --logLevel error &
server=$!
trap 'kill $server' EXIT
sleep 1.5
status=0
batch() {
  local jobs=()
  for job in "$@"; do
    { timeout 58 node tests/web/$job; code=$?; [ $code = 0 ] || echo "FAIL $job (exit $code)"; exit $code; } &
    jobs+=($!)
  done
  for job in "${jobs[@]}"; do wait "$job" || status=1; done
}
zen=()
if [ -x "$HOME/Apps/zen/zen" ]; then zen=("firefox.mjs zen"); else echo "NOT RUN firefox.mjs zen: Zen is not installed"; fi
batch approval.mjs tabs.mjs "layout-pages.mjs 390x844" "layout.mjs 1024x700 save" "firefox.mjs firefox"
batch "${zen[@]}" shell.mjs settings.mjs "layout-pages.mjs 1024x700"
batch "layout-pages.mjs 1440x900" "layout-pages.mjs 2560x1600" "layout.mjs 1440x900 save" "layout.mjs 2560x1600 save"
[ $status = 0 ] && echo "web demo: all suites that ran passed" || echo "web demo: FAILURES"
exit $status
