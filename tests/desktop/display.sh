#!/usr/bin/env bash
set -euo pipefail
number="${1:-77}"
size="${SCREEN:-1440x900}"
exec dbus-run-session -- mutter --headless --wayland --no-x11 --wayland-display "inset-test-$number" \
  --virtual-monitor "$size" -- Xwayland ":$number" -geometry "$size" -noreset -ac
