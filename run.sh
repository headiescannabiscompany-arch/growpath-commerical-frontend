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
  data=$(xcrun simctl get_app_container "$sim" com.growpath.journaltrial data 2>/dev/null || true)
  # This simulator was created above for this trial. Do not dump logs, paths or app content.
  python3 - "$data" "$log" <<'PY' || true
import sys, json
from pathlib import Path
if sys.argv[1]:
    p = Path(sys.argv[1])/"Library"/"Caches"/"JournalTrialStep"
    if p.is_file() and p.stat().st_size <= 3:
        code = p.read_bytes()
        if code.isdigit() and 0 <= int(code) <= 99:
            print("F06 last trial marker", int(code))
start = Path(sys.argv[2]).stat().st_birthtime
reports = Path.home()/"Library"/"Logs"/"DiagnosticReports"
for path in reports.glob("JournalTrial*.ips"):
    if path.stat().st_mtime < start:
        continue
    try:
        text = path.read_text()
        decoder = json.JSONDecoder()
        head, n = decoder.raw_decode(text)
        report = json.loads(text[n:].strip()) if text[n:].strip() else head
        if report.get("bundleInfo", {}).get("CFBundleIdentifier") != "com.growpath.journaltrial":
            continue
        print("F06 matched simulator crash")
        for key in ("signal", "type"):
            value = report.get("exception",{}).get(key)
            if value in ("SIGABRT","SIGBUS","SIGKILL","SIGSEGV","SIGTRAP","SIGILL","EXC_CRASH","EXC_BAD_ACCESS","EXC_BREAKPOINT","EXC_RESOURCE"):
                print("F06 exception", value)
        trace = report.get("lastExceptionBacktrace",[])
        for th in report.get("threads",[]):
            if th.get("triggered"):
                trace = trace + th.get("frames",[])
        for frame in trace[:30]:
            symbol = frame.get("symbol") or ""
            for tag in ("RCTFatal","RCTExceptionsManager","RCTAsyncLocalStorage","RNCAsyncStorage","FileSystem","DraftBackupPolicy","DraftInspector","JournalDraft","ExpoModulesCore","swift_unexpectedError","assertionFailure","objc_exception_throw","swift_dynamicCast","Hermes","hermes"):
                if tag in symbol:
                    print("F06 frame", tag)
                    break
        if "watchdog" in text.lower(): print("F06 watchdog mentioned")
        break
    except (OSError, ValueError, TypeError, AttributeError):
        continue
PY
  tail -35 "$log" | cut -c1-450
  exit 1
fi
grep -E 'F06 PASS|Test Case|TEST SUCCEEDED' "$log"
grep -q "Test Case .*testJournal.* passed" "$log"
for result in 0 1 2 3 4; do
  grep -q "F06 PASS $result " "$log"
done
