#!/usr/bin/env bash
# Run from the repository root. All artifacts are local to this job.
set -euo pipefail
device="${1:?Expected iPhone or iPad}"
scratch="${RUNNER_TEMP:?Missing runner temporary directory}"
project=(-project ios/Kotato.xcodeproj -scheme Kotato)

# Use the newest installed release of Xcode 26, including on images with a newer default.
export DEVELOPER_DIR
DEVELOPER_DIR=$(python3 - <<'PY'
from pathlib import Path
import re

choices = []
for path in Path("/Applications").glob("Xcode_26*.app"):
    match = re.fullmatch(r"Xcode_(26(?:[.]\d+)*)[.]app", path.name)
    if match:
        choices.append((tuple(map(int, match[1].split("."))), path))
if not choices:
    raise SystemExit("An Xcode 26 release must be installed")
print(max(choices)[1] / "Contents/Developer")
PY
)
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version

if [[ "$device" == iPhone ]]; then
  xcodebuild "${project[@]}" -configuration Release -destination 'generic/platform=iOS' \
    -derivedDataPath "$scratch/device-build" -quiet build CODE_SIGNING_ALLOWED=NO
fi

# Ask CoreSimulator about installed runtimes and device types. Create an isolated
# simulator so a previously saved run can never replace the test's initial menu.
udid=$(python3 - "$device" <<'PY'
import json, subprocess, sys

simctl = ["xcrun", "simctl"]
inventory = json.loads(subprocess.check_output(simctl + ["list", "-j"]))
types = {d["name"]:d["identifier"] for d in inventory["devicetypes"]}
models = {
    "iPhone": ["iPhone 17 Pro Max", "iPhone 16 Pro Max", "iPhone 15 Pro Max"],
    "iPad": ["iPad Pro 13-inch (M5)", "iPad Pro 13-inch (M4)"]
}[sys.argv[1]]
runtimes = sorted(
    (r for r in inventory["runtimes"] if r["isAvailable"] and r["name"].startswith("iOS 26.")),
    key=lambda r: tuple(map(int, r["version"].split("."))), reverse=True
)
for runtime in runtimes:
    for model in models:
        if model not in types:
            continue
        cmd = simctl + ["create", "Kotato " + model, types[model], runtime["identifier"]]
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode == 0:
            print(model, runtime["name"], file=sys.stderr)
            print(result.stdout.strip())
            sys.exit(0)
        print(result.stderr, file=sys.stderr)
raise SystemExit("Could not create an iOS 26 simulator for " + sys.argv[1])
PY
)
[[ "$udid" =~ ^[0-9A-Fa-f-]{36}$ ]] || exit 1
trap 'xcrun simctl shutdown "$udid" >/dev/null 2>&1 || true; xcrun simctl delete "$udid" || true' EXIT
xcrun simctl bootstatus "$udid" -b
results="$scratch/Kotato.xcresult"
status=0
xcodebuild "${project[@]}" -configuration Debug -destination "platform=iOS Simulator,id=$udid" \
  -derivedDataPath "$scratch/simulator-build" -resultBundlePath "$results" \
  -parallel-testing-enabled NO -only-testing:KotatoUITests -quiet test || status=$?

# Export screenshots even on a test assertion failure to help diagnose layout issues.
if [[ -d "$results" ]]; then
  if [[ "$status" != 0 ]]; then
    xcrun xcresulttool get test-results summary --path "$results" || true
  fi
  xcrun xcresulttool export attachments --path "$results" --output-path "$scratch/Attachments"
  node ios/ci/screenshots.mjs "$scratch/Attachments" "$scratch/KotatoScreens" "$device"
fi
exit "$status"
