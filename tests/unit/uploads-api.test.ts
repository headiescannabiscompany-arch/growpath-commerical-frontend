const mockApiRequest = jest.fn();
const mockUploadBinaryToSignedUrl = jest.fn();
const mockPrepareEvidenceImageForUpload = jest.fn();
const mockPrepareNativeEvidenceImageForUpload = jest.fn();
const mockDiscardPreparedNativeEvidenceImage = jest.fn();
const mockUriToBlob = jest.fn();
const mockGetToken = jest.fn();

jest.mock("@/auth/tokenStore", () => ({
  getToken: (...args: any[]) => mockGetToken(...args)
}));

jest.mock("@/api/apiRequest", () => ({
  API_URL: "https://api.growpath.test",
  apiRequest: (...args: any[]) => mockApiRequest(...args),
  uploadBinaryToSignedUrl: (...args: any[]) => mockUploadBinaryToSignedUrl(...args)
}));

jest.mock("@/api/uriToBlob", () => ({
  uriToBlob: (...args: any[]) => mockUriToBlob(...args)
}));

jest.mock("@/utils/evidenceImageUpload", () => ({
  prepareEvidenceImageForUpload: (...args: any[]) =>
    mockPrepareEvidenceImageForUpload(...args),
  prepareNativeEvidenceImageForUpload: (...args: any[]) =>
    mockPrepareNativeEvidenceImageForUpload(...args),
  discardPreparedNativeEvidenceImage: (...args: any[]) =>
    mockDiscardPreparedNativeEvidenceImage(...args)
}));

describe("uploads API", () => {
  const platform = require("react-native").Platform;
  const originalPlatformOs = platform.OS;

  beforeEach(() => {
    jest.resetAllMocks();
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: originalPlatformOs
    });
    mockApiRequest.mockResolvedValue({ url: "/uploads/lesson.pdf" });
  });

  afterAll(() => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: originalPlatformOs
    });
  });

  it("prepares a large web journal photo before multipart upload and returns honest metadata", async () => {
    Object.defineProperty(platform, "OS", { configurable: true, value: "web" });
    const { uploadImage } = require("@/api/uploads");
    const original = new Blob([new Uint8Array(12 * 1024 * 1024)], { type: "image/jpeg" });
    const preparedBlob = new Blob([new Uint8Array(2 * 1024 * 1024)], {
      type: "image/jpeg"
    });
    mockUriToBlob.mockResolvedValue(original);
    mockPrepareEvidenceImageForUpload.mockResolvedValue({
      blob: preparedBlob,
      fileName: "phone.jpg",
      mimeType: "image/jpeg",
      uploadBytes: preparedBlob.size,
      optimized: true
    });
    const append = jest.spyOn(FormData.prototype, "append");
    try {
      const result = await uploadImage("blob:phone", { prepareForJournal: true });
      expect(mockPrepareEvidenceImageForUpload).toHaveBeenCalledWith(
        original,
        "blob:phone"
      );
      expect(append).toHaveBeenCalledWith("image", preparedBlob, "phone.jpg");
      expect(result.imageMetadata).toEqual({
        mimeType: "image/jpeg",
        sizeBytes: preparedBlob.size,
        width: null,
        height: null
      });
      expect(mockApiRequest).toHaveBeenCalledWith("/api/uploads/image", {
        method: "POST",
        body: expect.any(FormData)
      });
    } finally {
      append.mockRestore();
    }
  });

  it("does not send an unprepared oversized journal photo when preparation fails", async () => {
    Object.defineProperty(platform, "OS", { configurable: true, value: "web" });
    const { uploadImage } = require("@/api/uploads");
    mockUriToBlob.mockResolvedValue({ size: 12000000 });
    mockPrepareEvidenceImageForUpload.mockRejectedValue(
      new Error("Photo cannot be prepared")
    );
    await expect(uploadImage("blob:phone", { prepareForJournal: true })).rejects.toThrow(
      "Photo cannot be prepared"
    );
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "cleans only the temporary native journal JPEG (request fails: %s)",
    async (fails) => {
      Object.defineProperty(platform, "OS", { configurable: true, value: "ios" });
      const { uploadImage } = require("@/api/uploads");
      mockPrepareNativeEvidenceImageForUpload.mockResolvedValue({
        uri: "file:///cache/prepared.jpg",
        fileName: "phone.jpg",
        mimeType: "image/jpeg",
        uploadBytes: 2000000,
        optimized: true
      });
      if (fails) mockApiRequest.mockRejectedValue(new Error("Offline"));
      const request = uploadImage("file:///photos/phone.HEIC", {
        prepareForJournal: true
      });
      if (fails) await expect(request).rejects.toThrow("Offline");
      else
        await expect(request).resolves.toMatchObject({
          imageMetadata: { sizeBytes: 2000000 }
        });
      expect(mockDiscardPreparedNativeEvidenceImage).toHaveBeenCalledTimes(1);
      expect(mockDiscardPreparedNativeEvidenceImage).toHaveBeenCalledWith(
        "file:///cache/prepared.jpg"
      );
    }
  );

  it("never sends a prepared journal photo with the next account’s token", async () => {
    Object.defineProperty(platform, "OS", { configurable: true, value: "ios" });
    const { uploadImage } = require("@/api/uploads");
    const controller = new AbortController();
    let completePreparation!: (result: object) => void;
    let notifyPreparing!: () => void;
    const preparing = new Promise<void>((resolve) => { notifyPreparing = resolve; });
    mockGetToken.mockResolvedValue("owner-token");
    mockPrepareNativeEvidenceImageForUpload.mockImplementation(() => {
      notifyPreparing();
      return new Promise((resolve) => { completePreparation = resolve; });
    });

    const request = uploadImage("file:///documents/owned-photo.jpg", {
      prepareForJournal: true,
      journalSession: { bearer: "owner-token", signal: controller.signal }
    });
    await preparing;
    mockGetToken.mockResolvedValue("replacement-token");
    const refused = expect(request).rejects.toThrow("Your journal session changed.");
    completePreparation({
      uri: "file:///cache/prepared.jpg",
      fileName: "prepared.jpg",
      mimeType: "image/jpeg",
      uploadBytes: 2000000,
      optimized: true
    });
    await refused;
    expect(mockApiRequest).not.toHaveBeenCalled();
    expect(mockDiscardPreparedNativeEvidenceImage).toHaveBeenCalledWith(
      "file:///cache/prepared.jpg"
    );
  });

  it("sends a confirmed journal photo only with its explicit bearer and abort signal", async () => {
    Object.defineProperty(platform, "OS", { configurable: true, value: "ios" });
    const { uploadImage } = require("@/api/uploads");
    const { signal } = new AbortController();
    mockGetToken.mockResolvedValue("owner-token");
    mockPrepareNativeEvidenceImageForUpload.mockResolvedValue({
      uri: "file:///documents/owned-photo.jpg",
      fileName: "owned-photo.jpg",
      mimeType: "image/jpeg",
      uploadBytes: 2000000,
      optimized: false
    });
    await expect(uploadImage("file:///documents/owned-photo.jpg", {
      prepareForJournal: true,
      journalSession: { bearer: "owner-token", signal }
    })).resolves.toMatchObject({ url: "/uploads/lesson.pdf" });
    expect(mockApiRequest).toHaveBeenCalledWith("/api/uploads/image", {
      method: "POST",
      body: expect.any(FormData),
      headers: { Authorization: "Bearer owner-token" },
      auth: false,
      signal,
      invalidateOn401: false
    });
  });

  it("leaves non-journal image upload behavior unchanged", async () => {
    Object.defineProperty(platform, "OS", { configurable: true, value: "web" });
    const { uploadImage } = require("@/api/uploads");
    mockUriToBlob.mockResolvedValue(
      new Blob([new Uint8Array(100)], { type: "image/jpeg" })
    );
    await uploadImage("blob:original");
    expect(mockPrepareEvidenceImageForUpload).not.toHaveBeenCalled();
    expect(mockPrepareNativeEvidenceImageForUpload).not.toHaveBeenCalled();
  });

  it("never deletes an unchanged native journal original", async () => {
    Object.defineProperty(platform, "OS", { configurable: true, value: "ios" });
    const { uploadImage } = require("@/api/uploads");
    mockPrepareNativeEvidenceImageForUpload.mockResolvedValue({
      uri: "file:///phone.jpg",
      fileName: "phone.jpg",
      mimeType: "image/jpeg",
      uploadBytes: 1000000,
      optimized: false
    });
    await uploadImage("file:///phone.jpg", { prepareForJournal: true });
    expect(mockDiscardPreparedNativeEvidenceImage).not.toHaveBeenCalled();
  });

  it("uploads a Marketplace file privately and returns only a stable asset binding", async () => {
    const { uploadMarketplaceFile } = require("@/api/uploads");
    const signal = new AbortController().signal;
    mockApiRequest.mockResolvedValue({
      assetId: "507f191e810c19729de86001",
      deliveryType: "protected_asset",
      filename: "offer.pdf",
      mimeType: "application/pdf",
      bytes: 20,
      url: "must-not-retain"
    });
    const result = await uploadMarketplaceFile(
      { uri: "file:///offer.pdf", name: "offer.pdf" },
      { signal }
    );
    expect(mockApiRequest).toHaveBeenCalledWith("/api/uploads/marketplace-file", {
      method: "POST",
      body: expect.any(FormData),
      auth: true,
      signal
    });
    expect(result.assetId).toBe("507f191e810c19729de86001");
    expect(result).not.toHaveProperty("url");
    expect(result).not.toHaveProperty("fileUrl");
  });

  it.each(["source.html", "source.svg", "source.mp4", "source.zip", "source.docx"])(
    "rejects unsupported Marketplace %s before upload",
    async (name) => {
      const { uploadMarketplaceFile } = require("@/api/uploads");
      await expect(
        uploadMarketplaceFile({ uri: `file:///${name}`, name })
      ).rejects.toThrow(/Choose a PDF/);
      expect(mockApiRequest).not.toHaveBeenCalled();
    }
  );

  it("rejects oversized, canceled, and public-URL-only Marketplace uploads", async () => {
    const { uploadMarketplaceFile } = require("@/api/uploads");
    const input = { uri: "file:///offer.pdf", name: "offer.pdf" };
    await expect(
      uploadMarketplaceFile({ ...input, size: 10 * 1024 * 1024 + 1 })
    ).rejects.toThrow(/10 MB/);
    const controller = new AbortController();
    controller.abort();
    await expect(
      uploadMarketplaceFile(input, { signal: controller.signal })
    ).rejects.toThrow(/canceled/);
    expect(mockApiRequest).not.toHaveBeenCalled();
    await expect(uploadMarketplaceFile(input)).rejects.toThrow(/could not be verified/);
  });

  it("uploads course media to the course media endpoint", async () => {
    const { uploadCourseMedia } = require("@/api/uploads");

    const result = await uploadCourseMedia(
      {
        uri: "file:///tmp/lesson.pdf",
        name: "lesson.pdf",
        mimeType: "application/pdf"
      },
      {
        purpose: "video",
        workspaceType: "facility",
        workspaceId: "facility-1"
      }
    );

    expect(mockApiRequest).toHaveBeenCalledWith("/api/uploads/course-media", {
      method: "POST",
      params: {
        workspaceType: "facility",
        workspaceId: "facility-1"
      },
      body: expect.any(FormData)
    });
    const formData = mockApiRequest.mock.calls[0][1].body;
    const parts = formData?._parts || Array.from(formData?.entries?.() || []);
    expect(parts).toEqual(
      expect.arrayContaining([
        ["purpose", "video"],
        ["workspaceType", "facility"],
        ["workspaceId", "facility-1"]
      ])
    );
    expect(result).toEqual({ url: "/uploads/lesson.pdf" });
  });

  it("exchanges a protected course-media URL before opening a new browser tab", async () => {
    const { Linking } = require("react-native");
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    mockApiRequest.mockResolvedValue({
      url: "/api/course-media/64f000000000000000000001/file?access=signed-token"
    });
    const { openCourseMedia } = require("@/api/uploads");

    await openCourseMedia("/api/course-media/64f000000000000000000001/file");

    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/course-media/64f000000000000000000001/access",
      { invalidateOn401: false }
    );
    expect(openUrl).toHaveBeenCalledWith(
      "https://api.growpath.test/api/course-media/64f000000000000000000001/file?access=signed-token"
    );
    openUrl.mockRestore();
  });

  it("releases an abandoned Facility course-media asset through its protected lifecycle", async () => {
    mockApiRequest.mockResolvedValue({
      success: true,
      assetId: "asset/course 1",
      cleanupStatus: "released"
    });
    const { deleteCourseMediaAsset } = require("@/api/uploads");

    await expect(deleteCourseMediaAsset("asset/course 1")).resolves.toMatchObject({
      cleanupStatus: "released"
    });
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/course-media/asset%2Fcourse%201/abandon",
      { method: "DELETE" }
    );
  });

  it("uploads an SOP document to the selected Facility endpoint", async () => {
    mockApiRequest.mockResolvedValue({
      success: true,
      asset: {
        assetId: "asset-1",
        url: "/uploads/room-opening.pdf",
        filename: "room-opening.pdf",
        mimeType: "application/pdf",
        bytes: 1024
      }
    });
    const { uploadSopDocument } = require("@/api/uploads");

    const result = await uploadSopDocument("facility-1", {
      uri: "file:///tmp/room-opening.pdf",
      name: "room-opening.pdf",
      mimeType: "application/pdf"
    });

    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/facilities/facility-1/sop-documents",
      {
        method: "POST",
        body: expect.any(FormData)
      }
    );
    expect(result).toEqual(
      expect.objectContaining({
        assetId: "asset-1",
        filename: "room-opening.pdf"
      })
    );
  });

  it("uploads a prepared evidence photo through protected storage", async () => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: "web"
    });
    const originalBlob = new Blob(["original photo"], { type: "image/heic" });
    const preparedBlob = new Blob(["prepared jpeg"], { type: "image/jpeg" });
    const signal = new AbortController().signal;
    mockUriToBlob.mockResolvedValue(originalBlob);
    mockPrepareEvidenceImageForUpload.mockResolvedValue({
      blob: preparedBlob,
      fileName: "roadside-plant.jpg",
      mimeType: "image/jpeg",
      originalBytes: 7 * 1024 * 1024,
      uploadBytes: 4 * 1024 * 1024,
      optimized: true
    });
    mockApiRequest
      .mockResolvedValueOnce({
        assetId: "asset-photo-1",
        uploadStatus: "pending",
        upload: {
          strategy: "multipart",
          partSizeBytes: 4 * 1024 * 1024,
          totalParts: 1,
          parts: [
            {
              partNumber: 1,
              url: "https://r2.example/evidence-photo",
              expiresInSeconds: 900
            }
          ]
        }
      })
      .mockResolvedValueOnce({
        assetId: "asset-photo-1",
        uploadStatus: "active",
        url: "/api/evidence-assets/uploads/asset-photo-1/object",
        bytes: 4 * 1024 * 1024,
        mimeType: "image/jpeg"
      });
    mockUploadBinaryToSignedUrl.mockResolvedValue({
      status: 200,
      etag: '"photo-part-1"'
    });
    const { uploadEvidenceMedia } = require("@/api/uploads");
    const progress = jest.fn();

    const result = await uploadEvidenceMedia({
      uri: "blob:roadside-plant",
      name: "roadside-plant.heic",
      mimeType: "image/heic",
      signal,
      clientUploadKey: "plant-id-photo-local-1",
      workspaceType: "facility",
      workspaceId: "facility-1",
      facilityId: "facility-1",
      onProgress: progress
    });

    expect(mockUriToBlob).toHaveBeenCalledWith("blob:roadside-plant", {
      signal,
      timeoutMs: 30000
    });
    expect(mockPrepareEvidenceImageForUpload).toHaveBeenCalledWith(
      originalBlob,
      "roadside-plant.heic",
      { signal }
    );
    expect(mockApiRequest).toHaveBeenNthCalledWith(
      1,
      "/api/evidence-assets/uploads/initiate",
      {
        method: "POST",
        signal,
        timeoutMs: 45000,
        body: {
          clientUploadKey: "plant-id-photo-local-1",
          workspaceType: "facility",
          workspaceId: "facility-1",
          facilityId: "facility-1",
          fileName: "roadside-plant.jpg",
          mimeType: "image/jpeg",
          bytes: 4 * 1024 * 1024
        }
      }
    );
    expect(mockUploadBinaryToSignedUrl).toHaveBeenCalledWith({
      url: "https://r2.example/evidence-photo",
      uri: undefined,
      body: preparedBlob,
      mimeType: "image/jpeg",
      signal,
      onProgress: progress
    });
    expect(mockApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/evidence-assets/uploads/asset-photo-1/complete",
      {
        method: "POST",
        signal,
        timeoutMs: 45000,
        body: {
          clientUploadKey: "plant-id-photo-local-1",
          workspaceType: "facility",
          workspaceId: "facility-1",
          facilityId: "facility-1",
          parts: [{ partNumber: 1, etag: '"photo-part-1"' }]
        }
      }
    );
    expect(result).toEqual({
      assetId: "asset-photo-1",
      uploadStatus: "active",
      url: "/api/evidence-assets/uploads/asset-photo-1/object",
      mimeType: "image/jpeg",
      fileName: "roadside-plant.jpg",
      bytes: 4 * 1024 * 1024,
      originalBytes: 7 * 1024 * 1024,
      optimized: true
    });
  });

  it("reuses an already active protected evidence photo without uploading again", async () => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: "web"
    });
    const photoBlob = new Blob(["prepared photo"], { type: "image/jpeg" });
    const signal = new AbortController().signal;
    mockPrepareEvidenceImageForUpload.mockResolvedValue({
      blob: photoBlob,
      fileName: "existing-photo.jpg",
      mimeType: "image/jpeg",
      originalBytes: photoBlob.size,
      uploadBytes: photoBlob.size,
      optimized: false
    });
    mockApiRequest.mockResolvedValue({
      assetId: "asset-existing",
      uploadStatus: "active",
      url: "/api/evidence-assets/uploads/asset-existing/object",
      bytes: photoBlob.size,
      mimeType: "image/jpeg"
    });
    const { uploadEvidenceMedia } = require("@/api/uploads");

    await expect(
      uploadEvidenceMedia({
        uri: "blob:existing-photo",
        file: photoBlob,
        name: "existing-photo.jpg",
        mimeType: "image/jpeg",
        signal,
        clientUploadKey: "plant-id-photo-local-existing",
        workspaceType: "commercial",
        workspaceId: "commercial-1"
      })
    ).resolves.toMatchObject({
      assetId: "asset-existing",
      uploadStatus: "active",
      url: "/api/evidence-assets/uploads/asset-existing/object"
    });

    expect(mockApiRequest).toHaveBeenCalledTimes(1);
    expect(mockApiRequest).toHaveBeenCalledWith("/api/evidence-assets/uploads/initiate", {
      method: "POST",
      signal,
      timeoutMs: 45000,
      body: {
        clientUploadKey: "plant-id-photo-local-existing",
        workspaceType: "commercial",
        workspaceId: "commercial-1",
        facilityId: undefined,
        fileName: "existing-photo.jpg",
        mimeType: "image/jpeg",
        bytes: photoBlob.size
      }
    });
    expect(mockUploadBinaryToSignedUrl).not.toHaveBeenCalled();
  });

  it.each(["web", "ios"])(
    "passes the explicit metadata-stripping option through the %s protected-photo path",
    async (os) => {
      Object.defineProperty(platform, "OS", { configurable: true, value: os });
      const original = new Blob(["original"], { type: "image/jpeg" });
      const prepared = {
        blob: new Blob(["clean"], { type: "image/jpeg" }),
        uri: "file:///cache/clean.jpg",
        fileName: "clean.jpg",
        mimeType: "image/jpeg",
        uploadBytes: 5,
        optimized: true
      };
      mockPrepareEvidenceImageForUpload.mockResolvedValue(prepared);
      mockPrepareNativeEvidenceImageForUpload.mockResolvedValue(prepared);
      mockApiRequest.mockResolvedValue({
        assetId: "feedback-photo",
        uploadStatus: "active",
        url: "/api/evidence-assets/uploads/feedback-photo/object"
      });
      const { uploadEvidenceMedia } = require("@/api/uploads");
      await uploadEvidenceMedia({
        uri: "file:///source.jpg",
        file: original,
        mimeType: "image/jpeg",
        clientUploadKey: "feedback-photo-key",
        forceStripMetadata: true
      });
      const prepare =
        os === "web"
          ? mockPrepareEvidenceImageForUpload
          : mockPrepareNativeEvidenceImageForUpload;
      expect(prepare.mock.calls[0].at(-1)).toEqual({
        signal: undefined,
        forceStripMetadata: true
      });
    }
  );

  it("finishes an older single-strategy photo reservation without inventing an ETag", async () => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: "web"
    });
    const photoBlob = new Blob(["prepared photo"], { type: "image/jpeg" });
    mockPrepareEvidenceImageForUpload.mockResolvedValue({
      blob: photoBlob,
      fileName: "legacy-photo.jpg",
      mimeType: "image/jpeg",
      originalBytes: photoBlob.size,
      uploadBytes: photoBlob.size,
      optimized: false
    });
    mockApiRequest
      .mockResolvedValueOnce({
        assetId: "asset-legacy-single",
        uploadStatus: "pending",
        upload: { strategy: "single", url: "https://r2.example/legacy-photo" }
      })
      .mockResolvedValueOnce({
        assetId: "asset-legacy-single",
        uploadStatus: "active",
        url: "/api/evidence-assets/uploads/asset-legacy-single/object",
        bytes: photoBlob.size,
        mimeType: "image/jpeg"
      });
    mockUploadBinaryToSignedUrl.mockResolvedValue({ status: 200, etag: "" });
    const { uploadEvidenceMedia } = require("@/api/uploads");

    await uploadEvidenceMedia({
      uri: "blob:legacy-photo",
      file: photoBlob,
      name: "legacy-photo.jpg",
      mimeType: "image/jpeg",
      clientUploadKey: "legacy-photo-key",
      workspaceType: "personal"
    });

    expect(mockApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/evidence-assets/uploads/asset-legacy-single/complete",
      expect.objectContaining({
        body: expect.objectContaining({
          clientUploadKey: "legacy-photo-key",
          workspaceType: "personal",
          parts: []
        })
      })
    );
  });

  it("uploads the prepared native JPEG URI and removes only its cache copy", async () => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: "ios"
    });
    const signal = new AbortController().signal;
    mockPrepareNativeEvidenceImageForUpload.mockResolvedValue({
      uri: "file:///cache/native-field-photo.jpg",
      fileName: "native-field-photo.jpg",
      mimeType: "image/jpeg",
      originalBytes: 8 * 1024 * 1024,
      uploadBytes: 4 * 1024 * 1024,
      optimized: true
    });
    mockApiRequest
      .mockResolvedValueOnce({
        assetId: "asset-native-photo",
        uploadStatus: "pending",
        upload: {
          strategy: "multipart",
          partSizeBytes: 4 * 1024 * 1024,
          totalParts: 1,
          parts: [
            {
              partNumber: 1,
              url: "https://r2.example/native-photo",
              expiresInSeconds: 900
            }
          ]
        }
      })
      .mockResolvedValueOnce({
        assetId: "asset-native-photo",
        uploadStatus: "active",
        url: "/api/evidence-assets/uploads/asset-native-photo/object",
        bytes: 4 * 1024 * 1024,
        mimeType: "image/jpeg"
      });
    mockUploadBinaryToSignedUrl.mockResolvedValue({
      status: 200,
      etag: '"native-photo-part-1"'
    });
    const { uploadEvidenceMedia } = require("@/api/uploads");

    await uploadEvidenceMedia({
      uri: "file:///DCIM/native-field-photo.HEIC",
      name: "native-field-photo.HEIC",
      mimeType: "image/heic",
      fileSizeBytes: 8 * 1024 * 1024,
      width: 6000,
      height: 4000,
      signal,
      clientUploadKey: "native-photo-key",
      workspaceType: "personal"
    });

    expect(mockPrepareNativeEvidenceImageForUpload).toHaveBeenCalledWith(
      {
        uri: "file:///DCIM/native-field-photo.HEIC",
        fileName: "native-field-photo.HEIC",
        mimeType: "image/heic",
        fileSizeBytes: 8 * 1024 * 1024,
        width: 6000,
        height: 4000
      },
      { signal }
    );
    expect(mockUploadBinaryToSignedUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        uri: "file:///cache/native-field-photo.jpg",
        mimeType: "image/jpeg",
        body: undefined,
        signal
      })
    );
    expect(mockDiscardPreparedNativeEvidenceImage).toHaveBeenCalledWith(
      "file:///cache/native-field-photo.jpg"
    );
    expect(mockApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/evidence-assets/uploads/asset-native-photo/complete",
      {
        method: "POST",
        signal,
        timeoutMs: 45000,
        body: {
          clientUploadKey: "native-photo-key",
          workspaceType: "personal",
          workspaceId: undefined,
          facilityId: undefined,
          parts: [{ partNumber: 1, etag: '"native-photo-part-1"' }]
        }
      }
    );
  });

  it("does not complete a multipart photo when storage omits its ETag", async () => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: "web"
    });
    const photoBlob = new Blob(["prepared photo"], { type: "image/jpeg" });
    mockPrepareEvidenceImageForUpload.mockResolvedValue({
      blob: photoBlob,
      fileName: "plant.jpg",
      mimeType: "image/jpeg",
      originalBytes: photoBlob.size,
      uploadBytes: photoBlob.size,
      optimized: false
    });
    mockApiRequest.mockResolvedValueOnce({
      assetId: "asset-missing-etag",
      uploadStatus: "pending",
      upload: {
        strategy: "multipart",
        partSizeBytes: photoBlob.size,
        totalParts: 1,
        parts: [{ partNumber: 1, url: "https://r2.example/missing-etag" }]
      }
    });
    mockUploadBinaryToSignedUrl.mockResolvedValue({ status: 200, etag: "" });
    const { uploadEvidenceMedia } = require("@/api/uploads");

    await expect(
      uploadEvidenceMedia({
        uri: "blob:plant",
        file: photoBlob,
        name: "plant.jpg",
        mimeType: "image/jpeg",
        clientUploadKey: "photo-missing-etag",
        workspaceType: "personal"
      })
    ).rejects.toThrow(
      "Protected storage did not confirm the photo upload. Check R2 CORS ETag exposure."
    );
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });

  it("requires a stable client upload key before creating protected photo storage", async () => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: "web"
    });
    const photoBlob = new Blob(["photo"], { type: "image/jpeg" });
    mockPrepareEvidenceImageForUpload.mockResolvedValue({
      blob: photoBlob,
      fileName: "plant.jpg",
      mimeType: "image/jpeg",
      originalBytes: photoBlob.size,
      uploadBytes: photoBlob.size,
      optimized: false
    });
    const { uploadEvidenceMedia } = require("@/api/uploads");

    await expect(
      uploadEvidenceMedia({
        uri: "blob:plant",
        file: photoBlob,
        name: "plant.jpg",
        mimeType: "image/jpeg"
      })
    ).rejects.toThrow("A stable evidence upload key is required.");
    expect(mockApiRequest).not.toHaveBeenCalled();
    expect(mockUploadBinaryToSignedUrl).not.toHaveBeenCalled();
  });

  it("deletes an incomplete protected evidence photo in its workspace", async () => {
    mockApiRequest.mockResolvedValue({ deleted: true });
    const { abortEvidenceUpload } = require("@/api/uploads");

    await expect(
      abortEvidenceUpload("asset/photo 1", {
        workspaceType: "facility",
        workspaceId: "facility-1",
        facilityId: "facility-1"
      })
    ).resolves.toEqual({ deleted: true });
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/evidence-assets/uploads/asset%2Fphoto%201/object",
      {
        method: "DELETE",
        timeoutMs: 45000,
        params: {
          workspaceType: "facility",
          workspaceId: "facility-1",
          facilityId: "facility-1"
        }
      }
    );
  });

  it("does not call the protected delete endpoint without an asset id", async () => {
    const { abortEvidenceUpload } = require("@/api/uploads");

    await expect(abortEvidenceUpload(null)).resolves.toBeNull();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it("rejects videos so they cannot bypass the protected video workflow", async () => {
    Object.defineProperty(platform, "OS", {
      configurable: true,
      value: "web"
    });
    const signal = new AbortController().signal;
    const { uploadEvidenceMedia } = require("@/api/uploads");

    await expect(
      uploadEvidenceMedia({
        uri: "blob:plant-walk",
        name: "plant-walk.mp4",
        mimeType: "video/mp4",
        signal
      })
    ).rejects.toThrow(
      "Evidence videos must use GrowPath's protected video upload workflow."
    );

    expect(mockUriToBlob).not.toHaveBeenCalled();
    expect(mockPrepareEvidenceImageForUpload).not.toHaveBeenCalled();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });
});

describe("uriToBlob terminal file reads", () => {
  const originalXmlHttpRequest = global.XMLHttpRequest;
  let xhr: {
    open: jest.Mock;
    send: jest.Mock;
    abort: jest.Mock;
    responseType: XMLHttpRequestResponseType;
    timeout: number;
    status: number;
    response: Blob | null;
    onload: null | (() => void);
    onerror: null | (() => void);
    onabort: null | (() => void);
    ontimeout: null | (() => void);
  };

  beforeEach(() => {
    xhr = {
      open: jest.fn(),
      send: jest.fn(),
      abort: jest.fn(() => xhr.onabort?.()),
      responseType: "",
      timeout: 0,
      status: 0,
      response: null,
      onload: null,
      onerror: null,
      onabort: null,
      ontimeout: null
    };
    Object.defineProperty(global, "XMLHttpRequest", {
      configurable: true,
      writable: true,
      value: jest.fn(() => xhr)
    });
  });

  afterAll(() => {
    Object.defineProperty(global, "XMLHttpRequest", {
      configurable: true,
      writable: true,
      value: originalXmlHttpRequest
    });
  });

  it("terminates a stalled local file read with a timeout error", async () => {
    const { uriToBlob } = jest.requireActual("@/api/uriToBlob");

    const read = uriToBlob("blob:slow-photo", { timeoutMs: 30000 });
    const rejection = expect(read).rejects.toMatchObject({
      code: "TIMEOUT",
      message: "Reading the selected file timed out."
    });

    expect(xhr.timeout).toBe(30000);
    xhr.ontimeout?.();
    await rejection;
  });

  it("cancels an in-progress local file read with the caller signal", async () => {
    const { uriToBlob } = jest.requireActual("@/api/uriToBlob");
    const controller = new AbortController();

    const read = uriToBlob("blob:canceled-photo", {
      signal: controller.signal,
      timeoutMs: 30000
    });
    const rejection = expect(read).rejects.toMatchObject({
      code: "ABORTED",
      message: "The file read was canceled."
    });

    controller.abort();
    expect(xhr.abort).toHaveBeenCalledTimes(1);
    await rejection;
  });
});
