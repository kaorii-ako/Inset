#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
scripts/fetch-llama.sh
export INSET_UPDATE_URL=http://127.0.0.1:8399/ INSET_BUILT_AT=$(( ($(date +%s) - 40 * 86400) * 1000 ))
rm -rf out/update && mkdir -p out/update
INSET_UPDATE_KEY="$(node -e '
const { generateKeyPairSync } = require("node:crypto")
const { writeFileSync } = require("node:fs")
for (const name of ["ours", "theirs"]) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519")
  writeFileSync(`out/update/${name}.pem`, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 })
  if (name === "ours") process.stdout.write(publicKey.export({ type: "spki", format: "pem" }))
}')"
export INSET_UPDATE_KEY
desktop/build.sh
jobs=()
for version in 0.1.9 0.2.0; do
  npx electron-builder --linux --config desktop/package/builder.yml -c.extraMetadata.version=$version -c.directories.output=out/update/$version > out/update/$version.log 2>&1 &
  jobs+=($!)
done
for job in "${jobs[@]}"; do wait "$job" || { tail -20 out/update/*.log; exit 1; }; done
unset INSET_UPDATE_URL INSET_UPDATE_KEY INSET_BUILT_AT
desktop/build.sh
exec timeout -k 3 170 node tests/desktop/update.test.ts
