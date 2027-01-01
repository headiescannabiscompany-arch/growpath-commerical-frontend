import UIKit
import CryptoKit
import PDFKit

@objc(TrialReceiver)
final class TrialReceiver: UIViewController {
  private let done = UIButton(type: .system)
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    done.setTitle("Reading file", for: .normal)
    done.isEnabled = false
    done.addTarget(self, action: #selector(finish), for: .touchUpInside)
    done.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(done)
    NSLayoutConstraint.activate([done.centerXAnchor.constraint(equalTo: view.centerXAnchor),
                                done.centerYAnchor.constraint(equalTo: view.centerYAnchor)])
    guard let items = extensionContext?.inputItems as? [NSExtensionItem],
          items.count == 1, let providers = items.first?.attachments,
          providers.count == 1, let file = providers.first,
          let type = file.registeredTypeIdentifiers.first else {
      done.setTitle("Unexpected attachment or type", for: .normal)
      return
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
      file.loadFileRepresentation(forTypeIdentifier: type) { [weak self] url, error in
        guard error == nil, let url = url, let data = try? Data(contentsOf: url) else {
          DispatchQueue.main.async { self?.done.setTitle("Receiver could not read file", for: .normal) }
          return
        }
        let digest = SHA256.hash(data: data).map({ String(format: "%02x", $0) }).joined()
        DispatchQueue.main.async {
          if data.count == 28548 && digest == "627d3f09990e0141257d96d13c43a59c9fa90f3650e10ebc3f90df2cb75e101f" {
            let text = (PDFDocument(data: data)?.string ?? "").filter { !$0.isWhitespace }
            guard text.contains("Journaldate:2027-01-01"),
                  text.contains("Localtimestamp:Dec31,2026,19:00:00EST"),
                  text.components(separatedBy: "Journaldate:").count == 2 else {
              self?.done.setTitle("PDF dates did not match", for: .normal)
              return
            }
          } else if data.count == 46 && digest == "81042ea0629e0cd099e94e5633a8b2187e05955f313996bfbe4959b8d6a6b126" {
            guard String(data: data, encoding: .utf8)?.contains("2026-12-30") == true else { return }
          } else {
            self?.done.setTitle("Bytes did not match", for: .normal)
            return
          }
          self?.done.setTitle("Verified \(data.count) bytes", for: .normal)
          self?.done.isEnabled = true
        }
      }
    }
  }
  @objc private func finish() {
    extensionContext?.completeRequest(returningItems: nil)
  }
}
