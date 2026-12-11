#!/usr/bin/env bash
# Runs the Maestro flows across the device and text-size matrix, on local made-up data only.
#
#   scripts/maestro-matrix.sh <ios-app> <tags> [run numbers...]
#   e.g. scripts/maestro-matrix.sh path/to/Kitty.app phase3,phase4,phase6 1 2 3 5
#
# 1 iPhone SE · 2 iPhone SE, largest text · 3 iPhone 16 Pro Max · 4 Android emulator, 2x text
# 5 iPhone 16 Pro Max, dark mode
#
# Needs `supabase start`, and a Release simulator build made with the local Supabase URL and key
# (see docs/testing.md). Run 4 needs a booted emulator with the app already installed. Signs in
# as the seeded dev user, reading the link from the local test inbox.
set -uo pipefail
APP=${1:?path to Kitty.app}; TAGS=${2:?tags, e.g. phase3,phase4}; shift 2
RUNS=${*:-1 2 3 5}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
INBOX=http://127.0.0.1:54324/api/v1
IOS_ID=com.kerenlabs.savings
ANDROID_ID=com.expo.plaid.rework
failed=0

if [ -n "$APP" ] && [ "$APP" != none ]; then
  grep -aq 'localhost:54321' "$APP/main.jsbundle" ||
    { echo "Refusing to run: that build doesn't point at local Supabase."; exit 1; }
fi

udid_of() { xcrun simctl list devices | grep "$1 (" | grep -oE '[0-9A-F-]{36}' | head -1; }

# The newest sign-in link, followed one step to the app link it redirects to.
app_link() {
  local id url
  for _ in $(seq 1 15); do
    id=$(curl -s "$INBOX/messages?limit=1" | python3 -c "import json,sys; m=json.load(sys.stdin)['messages']; print(m[0]['ID'] if m else '')")
    [ -n "$id" ] && break
    sleep 1
  done
  url=$(curl -s "$INBOX/message/$id" | python3 -c "import json,sys,re,html; print(html.unescape(re.search(r'https?://[^\s\"<>)]*verify[^\s\"<>)]*', json.load(sys.stdin)['Text']).group(0)))")
  curl -s -o /dev/null -w '%{redirect_url}' "$url"
}

sign_in() { # udid app-id open-command...
  local udid=$1 app=$2; shift 2
  curl -s -X DELETE "$INBOX/messages" >/dev/null
  maestro --device "$udid" test -e APP_ID="$app" "$ROOT/.maestro/_sign-in.yaml" >/dev/null 2>&1 ||
    { echo "  sign-in flow failed"; return 1; }
  "$@" "$(app_link)" >/dev/null 2>&1
  maestro --device "$udid" test -e APP_ID="$app" "$ROOT/.maestro/_open-link.yaml" >/dev/null 2>&1 ||
    { echo "  sign-in link didn't land on Home"; return 1; }
}

flows() { # label udid app-id
  local out="$ROOT/.maestro/screenshots/final/$1"
  rm -rf "$out"; mkdir -p "$out"
  echo "== $1"
  (cd "$out" && maestro --device "$2" test --include-tags "$TAGS" -e APP_ID="$3" \
    --test-output-dir "$out/logs" "$ROOT/.maestro") 2>&1 | grep -E '\[(Passed|Failed)\]|Flows? (Passed|Failed)|^Assertion|not found' || true
  [ "${PIPESTATUS[0]}" = 0 ] || failed=1
}

ios() { # label simulator text-size appearance
  local u; u=$(udid_of "$2")
  xcrun simctl bootstatus "$u" -b >/dev/null
  xcrun simctl ui "$u" content_size "$3"; xcrun simctl ui "$u" appearance "$4"
  xcrun simctl install "$u" "$APP"
  sign_in "$u" $IOS_ID xcrun simctl openurl "$u" || { failed=1; return; }
  flows "$1" "$u" $IOS_ID
  xcrun simctl ui "$u" content_size large; xcrun simctl ui "$u" appearance light
}

for r in $RUNS; do
  case $r in
    1) ios se3-default Rework-SE3 large light ;;
    2) ios se3-largest-text Rework-SE3 accessibility-extra-extra-extra-large light ;;
    3) ios 16promax-default Rework-16ProMax large light ;;
    4) s=$("$ADB" devices | awk '/emulator-.*device$/{print $1; exit}')
       [ -n "$s" ] || { echo "Start an Android emulator first"; failed=1; continue; }
       "$ADB" -s "$s" reverse tcp:54321 tcp:54321 >/dev/null; "$ADB" -s "$s" reverse tcp:8081 tcp:8081 >/dev/null
       "$ADB" -s "$s" shell settings put system font_scale 2.0
       open_android() { "$ADB" -s "$s" shell am start -a android.intent.action.VIEW -d "'$1'" $ANDROID_ID; }
       if sign_in "$s" $ANDROID_ID open_android; then flows android-2x-text "$s" $ANDROID_ID; else failed=1; fi
       "$ADB" -s "$s" shell settings put system font_scale 1.0 ;;
    5) ios 16promax-dark Rework-16ProMax large dark ;;
  esac
done
exit $failed
