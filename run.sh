#!/bin/bash
set -euo pipefail
runtime=$(xcrun simctl list runtimes available -j | python3 -c 'import json,sys; print(max((r for r in json.load(sys.stdin)["runtimes"] if r["identifier"].startswith("com.apple.CoreSimulator.SimRuntime.iOS-") and r["isAvailable"]),key=lambda r:tuple(map(int,r["version"].split("."))))["identifier"])')
sim=$(xcrun simctl create "Journal trial" com.apple.CoreSimulator.SimDeviceType.iPhone-17 "$runtime")
[[ "$sim" =~ ^[A-Fa-f0-9-]{36}$ ]]
printf '%s\n' "$sim" > "$RUNNER_TEMP/JournalTrial.id"
xcrun simctl boot "$sim"
xcrun simctl bootstatus "$sim" -b
log="$RUNNER_TEMP/JournalCheck.log"
if ! xcodebuild -workspace ios/JournalTrial.xcworkspace -scheme JournalCheck -configuration Release \
  -destination "platform=iOS Simulator,id=$sim" -derivedDataPath "$RUNNER_TEMP/JournalBuild" \
  -parallel-testing-enabled NO -maximum-concurrent-test-simulator-destinations 1 \
  -only-testing:JournalUITests/JournalTest/testJournal -jobs 3 CODE_SIGNING_ALLOWED=NO \
  ONLY_ACTIVE_ARCH=YES COMPILER_INDEX_STORE_ENABLE=NO test 2>&1 | tee "$log" | \
  awk '/^Test (Case|Suite)|^F06 |error:|XCTAssert|[Ee]xception|^\*\* TEST/ { print substr($0,1,550); fflush() }
       /^(SwiftCompile|CompileC|Ld |PhaseScriptExecution)/ && ++commands % 50 == 1 {
         print "F06 build progress", $1, "at log line", NR; fflush()
       }'; then
  grep -E 'error:|F06 PASS|[Ff]ailed|[Ee]xception|Test Case' "$log" | tail -45 | cut -c1-450 || true
  tail -35 "$log" | cut -c1-450
  exit 1
fi
grep -E 'F06 PASS|Test Case|TEST SUCCEEDED' "$log"
grep -q "Test Case .*testJournal.* passed" "$log"
for result in 0 1 2 3 4; do
  grep -q "F06 PASS $result " "$log"
done
