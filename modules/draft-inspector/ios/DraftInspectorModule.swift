import ExpoModulesCore
import Foundation

#if !targetEnvironment(simulator)
#error("The draft inspector is only for an iOS Simulator")
#endif

private enum TrialError: Error { case invalidFixture }

private func excluded(_ url: URL) throws -> Bool {
  try URL(fileURLWithPath: url.path)
    .resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup == true
}

private func inspect(_ phase: String) throws -> String {
  let fm = FileManager.default
  guard let id = Bundle.main.bundleIdentifier, id == "com.growpath.journaltrial" else {
    throw TrialError.invalidFixture
  }
  let docs = try fm.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: false)
  let root = docs.appendingPathComponent("journal-photo-drafts", isDirectory: true)
  guard fm.fileExists(atPath: root.path) else { return "Missing root" }
  let legacy = root.appendingPathComponent("previous-trial.txt")
  let sentinel = Data("synthetic previous draft".utf8)
  if phase == "seed" {
    guard try fm.contentsOfDirectory(atPath: root.path).isEmpty else { return "Not empty" }
    try sentinel.write(to: legacy, options: .withoutOverwriting)
    // Simulate the directory state from a binary predating backup protection.
    var target = root
    var values = URLResourceValues()
    values.isExcludedFromBackup = false
    try target.setResourceValues(values)
    return try excluded(root) ? "Seed still excluded" : "Verified"
  }
  guard try excluded(root) else { return "Root flag missing" }
  guard try Data(contentsOf: legacy) == sentinel else { return "Sentinel changed" }
  if phase == "launch" { return "Verified" }
  let support = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: false)
  let storage = support.appendingPathComponent(id, isDirectory: true)
    .appendingPathComponent("RCTAsyncLocalStorage_V1", isDirectory: true)
  guard try excluded(storage) else { return "Index flag missing" }
  var failed = false
  guard let files = fm.enumerator(at: root, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey],
                                  options: [], errorHandler: { _, _ in failed = true; return false }) else {
    return "Directory unavailable"
  }
  var photos = 0
  for case let url as URL in files {
    let info = try url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
    guard info.isSymbolicLink != true else { return "Unexpected link" }
    if info.isRegularFile != true || url.path == legacy.path { continue }
    guard url.lastPathComponent == "photo-0.png" else { return "Unexpected draft file" }
    guard try excluded(url) else { return "Photo flag missing" }
    photos += 1
  }
  guard !failed, photos == (phase == "saved" ? 1 : 0) else { return "File count mismatch" }
  if phase == "clean" {
    try fm.removeItem(at: legacy)
    guard !fm.fileExists(atPath: legacy.path) else { return "Sentinel remained" }
  }
  return "Verified"
}

public final class DraftInspectorModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DraftInspector")
    Function("checkpoint") { (number: Int) throws -> Bool in
      guard (0...99).contains(number) else { throw TrialError.invalidFixture }
      let dir = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask,
                                           appropriateFor: nil, create: true)
      try Data(String(number).utf8).write(to: dir.appendingPathComponent("JournalTrialStep"), options: .atomic)
      return true
    }
    Function("trialStep") { () -> Int in
      Int(ProcessInfo.processInfo.environment["JOURNAL_TRIAL_STEP"] ?? "") ?? -1
    }
    AsyncFunction("inspect") { (phase: String) throws -> String in
      try inspect(phase)
    }
  }
}
