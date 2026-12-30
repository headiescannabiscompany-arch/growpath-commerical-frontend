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
    app.descendants(matching: .any).matching(NSPredicate(format: "identifier CONTAINS[c] %@ OR label IN %@",
      "ActivityList", ["CSV Check", "Save to Files", "AirDrop", "Copy", "More", "Share Actions"] as NSArray)).firstMatch
  }
  func present() {
    let control = app.buttons["Share trial"]
    require(control, "Share trial", within: 15)
    control.tap()
    require(activities, "iOS share actions", within: 35)
  }
  func testCSV() {
    continueAfterFailure = false
    app.launch()
    expect("Fresh")
    present()
    describeSheet()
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
    print("F08 PASS cancel and cleanup")
    present()
    let receiver = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "CSV Check")).firstMatch
    if !receiver.waitForExistence(timeout: 3) || !receiver.isHittable {
      let more = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "More")).firstMatch
      for _ in 0..<4 {
        if receiver.exists && receiver.isHittable { break }
        if more.exists && more.isHittable { more.tap(); break }
        let row = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", ["AirDrop", "Messages", "Mail"] as NSArray)).firstMatch
        let y = row.exists ? row.frame.midY / app.frame.height : 0.5
        let origin = app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: y))
        origin.press(forDuration: 0.08, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.12, dy: y)))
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
