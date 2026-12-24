#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf out/desktop
pids=()
for part in main preload ui; do
  npx vite build --config desktop/vite.config.ts --mode "$part" --logLevel warn &
  pids+=($!)
done
for pid in "${pids[@]}"; do wait "$pid"; done
node scripts/build-lists.mjs
