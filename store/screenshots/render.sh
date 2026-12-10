#!/bin/sh
# Renders the App Store screenshots from frame.html and the captures in captures/, with Chrome:
# 6.9-inch at 1320 by 2868 and 6.5-inch at 1284 by 2778 (store/README.md). Needs Google Chrome
# and the repository's node_modules, for the Unbounded font. CHROME overrides Chrome's path.
set -eu
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
NAMES="01-home 02-score 03-swap 04-stack 05-progress 06-month"

render() { # folder width height
  mkdir -p "$1"
  n=1
  for name in $NAMES; do
    # Not --disable-gpu: software drawing tiles the phone's soft shadow, and the tiles' seams show.
    "$CHROME" --headless=new --hide-scrollbars --allow-file-access-from-files \
      --force-device-scale-factor=3 --window-size="$2,$3" --virtual-time-budget=4000 \
      --screenshot="$PWD/$1/$name.png" "file://$PWD/frame.html?n=$n&w=$2" >/dev/null 2>&1
    n=$((n + 1))
  done
}

render 6.9-inch 440 956
render 6.5-inch 428 926
