import { afterEach, describe, expect, it } from "vitest";
import {
  createCloudinarySignedUpload,
  extractCloudinaryAsset,
  getCloudinaryDisplayUrl,
  isCloudinaryConfigured,
  signCloudinaryParams,
} from "@/lib/cloudinary";

describe("Integración Cloudinary (firma, visualización y extracción)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("detecta configuración y genera subida firmada sin exponer api_secret", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "123456789012345";
    process.env.CLOUDINARY_API_SECRET = "mi_secreto_test";

    expect(isCloudinaryConfigured()).toBe(true);

    const imgUpload = createCloudinarySignedUpload({ kind: "image" });
    expect(imgUpload.uploadUrl).toBe(
      "https://api.cloudinary.com/v1_1/demo-cloud/image/upload"
    );
    expect(imgUpload.fields.folder).toBe("trabajos-oruro/images");
    expect(imgUpload.fields.api_key).toBe("123456789012345");
    expect("api_secret" in imgUpload.fields).toBe(false);

    const expectedSig = signCloudinaryParams(
      {
        folder: imgUpload.fields.folder,
        public_id: imgUpload.fields.public_id,
        timestamp: imgUpload.fields.timestamp,
      },
      "mi_secreto_test"
    );
    expect(imgUpload.fields.signature).toBe(expectedSig);

    const audioUpload = createCloudinarySignedUpload({ kind: "audio" });
    expect(audioUpload.uploadUrl).toBe(
      "https://api.cloudinary.com/v1_1/demo-cloud/video/upload"
    );
    expect(audioUpload.fields.folder).toBe("trabajos-oruro/audios");
  });

  it("optimiza URLs de imágenes y extrae public_id para eliminación", () => {
    const rawUrl =
      "https://res.cloudinary.com/demo-cloud/image/upload/v1733770000/trabajos-oruro/images/abc-123.webp";
    const optimized = getCloudinaryDisplayUrl(rawUrl, "image");
    expect(optimized).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto/v1733770000/trabajos-oruro/images/abc-123.webp"
    );

    const parsed = extractCloudinaryAsset(optimized);
    expect(parsed).toEqual({
      cloudName: "demo-cloud",
      resourceType: "image",
      publicId: "trabajos-oruro/images/abc-123",
    });

    const audioParsed = extractCloudinaryAsset(
      "https://res.cloudinary.com/demo-cloud/video/upload/v1733770000/trabajos-oruro/audios/nota.mp3"
    );
    expect(audioParsed).toEqual({
      cloudName: "demo-cloud",
      resourceType: "video",
      publicId: "trabajos-oruro/audios/nota",
    });
  });
});
