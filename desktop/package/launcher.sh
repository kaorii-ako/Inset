#!/usr/bin/env bash
here="$(dirname "$(readlink -f "$0")")"
args=()
for arg in "$@"; do
  case "$arg" in
    --no-sandbox) echo "Inset does not run without its sandbox. If it fails to start, turn on unprivileged user namespaces on this computer." >&2 ;;
    *) args+=("$arg") ;;
  esac
done
[ -n "${XDG_CACHE_HOME+set}" ] && export INSET_CACHE_HOME="$XDG_CACHE_HOME"
export INSET_LAUNCHER=1
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-$HOME/.cache}/inset-browser"
mkdir -p "$XDG_CACHE_HOME"
exec "$here/inset-browser.bin" "${args[@]}"
