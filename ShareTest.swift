import XCTest

final class ShareTest: XCTestCase {
  let app = XCUIApplication()
  func expect(_ label: String, within seconds: Double = 20) {
    XCTAssertTrue(app.staticTexts[label].waitForExistence(timeout: seconds), label)
  }
  func present() {
    let control = app.buttons["Share trial"]
    XCTAssertTrue(control.waitForExistence(timeout: 10))
    control.tap()
    let cancel = app.buttons["Close"]
    XCTAssertTrue(cancel.waitForExistence(timeout: 12))
  }
  func testCSV() {
    continueAfterFailure = false
    app.launch()
    expect("Fresh")
    present()
    app.buttons["Close"].tap()
    expect("Returned 1")
    print("F08 PASS cancel and cleanup")
    present()
    let receiver = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "CSV Check")).firstMatch
    if !receiver.waitForExistence(timeout: 3) || !receiver.isHittable {
      let more = app.buttons["More"].firstMatch
      for _ in 0..<4 {
        if receiver.exists && receiver.isHittable { break }
        if more.exists && more.isHittable { more.tap(); break }
        let origin = app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5))
        origin.press(forDuration: 0.08, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.12, dy: 0.5)))
      }
    }
    XCTAssertTrue(receiver.waitForExistence(timeout: 8))
    receiver.tap()
    let badge = app.buttons["Verified 46 bytes"]
    XCTAssertTrue(badge.waitForExistence(timeout: 25))
    badge.tap()
    expect("Returned 2")
    print("F08 PASS delayed receiver byte match and cleanup")
    present()
    app.terminate()
    app.launch()
    expect("Interrupted")
    expect("Grace", within: 55)
    expect("Recovered", within: 32)
    print("F08 PASS interrupted file retained then removed, unrelated file preserved and cleaned")
  }
}
