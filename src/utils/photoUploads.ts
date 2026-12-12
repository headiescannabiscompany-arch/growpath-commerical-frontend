import { uploadImage } from "@/api/uploads";
import { API_URL } from "@/api/apiRequest";
import type { JournalRequestSession } from "@/api/journalSession";

function isHarvestFeedPublicationMediaPath(value: string) {
  return /^\/api\/commercial\/feed\/[a-f0-9]{24}\/harvest-media\/[a-f0-9-]+\.jpg(?:\?.*)?$/i.test(
    value
  );
}

export function isPersistedImageUri(uri: string) {
  return (
    /^https?:\/\//i.test(uri) ||
    uri.startsWith("/uploads/") ||
    uri.startsWith("/api/videos/uploads/") ||
    uri.startsWith("/api/evidence-assets/uploads/") ||
    isHarvestFeedPublicationMediaPath(uri)
  );
}

export function resolveImageUri(uri: string | null | undefined) {
  const value = String(uri || "")
    .trim()
    .replace(/\\/g, "/");
  if (!value) return "";
  if (/^(file:|data:|blob:)/i.test(value)) return value;
  if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      const api = API_URL ? new URL(API_URL) : null;
      const pointsAtLocalApi = ["localhost", "127.0.0.1", "0.0.0.0"].includes(
        parsed.hostname
      );
      const isApiUploadPath =
        parsed.pathname.startsWith("/uploads/") ||
        parsed.pathname.startsWith("/api/videos/uploads/") ||
        parsed.pathname.startsWith("/api/evidence-assets/uploads/") ||
        isHarvestFeedPublicationMediaPath(`${parsed.pathname}${parsed.search}`);
      const apiRootHost = api?.hostname.replace(/^api\./i, "");
      const pointsAtFirstPartyWebHost = Boolean(
        apiRootHost &&
        (parsed.hostname === apiRootHost || parsed.hostname.endsWith(`.${apiRootHost}`))
      );
      if (
        api &&
        isApiUploadPath &&
        parsed.origin !== api.origin &&
        (pointsAtLocalApi || pointsAtFirstPartyWebHost)
      ) {
        return `${api.origin}${parsed.pathname}${parsed.search}`;
      }
    } catch {
      return value;
    }
    return value;
  }
  const apiOrigin = String(API_URL || "").replace(/\/+$/, "");
  if (value.startsWith("/uploads/")) return `${apiOrigin}${value}`;
  if (value.startsWith("/api/videos/uploads/")) return `${apiOrigin}${value}`;
  if (value.startsWith("/api/evidence-assets/uploads/")) {
    return `${apiOrigin}${value}`;
  }
  if (isHarvestFeedPublicationMediaPath(value)) return `${apiOrigin}${value}`;
  if (value.startsWith("uploads/")) return `${apiOrigin}/${value}`;
  return value;
}

export type UploadedPhotoMetadata = {
  mimeType?: string | null;
  sizeBytes?: number | null;
  width?: number | null;
  height?: number | null;
};

export async function persistImageUris(
  uris: string[],
  options: {
    prepareForJournal?: boolean;
    journalSession?: JournalRequestSession;
    onUploaded?: (
      sourceUri: string,
      url: string,
      metadata: UploadedPhotoMetadata
    ) => void;
  } = {}
) {
  const persisted: string[] = [];
  for (const uri of uris) {
    if (options.journalSession?.signal.aborted)
      throw new Error("Your journal session changed.");
    if (!uri) continue;
    if (isPersistedImageUri(uri)) {
      persisted.push(uri);
      continue;
    }
    const uploaded = options.journalSession
      ? await uploadImage(uri, {
          prepareForJournal: options.prepareForJournal,
          journalSession: options.journalSession
        })
      : options.prepareForJournal
        ? await uploadImage(uri, { prepareForJournal: true })
        : await uploadImage(uri);
    if (!uploaded?.url) {
      throw new Error("Image upload did not return a URL.");
    }
    persisted.push(uploaded.url);
    options.onUploaded?.(uri, uploaded.url, uploaded.imageMetadata || {});
  }
  return persisted;
}

export async function persistImageUri(uri: string | null | undefined) {
  if (!uri) return null;
  return (await persistImageUris([uri]))[0] || null;
}
