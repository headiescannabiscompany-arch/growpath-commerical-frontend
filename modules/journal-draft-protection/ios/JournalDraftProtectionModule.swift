import ExpoModulesCore
import Foundation
import UIKit

private enum ProtectionError: Error {
  case unavailable
}

private enum DraftBackupPolicy {
  private static let manager = FileManager.default

  private static func excluded(_ url: URL) throws -> Bool {
    // Read from a fresh URL so verification does not reuse cached resource values.
    let fresh = URL(fileURLWithPath: url.path)
    return try fresh.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup == true
  }

  private static func exclude(_ url: URL, directory: Bool) throws {
    let info = try url.resourceValues(forKeys: [.isDirectoryKey, .isRegularFileKey, .isSymbolicLinkKey])
    guard info.isSymbolicLink != true,
          (directory ? info.isDirectory : info.isRegularFile) == true else {
      throw ProtectionError.unavailable
    }
    if try !excluded(url) {
      var target = url
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try target.setResourceValues(values)
    }
    guard try excluded(url) else { throw ProtectionError.unavailable }
  }

  // The directory covers all earlier revisions, including files without a restored index.
  // Do not enumerate, adopt, move or remove them during an upgrade.
  @discardableResult
  static func protectRoot() throws -> URL {
    let docs = try manager.url(for: .documentDirectory, in: .userDomainMask,
                               appropriateFor: nil, create: false)
    let root = docs.appendingPathComponent("journal-photo-drafts", isDirectory: true)
    try manager.createDirectory(at: root, withIntermediateDirectories: true)
    try exclude(root, directory: true)
    return root
  }

  static func prepare() throws {
    try protectRoot()
    // RNCAsyncStorage 2.2.0 calls its own exclusion routine during getItem.
    // Verify it succeeded, without changing backup policy for other app data.
    guard let bundle = Bundle.main.bundleIdentifier else { throw ProtectionError.unavailable }
    let support = try manager.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                  appropriateFor: nil, create: false)
    let index = support.appendingPathComponent(bundle, isDirectory: true)
      .appendingPathComponent("RCTAsyncLocalStorage_V1", isDirectory: true)
    guard try excluded(index) else { throw ProtectionError.unavailable }
  }

  static func protectCopy(_ path: String) throws {
    let root = try protectRoot()
    guard let url = URL(string: path), url.isFileURL, url.host?.isEmpty != false,
          url.query == nil, url.fragment == nil else { throw ProtectionError.unavailable }
    let prefix = root.standardizedFileURL.path + "/"
    let file = url.standardizedFileURL
    guard file.path.hasPrefix(prefix),
          file.resolvingSymlinksInPath().path == root.resolvingSymlinksInPath().path + "/" +
            String(file.path.dropFirst(prefix.count)) else { throw ProtectionError.unavailable }
    let relative = String(file.path.dropFirst(prefix.count))
    let shape = #"^v1/(?:[0-9a-f]{64}/){3}[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/photo-[0-9]+\.[a-z0-9]+$"#
    guard relative.range(of: shape, options: .regularExpression) != nil else {
      throw ProtectionError.unavailable
    }
    try exclude(file, directory: false)
  }
}

public final class JournalDraftLaunch: ExpoAppDelegateSubscriber {
  @MainActor
  public func subscriberDidRegister() {
    // Retry and require successful readback when the draft store is accessed.
    try? DraftBackupPolicy.protectRoot()
  }
}

public final class JournalDraftProtectionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("JournalDraftProtection")

    AsyncFunction("prepare") { () throws -> Bool in
      try DraftBackupPolicy.prepare()
      return true
    }

    AsyncFunction("protectCopy") { (uri: String) throws -> Bool in
      try DraftBackupPolicy.protectCopy(uri)
      return true
    }
  }
}
