import crypto from "node:crypto";
export { getCloudinaryDisplayUrl } from "./cloudinary-url";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryConfig() !== null;
}

/**
 * Genera la firma SHA-1 requerida por la API de subida/eliminación de Cloudinary.
 */
export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const serialized = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(`${serialized}${apiSecret}`)
    .digest("hex");
}

export function createCloudinarySignedUpload(params: {
  kind: "image" | "audio";
}): {
  uploadUrl: string;
  resourceType: "image" | "video";
  fields: {
    api_key: string;
    timestamp: string;
    signature: string;
    folder: string;
    public_id: string;
  };
} {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new Error("Cloudinary no está configurado en las variables de entorno.");
  }

  const resourceType = params.kind === "image" ? "image" : "video";
  const folder =
    params.kind === "image" ? "trabajos-oruro/images" : "trabajos-oruro/audios";
  const publicId = crypto.randomUUID();
  const timestamp = Math.floor(Date.now() / 1000);

  const signature = signCloudinaryParams(
    {
      folder,
      public_id: publicId,
      timestamp,
    },
    config.apiSecret
  );

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/${resourceType}/upload`,
    resourceType,
    fields: {
      api_key: config.apiKey,
      timestamp: String(timestamp),
      signature,
      folder,
      public_id: publicId,
    },
  };
}

/**
 * Extrae resourceType y publicId desde una URL pública de Cloudinary.
 */
export function extractCloudinaryAsset(url: string): {
  cloudName: string;
  resourceType: "image" | "video";
  publicId: string;
} | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "res.cloudinary.com") return null;

    // Formato esperado: /<cloud_name>/<resource_type>/upload/[transformaciones/][v123/]<public_id>.<ext>
    const match = parsed.pathname.match(
      /^\/([^/]+)\/(image|video)\/upload\/(?:[^/]+,[^/]+\/)*(?:v\d+\/)?(.+)$/
    );
    if (!match) return null;

    const [, cloudName, resourceType, rawPublicId] = match;
    const publicId = rawPublicId.replace(/\.[^/.]+$/, "");
    if (!publicId) return null;

    return {
      cloudName,
      resourceType: resourceType as "image" | "video",
      publicId,
    };
  } catch {
    return null;
  }
}

export async function deleteCloudinaryAsset(url: string): Promise<boolean> {
  const config = getCloudinaryConfig();
  if (!config) return false;

  const asset = extractCloudinaryAsset(url);
  if (!asset || asset.cloudName !== config.cloudName) {
    return false;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams(
    {
      public_id: asset.publicId,
      timestamp,
    },
    config.apiSecret
  );

  const body = new URLSearchParams({
    public_id: asset.publicId,
    api_key: config.apiKey,
    timestamp: String(timestamp),
    signature,
  });

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/${asset.resourceType}/destroy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    }
  );

  if (!res.ok) return false;
  const json = (await res.json()) as { result?: string };
  return json.result === "ok" || json.result === "not found";
}

export async function deleteCloudinaryAssets(urls: string[]): Promise<void> {
  const unique = Array.from(new Set(urls.filter(Boolean)));
  if (unique.length === 0) return;
  await Promise.allSettled(unique.map((url) => deleteCloudinaryAsset(url)));
}
