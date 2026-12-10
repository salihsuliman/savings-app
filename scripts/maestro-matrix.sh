#!/usr/bin/env bash
# Runs Maestro flows for one phase across the device/text-size matrix.
# Usage: scripts/maestro-matrix.sh <phase-tag> [run numbers...]   e.g. scripts/maestro-matrix.sh phase0 1 2 3 4
# Needs Metro running (npm start) and the dev build installed on each device.
set -euo pipefail
PHASE=${1:?phase tag, e.g. phase0}; shift
RUNS=${*:-1 2 3 4}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEV_URL="exp+savings-rework://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081"
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb

boot_ios() { xcrun simctl bootstatus "$1" -b >/dev/null; }
ios_text() { xcrun simctl ui "$1" content_size "$2"; }

run_flow() { # device-label udid platform
  local label=$1 udid=$2 out="$ROOT/.maestro/screenshots/$PHASE/$1"
  mkdir -p "$out"
  maestro --device "$udid" test --include-tags "$PHASE,smoke" --test-output-dir "$out" -e DEV_URL="$DEV_URL" "$ROOT/.maestro"
}

for r in $RUNS; do
  case $r in
    1) U=$(xcrun simctl list devices | grep 'Rework-SE3 (' | grep -oE '[0-9A-F-]{36}'); boot_ios "$U"; ios_text "$U" large; run_flow se3-default "$U" ios ;;
    2) U=$(xcrun simctl list devices | grep 'Rework-SE3 (' | grep -oE '[0-9A-F-]{36}'); boot_ios "$U"; ios_text "$U" accessibility-extra-extra-extra-large; run_flow se3-axxxl "$U" ios; ios_text "$U" large ;;
    3) U=$(xcrun simctl list devices | grep 'Rework-16ProMax (' | grep -oE '[0-9A-F-]{36}'); boot_ios "$U"; run_flow 16promax-default "$U" ios ;;
    4) S=$("$ADB" devices | awk '/emulator-/{print $1; exit}'); [ -n "$S" ] || { echo "Start the Pixel_10 emulator first"; exit 1; }
       "$ADB" -s "$S" reverse tcp:8081 tcp:8081; "$ADB" -s "$S" shell settings put system font_scale 2.0
       run_flow pixel-fs2 "$S" android; "$ADB" -s "$S" shell settings put system font_scale 1.0 ;;
    5) U=$(xcrun simctl list devices | grep 'Rework-16ProMax (' | grep -oE '[0-9A-F-]{36}'); boot_ios "$U"; xcrun simctl ui "$U" appearance dark; run_flow 16promax-dark "$U" ios; xcrun simctl ui "$U" appearance light ;;
  esac
done
