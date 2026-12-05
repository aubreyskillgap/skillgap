import UserNotifications

/// Rich push images on iOS.
///
/// The API sends the broadcast image URL in the custom `imageUrl` payload field
/// (top-level, not inside `aps`) plus `mutable-content: 1` via Expo's
/// `mutableContent`. iOS runs this extension before showing the notification,
/// which downloads that URL and attaches it to the notification content. The
/// remote payload itself cannot carry an image.
class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var bestAttemptContent: UNMutableNotificationContent?
  private var downloadTask: URLSessionDownloadTask?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    self.contentHandler = contentHandler
    guard let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
      contentHandler(request.content)
      return
    }
    bestAttemptContent = content

    guard
      let urlString = content.userInfo["imageUrl"] as? String,
      let url = URL(string: urlString),
      url.scheme == "https"
    else {
      finish()
      return
    }

    downloadTask = URLSession.shared.downloadTask(with: url) { [weak self] tempURL, response, error in
      guard let self else { return }
      defer { self.downloadTask = nil }

      if error == nil, let tempURL, let attachment = Self.makeAttachment(from: tempURL, response: response, url: url) {
        content.attachments = [attachment]
      }

      self.finish()
    }
    downloadTask?.resume()
  }

  override func serviceExtensionTimeWillExpire() {
    // ~30s budget elapsed — deliver the text-only (or partially prepared) content.
    finish()
  }

  private func finish() {
    guard let contentHandler, let bestAttemptContent else { return }
    self.contentHandler = nil
    contentHandler(bestAttemptContent)
  }

  private static func makeAttachment(
    from tempURL: URL,
    response: URLResponse?,
    url: URL
  ) -> UNNotificationAttachment? {
    let fileManager = FileManager.default
    let extensionFromURL = url.pathExtension
    let extensionFromMime = mimeExtension(response?.mimeType)
    let pathExtension = extensionFromURL.isEmpty ? (extensionFromMime ?? "jpg") : extensionFromURL

    let destination = fileManager.temporaryDirectory
      .appendingPathComponent(UUID().uuidString)
      .appendingPathExtension(pathExtension)

    do {
      try? fileManager.removeItem(at: destination)
      try fileManager.moveItem(at: tempURL, to: destination)
      return try UNNotificationAttachment(
        identifier: "broadcast-image",
        url: destination,
        options: nil
      )
    } catch {
      return nil
    }
  }

  private static func mimeExtension(_ mimeType: String?) -> String? {
    switch mimeType {
    case "image/jpeg": return "jpg"
    case "image/png": return "png"
    case "image/gif": return "gif"
    case "image/webp": return "webp"
    case "image/heic", "image/heif": return "heic"
    default: return nil
    }
  }
}
