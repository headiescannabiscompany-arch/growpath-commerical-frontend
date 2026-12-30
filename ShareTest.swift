import XCTest

final class ShareTest: XCTestCase {
  let app = XCUIApplication()
  func require(_ element: XCUIElement, _ label: String, within seconds: Double) {
    print("F08 waiting for " + label)
    if !element.waitForExistence(timeout: seconds) {
      let controls = app.buttons.allElementsBoundByIndex.prefix(20).map { $0.label }
      let statuses = app.staticTexts.allElementsBoundByIndex.prefix(12).map { $0.label }
      print("F08 missing \(label), synthetic screen \(statuses), controls \(controls)")
      XCTFail("Missing " + label)
    }
  }
  func expect(_ label: String, within seconds: Double = 35) {
    require(app.staticTexts[label], label, within: seconds)
  }
  var closeSheet: XCUIElement {
    app.buttons.matching(NSPredicate(format: "label IN %@", ["Close", "Cancel", "Close Share Sheet"] as NSArray)).firstMatch
  }
  func present() {
    let control = app.buttons["Share trial"]
    require(control, "Share trial", within: 15)
    control.tap()
    require(closeSheet, "share sheet dismissal", within: 35)
  }
  func testCSV() {
    continueAfterFailure = false
    app.launch()
    expect("Fresh")
    present()
    closeSheet.tap()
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
    require(receiver, "CSV Check", within: 12)
    receiver.tap()
    let badge = app.buttons["Verified 46 bytes"]
    require(badge, "Verified 46 bytes", within: 35)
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
