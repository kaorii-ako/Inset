#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tag=b13648
sum=d018b199d799a80972b3ae0b0ac1a8d8abaa428e8589dd40b20916f90cd79a53
name="llama-$tag-bin-ubuntu-vulkan-x64.tar.gz"
[ -x vendor/llama/llama-server ] && [ "$(cat vendor/llama/.tag 2>/dev/null)" = "$tag" ] && exit 0
rm -rf vendor/llama
mkdir -p vendor/llama
curl -fsSL --retry 3 -o "vendor/$name" "https://github.com/ggml-org/llama.cpp/releases/download/$tag/$name"
echo "$sum  vendor/$name" | sha256sum -c --quiet
tar -xzf "vendor/$name" -C vendor/llama --strip-components=1
rm "vendor/$name"
echo "$tag" > vendor/llama/.tag
