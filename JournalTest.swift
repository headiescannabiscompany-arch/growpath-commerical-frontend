import XCTest

final class JournalTest: XCTestCase {
  func testJournal() {
    continueAfterFailure = false
    let steps = ["Seed earlier folder", "Save drafts", "Send and pause", "Retry and discard", "Verify cleanup"]
    for (index, label) in steps.enumerated() {
      let app = XCUIApplication()
      app.launchEnvironment["JOURNAL_TRIAL_STEP"] = String(index)
      app.launch()
      let control = app.buttons[label]
      XCTAssertTrue(control.waitForExistence(timeout: 35), "Missing control for step \(index)")
      let status = app.descendants(matching: .any)["trial-status"]
      XCTAssertTrue(status.waitForExistence(timeout: 10))
      XCTAssertEqual(status.label, "Ready")
      XCTAssertTrue(control.isHittable)
      print("F06 START \(index) \(label)")
      control.tap()
      let deadline = Date().addingTimeInterval(55)
      var last = "Ready"
      repeat {
        if app.state != .runningForeground { break }
        if status.exists {
          let value = status.label
          if value != last {
            last = value
            print("F06 STEP \(index) \(value)")
          }
          if last.hasPrefix("Failed ") || last.hasPrefix("Verified ") { break }
        }
        Thread.sleep(forTimeInterval: 0.25)
      } while Date() < deadline
      XCTAssertEqual(last, "Verified \(index)", "Last checkpoint for step \(index), app state \(app.state.rawValue)")
      app.terminate()
      XCTAssertTrue(app.wait(for: .notRunning, timeout: 15))
      print("F06 PASS \(index) \(label) and terminate")
    }
  }
}
