#!/bin/sh
# Captures the six App Store screens into captures/ from a development build on a booted iPhone 17
# Pro Max simulator (store/README.md), with the status bar at 9:41, full signal and battery.
# Usage: store/screenshots/capture.sh <simulator UDID>. Needs Maestro, as the e2e flows do.
set -eu
cd "$(dirname "$0")"
UDID="$1"
xcrun simctl status_bar "$UDID" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState discharging --batteryLevel 100
OUT="$(mktemp -d)"
trap 'xcrun simctl status_bar "$UDID" clear; rm -rf "$OUT"' EXIT
# Maestro writes each takeScreenshot under its test output folder, by the flow's name.
maestro --device "$UDID" test capture.yaml --test-output-dir "$OUT"
mkdir -p captures
cp "$OUT"/*/"App Store screenshots"/takeScreenshot/captures/*.png captures/
