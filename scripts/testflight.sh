#!/usr/bin/env bash
# Builds stack for iPhone and uploads it to App Store Connect, where it shows up in TestFlight once
# Apple has processed it. README, "TestFlight", says what it needs.
#
#   scripts/testflight.sh                 the closed beta (STACK_BETA=1), on app.json's 0.x version
#   scripts/testflight.sh --release       the public release for App Review (STACK_PUBLIC_RELEASE=1),
#                                         version 1.0.0 and up: no beta skip, and it stops while
#                                         src/core/placeholders.json holds anything
#   add --no-upload                       build and sign only, leaving the .ipa in ios/build
#
# Only a --release build may be submitted for review: a beta build carries the paywall's skip.
#
# Signing is automatic, with the Apple Distribution certificate and the Apple ID that Xcode
# already has for team H535678UF8 (store/ExportOptions.plist); nothing here makes keys or
# certificates. Keys come from the environment and are never printed.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
upload=1
release=0
for arg in "$@"; do
  case "$arg" in
    --no-upload) upload=0 ;;
    --release) release=1 ;;
    *) echo "usage: scripts/testflight.sh [--release] [--no-upload]" >&2; exit 2 ;;
  esac
done

fail() { echo "testflight: $*" >&2; exit 1; }

if [[ $release == 1 ]]; then
  # The public release: never the closed beta, so app.config.ts's placeholder guard applies, the
  # paywall has no skip, and the version is the public line (PUBLIC_VERSION in app.config.ts).
  unset STACK_BETA
  export STACK_PUBLIC_RELEASE=1
  kind="public release"
else
  # The closed beta: placeholders and the paywall's beta skip are allowed in.
  unset STACK_PUBLIC_RELEASE
  export STACK_BETA=1
  kind="closed beta"
fi

api="${EXPO_PUBLIC_API_URL:-}"
[[ "$api" == https://* ]] || fail "set EXPO_PUBLIC_API_URL to the deployed API (https://...); a phone cannot reach localhost"

revenuecat="${EXPO_PUBLIC_REVENUECAT_IOS_KEY:-}"
[[ "$revenuecat" != test_* ]] || fail "EXPO_PUBLIC_REVENUECAT_IOS_KEY is RevenueCat's Test Store key, which crashes release builds; use the App Store key (appl_...)"
if [[ -z "$revenuecat" && $upload == 1 ]]; then
  fail "set EXPO_PUBLIC_REVENUECAT_IOS_KEY to RevenueCat's App Store key (appl_...) so TestFlight sells through RevenueCat"
fi

[[ -n "${EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:-}" ]] || fail "set EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID to Google's iOS client id; a release build stops without it (README, \"Accounts\")"

if [[ $upload == 1 && -n "$(git -C "$root" status --porcelain)" ]]; then
  fail "the working tree has changes; upload from a commit so the build can be traced back to it"
fi

# A new build number for every upload: App Store Connect takes each one only once per version.
export STACK_BUILD_NUMBER="${STACK_BUILD_NUMBER:-$(date -u +%Y%m%d%H%M)}"
[[ "$STACK_BUILD_NUMBER" =~ ^[0-9]+$ ]] || fail "STACK_BUILD_NUMBER must be a whole number"

for name in EXPO_PUBLIC_SENTRY_DSN EXPO_PUBLIC_POSTHOG_KEY; do
  [[ -n "${!name:-}" ]] || echo "testflight: $name is not set, so that service stays off in this build" >&2
done
[[ -n "${SENTRY_AUTH_TOKEN:-}" ]] || echo "testflight: SENTRY_AUTH_TOKEN is not set, so no source maps or symbols go to Sentry" >&2

out="$root/ios/build/testflight-$STACK_BUILD_NUMBER"

cd "$root"
npx expo prebuild --platform ios --clean

xcodebuild archive \
  -workspace ios/stack.xcworkspace \
  -scheme stack \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$out/stack.xcarchive" \
  -allowProvisioningUpdates

options="$root/store/ExportOptions.plist"
if [[ $upload == 0 ]]; then
  options="$out/ExportOptions.plist"
  cp "$root/store/ExportOptions.plist" "$options"
  plutil -replace destination -string export "$options"
fi

xcodebuild -exportArchive \
  -archivePath "$out/stack.xcarchive" \
  -exportPath "$out/export" \
  -exportOptionsPlist "$options" \
  -allowProvisioningUpdates

info="$out/stack.xcarchive/Products/Applications/stack.app/Info.plist"
version="$(plutil -extract CFBundleShortVersionString raw "$info")"
build="$(plutil -extract CFBundleVersion raw "$info")"
if [[ $upload == 1 ]]; then
  echo "testflight: uploaded the $kind, version $version ($build); it appears in TestFlight once App Store Connect has processed it"
else
  echo "testflight: built the $kind, version $version ($build) in $out/export"
fi
