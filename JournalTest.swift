import XCTest

final class JournalTest: XCTestCase {
  func testJournal() {
    continueAfterFailure = false
    let app = XCUIApplication()
    let steps = ["Seed earlier folder", "Save drafts", "Send and pause", "Retry and discard", "Verify cleanup"]
    for (index, label) in steps.enumerated() {
      app.launch()
      let control = app.buttons[label]
      XCTAssertTrue(control.waitForExistence(timeout: 35), "Missing trial control")
      control.tap()
      let result = app.staticTexts.matching(NSPredicate(
        format: "label BEGINSWITH 'Verified ' OR label BEGINSWITH 'Failed '")).firstMatch
      XCTAssertTrue(result.waitForExistence(timeout: 45), "No result from trial")
      XCTAssertEqual(result.label, "Verified \(index)")
      app.terminate()
      XCTAssertTrue(app.wait(for: .notRunning, timeout: 15))
      print("F06 PASS \(index) \(label) and terminate")
    }
  }
}
