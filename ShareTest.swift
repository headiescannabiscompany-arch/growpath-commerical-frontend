import XCTest

final class ShareTest: XCTestCase {
  let app = XCUIApplication()
  func describeSheet() {
    let snapshot = app.debugDescription.split(separator: "\n")
    for line in snapshot.filter({ $0.contains("label:") || $0.contains("identifier:") }).prefix(45) {
      print("F08 screen \(line.prefix(210))")
    }
  }
  func require(_ element: XCUIElement, _ label: String, within seconds: Double) {
    print("F08 waiting for " + label)
    if !element.waitForExistence(timeout: seconds) {
      print("F08 missing \(label)")
      describeSheet()
      XCTFail("Missing " + label)
    }
  }
  func expect(_ label: String, within seconds: Double = 35) {
    require(app.staticTexts[label], label, within: seconds)
  }
  var closeSheet: XCUIElement {
    app.buttons.matching(NSPredicate(format: "label IN %@ OR identifier == %@",
      ["Close", "Cancel", "Close Share Sheet", "Dismiss"] as NSArray, "Close")).firstMatch
  }
  var activities: XCUIElement {
    app.otherElements["ActivityListView"].firstMatch
  }
  func present() {
    let control = app.buttons["Share trial"]
    require(control, "Share trial", within: 15)
    control.tap()
    require(activities, "iOS share actions", within: 35)
  }
  func testExports() {
    continueAfterFailure = false
    trial("CSV", 46)
    app.terminate()
    trial("PDF", 28548)
  }
  func trial(_ kind: String, _ bytes: Int) {
    app.launch()
    require(app.buttons[kind], kind, within: 35)
    app.buttons[kind].tap()
    expect("Fresh")
    if kind == "PDF" {
      let detail = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "Trailer text length ")).firstMatch
      require(detail, "PDF boundary check", within: 10)
      XCTAssertTrue(detail.label.contains("binary valid, extra bytes rejected"))
      print("F08 PASS PDF " + detail.label)
    }
    present()
    if closeSheet.exists && closeSheet.isHittable {
      closeSheet.tap()
    } else {
      let grip = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
      grip.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)))
      if !app.staticTexts["Returned 1"].waitForExistence(timeout: 3) && activities.exists {
        app.swipeDown()
      }
    }
    expect("Returned 1")
    print("F08 PASS \(kind) cancel and cleanup")
    present()
    let receiver = app.cells.matching(NSPredicate(format: "identifier == %@ AND label == %@", "shareCell", "CSVTrial")).firstMatch
    require(receiver, "CSVTrial share receiver", within: 20)
    receiver.tap()
    let badge = app.buttons["Verified \(bytes) bytes"]
    require(badge, "Verified \(bytes) bytes", within: 35)
    badge.tap()
    expect("Returned 2")
    print("F08 PASS \(kind) delayed receiver, dates, \(bytes) bytes and cleanup")
    present()
    app.terminate()
    app.launch()
    expect("Interrupted")
    expect("Grace", within: 55)
    expect("Recovered", within: 32)
    print("F08 PASS \(kind) interrupted file retained then removed, unrelated file preserved and cleaned")
  }
}
