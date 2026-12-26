#!/bin/bash
# This helper works with the self-contained Kotato Xcode download.
# Apple authentication and uploading stay in Xcode on the developer's Mac.
set -euo pipefail
cd "$(dirname "$0")"
project=Kotato.xcodeproj

stop() {
  printf '\n%s\n' "$1" >&2
  exit 1
}
[[ "$(uname -s)" == Darwin ]] || stop "Open this project on a Mac with Xcode installed."
[[ -f "$project/project.pbxproj" && -s Kotato/Game.html ]] || stop "Unzip the full Kotato project and keep its files together."
if [[ -z "${DEVELOPER_DIR:-}" && -d /Applications/Xcode.app/Contents/Developer ]]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi
version=$(xcodebuild -version | awk '/^Xcode /{print int($2)}') || stop "Open Xcode first to finish setup."
[[ "$version" -ge 26 ]] || stop "Please install Xcode 26 or later."

# Verification on GitHub uses no signing identity and never exports an IPA.
if [[ "${1:-}" == --check ]]; then
  [[ "${GITHUB_ACTIONS:-}" == true && -n "${RUNNER_TEMP:-}" ]] || stop "This check runs on the build server."
  archive="$RUNNER_TEMP/Kotato-check.xcarchive"
  options=(CODE_SIGNING_ALLOWED=NO)
else
  [[ $# -eq 0 ]] || stop "Run Archive Kotato without arguments."
  if ! grep -qE 'DEVELOPMENT_TEAM = [A-Z0-9]{10};' "$project/project.pbxproj"; then
    open "$project"
    printf '%s\n' 'In Xcode select the Kotato project, then the Kotato app target.' \
      'Choose Signing & Capabilities, select your Apple team for All configurations and confirm the bundle ID.' \
      'Save the project. Return here and press Return to make an archive. Enter passwords only in Xcode.'
    read -r
  fi
  settings=$(xcodebuild -project "$project" -scheme Kotato -configuration Release -destination 'generic/platform=iOS' -showBuildSettings)
  team=$(awk '/^ +DEVELOPMENT_TEAM = / {print $3;exit}' <<< "$settings")
  bundle=$(awk '/^ +PRODUCT_BUNDLE_IDENTIFIER = / {print $3;exit}' <<< "$settings")
  [[ -n "$team" && -n "$bundle" ]] || stop "Select the team for Release in Xcode, save and try again."
  printf 'Build Kotato for team %s with bundle ID %s?\n' "$team" "$bundle"
  printf '%s\n' 'This uses automatic signing on your Mac. It does not upload or publish anything.' \
    'Type YES to let Xcode update the signing profiles and make the archive.'
  read -r proceed
  [[ "$proceed" == YES ]] || exit 0
  output="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)"
  mkdir -p "$output"
  archive="$output/Kotato $(date +%Y-%m-%d-%H.%M.%S).xcarchive"
  options=(-allowProvisioningUpdates)
fi

[[ ! -e "$archive" ]] || stop "An archive already exists at that location. Please try again in a moment."
xcodebuild -quiet -project "$project" -scheme Kotato -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" "${options[@]}" archive
app="$archive/Products/Applications/Kotato.app"
[[ -s "$app/Kotato" && -s "$app/Assets.car" && -s "$app/PrivacyInfo.xcprivacy" ]] || stop "Missing app files."
cmp -s Kotato/Game.html "$app/Game.html" || stop "The archive is missing the offline game."
platform=$(/usr/libexec/PlistBuddy -c 'Print :DTPlatformName' "$app/Info.plist")
[[ "$platform" == iphoneos ]] || stop "A real-device build is required."
lipo -verify_arch arm64 "$app/Kotato"
if [[ "${1:-}" == --check ]]; then
  echo "Verified an unsigned arm64 iOS device archive containing the offline game. No upload."
  exit 0
fi
codesign --verify --strict "$app"
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")" == "$bundle" ]] || stop "Check the bundle identifier."
printf '\nArchive saved in %s\n' "$archive"
echo 'In Organizer, validate the archive, then use Distribute App and App Store Connect.'
open "$archive"
