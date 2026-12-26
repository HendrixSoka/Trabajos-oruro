/**
 * Adapta una URL de Cloudinary para visualización optimizada (f_auto,q_auto en imágenes).
 * Módulo puro compatible con navegador y servidor.
 */
export function getCloudinaryDisplayUrl(
  url: string,
  kind: "image" | "audio" = "image"
): string {
  if (kind !== "image") return url;
  if (!url.includes("res.cloudinary.com/") || !url.includes("/image/upload/")) {
    return url;
  }
  if (url.includes("/image/upload/f_auto")) {
    return url;
  }
  return url.replace("/image/upload/", "/image/upload/f_auto,q_auto/");
}
