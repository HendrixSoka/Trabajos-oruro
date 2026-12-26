"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser, EyeOff, ImagePlus, Mic, Trash2, Upload } from "lucide-react";
import { getCloudinaryDisplayUrl } from "@/lib/cloudinary-url";
import { MAX_AUDIO_BYTES, MAX_IMAGE_BYTES } from "@/lib/validators";

interface RedactBox {
  x: number;
  y: number;
  w: number;
  h: number;
  style: "black" | "pixelate";
}

interface MediaUploaderProps {
  images: string[];
  onImagesChange: (urls: string[]) => void;
  maxImages?: number;
  audios?: string[];
  onAudiosChange?: (urls: string[]) => void;
  maxAudios?: number;
  allowAudio?: boolean;
  title?: string;
  description?: string;
  imageAltPrefix?: string;
  fileNamePrefix?: string;
}

export function MediaUploader({
  images,
  onImagesChange,
  maxImages = 5,
  audios = [],
  onAudiosChange,
  maxAudios = 3,
  allowAudio = true,
  title = "Evidencias y Protección de Datos (Sin metadatos EXIF)",
  description = "Censura tu número, nombre o foto antes de subir capturas. Las imágenes se exportan limpias sin EXIF (máx. 5 MB c/u).",
  imageAltPrefix = "Evidencia",
  fileNamePrefix = "evidencia",
}: MediaUploaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [boxes, setBoxes] = useState<RedactBox[]>([]);
  const [redactStyle, setRedactStyle] = useState<"black" | "pixelate">("black");
  const [drawing, setDrawing] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImage) return;

    const maxW = 900;
    const scale = loadedImage.width > maxW ? maxW / loadedImage.width : 1;
    canvas.width = Math.round(loadedImage.width * scale);
    canvas.height = Math.round(loadedImage.height * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(loadedImage, 0, 0, canvas.width, canvas.height);

    const drawBox = (box: RedactBox) => {
      const rx = box.w < 0 ? box.x + box.w : box.x;
      const ry = box.h < 0 ? box.y + box.h : box.y;
      const rw = Math.abs(box.w);
      const rh = Math.abs(box.h);
      if (rw < 2 || rh < 2) return;

      if (box.style === "black") {
        ctx.fillStyle = "#000000";
        ctx.fillRect(rx, ry, rw, rh);
      } else {
        const blockSize = 12;
        for (let py = ry; py < ry + rh; py += blockSize) {
          for (let px = rx; px < rx + rw; px += blockSize) {
            const sample = ctx.getImageData(
              Math.min(canvas.width - 1, Math.max(0, Math.floor(px))),
              Math.min(canvas.height - 1, Math.max(0, Math.floor(py))),
              1,
              1
            ).data;
            ctx.fillStyle = `rgb(${sample[0]}, ${sample[1]}, ${sample[2]})`;
            ctx.fillRect(px, py, blockSize, blockSize);
          }
        }
      }
    };

    for (const box of boxes) {
      drawBox(box);
    }

    if (drawing) {
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      ctx.strokeRect(
        drawing.startX,
        drawing.startY,
        drawing.currX - drawing.startX,
        drawing.currY - drawing.startY
      );
    }
  }, [loadedImage, boxes, drawing]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      setErrorMsg("La imagen supera el límite de 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setLoadedImage(img);
        setBoxes([]);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleUploadRedactedImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImage) return;
    if (images.length >= maxImages) {
      setErrorMsg(`Máximo ${maxImages} imágenes permitidas.`);
      return;
    }

    setUploadingImage(true);
    setErrorMsg(null);

    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.85)
      );

      if (!blob) {
        throw new Error("No se pudo procesar la imagen en el navegador.");
      }

      if (blob.size > MAX_IMAGE_BYTES) {
        throw new Error("La imagen procesada supera los 5 MB.");
      }

      const signRes = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "image",
          contentType: "image/webp",
          sizeBytes: blob.size,
          fileName: `${fileNamePrefix}.webp`,
        }),
      });

      const signData = await signRes.json();
      if (!signRes.ok) {
        throw new Error(signData.error ?? "No se pudo preparar la subida.");
      }

      const formData = new FormData();
      formData.append("file", blob, `${fileNamePrefix}.webp`);
      for (const [key, val] of Object.entries(
        signData.fields as Record<string, string>
      )) {
        formData.append(key, val);
      }

      const uploadRes = await fetch(signData.uploadUrl, {
        method: "POST",
        body: formData,
      });

      const uploadJson = await uploadRes.json().catch(() => null);
      if (!uploadRes.ok || !uploadJson?.secure_url) {
        throw new Error("Error subiendo la imagen a Cloudinary.");
      }

      onImagesChange([...images, uploadJson.secure_url]);
      setLoadedImage(null);
      setBoxes([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error subiendo imagen.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSelectAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onAudiosChange) return;

    if (audios.length >= maxAudios) {
      setErrorMsg(`Máximo ${maxAudios} audios permitidos.`);
      return;
    }

    if (file.size > MAX_AUDIO_BYTES) {
      setErrorMsg("El audio supera el límite máximo de 10 MB.");
      return;
    }

    setUploadingAudio(true);
    try {
      const signRes = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "audio",
          contentType: file.type || "audio/mpeg",
          sizeBytes: file.size,
          fileName: file.name,
        }),
      });

      const signData = await signRes.json();
      if (!signRes.ok) {
        throw new Error(signData.error ?? "No se pudo preparar el audio.");
      }

      const formData = new FormData();
      formData.append("file", file);
      for (const [key, val] of Object.entries(
        signData.fields as Record<string, string>
      )) {
        formData.append(key, val);
      }

      const uploadRes = await fetch(signData.uploadUrl, {
        method: "POST",
        body: formData,
      });

      const uploadJson = await uploadRes.json().catch(() => null);
      if (!uploadRes.ok || !uploadJson?.secure_url) {
        throw new Error("Error subiendo el audio a Cloudinary.");
      }

      onAudiosChange([...audios, uploadJson.secure_url]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error subiendo audio.");
    } finally {
      setUploadingAudio(false);
    }
  };

  const removeRemoteAsset = async (url: string) => {
    try {
      await fetch("/api/uploads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
    } catch {
      // Eliminación en Cloudinary best-effort
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <EyeOff className="h-4 w-4 text-amber-600" />
          {title}
        </h3>
        <p className="mt-1 text-xs text-slate-600">{description}</p>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Selector de imagen */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
          <ImagePlus className="h-4 w-4" />
          Añadir imagen ({images.length}/{maxImages})
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleSelectImage}
            disabled={images.length >= maxImages}
          />
        </label>

        {allowAudio && onAudiosChange && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <Mic className="h-4 w-4" />
            {uploadingAudio
              ? "Subiendo audio..."
              : `Añadir audio <= 10MB (${audios.length}/${maxAudios})`}
            <input
              type="file"
              accept="audio/mpeg,audio/mp3,audio/mp4,audio/m4a,audio/ogg,audio/aac,audio/wav,audio/webm"
              className="hidden"
              onChange={handleSelectAudio}
              disabled={uploadingAudio || audios.length >= maxAudios}
            />
          </label>
        )}
      </div>

      {/* Editor Canvas de censura */}
      {loadedImage && (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Arrastra sobre la imagen para tapar datos privados:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRedactStyle("black")}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  redactStyle === "black"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                Negro sólido
              </button>
              <button
                type="button"
                onClick={() => setRedactStyle("pixelate")}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  redactStyle === "pixelate"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                Pixelado
              </button>
              <button
                type="button"
                onClick={() => setBoxes((b) => b.slice(0, -1))}
                disabled={boxes.length === 0}
                className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs text-slate-700 disabled:opacity-40"
              >
                <Eraser className="h-3.5 w-3.5" />
                Deshacer
              </button>
              <button
                type="button"
                onClick={() => setLoadedImage(null)}
                className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600"
              >
                Cancelar
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            className="max-h-96 w-full cursor-crosshair touch-none rounded border border-slate-200 object-contain"
            onPointerDown={(e) => {
              const p = getCanvasPoint(e);
              setDrawing({ startX: p.x, startY: p.y, currX: p.x, currY: p.y });
            }}
            onPointerMove={(e) => {
              if (!drawing) return;
              const p = getCanvasPoint(e);
              setDrawing((prev) =>
                prev ? { ...prev, currX: p.x, currY: p.y } : null
              );
            }}
            onPointerUp={() => {
              if (!drawing) return;
              setBoxes((prev) => [
                ...prev,
                {
                  x: drawing.startX,
                  y: drawing.startY,
                  w: drawing.currX - drawing.startX,
                  h: drawing.currY - drawing.startY,
                  style: redactStyle,
                },
              ]);
              setDrawing(null);
            }}
          />

          <button
            type="button"
            onClick={handleUploadRedactedImage}
            disabled={uploadingImage}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploadingImage
              ? "Eliminando EXIF y subiendo..."
              : "Aplicar censura, quitar EXIF y subir"}
          </button>
        </div>
      )}

      {/* Lista de imágenes subidas */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((url, idx) => (
            <div
              key={url}
              className="relative overflow-hidden rounded-lg border border-slate-200 bg-white"
            >
              <img
                src={getCloudinaryDisplayUrl(url, "image")}
                alt={`${imageAltPrefix} ${idx + 1}`}
                className="h-24 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  onImagesChange(images.filter((item) => item !== url));
                  void removeRemoteAsset(url);
                }}
                aria-label="Quitar imagen"
                className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Lista de audios subidos */}
      {audios.length > 0 && onAudiosChange && (
        <div className="space-y-2">
          {audios.map((url) => (
            <div
              key={url}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2"
            >
              <audio controls src={url} className="h-8 flex-1" />
              <button
                type="button"
                onClick={() => {
                  onAudiosChange(audios.filter((item) => item !== url));
                  void removeRemoteAsset(url);
                }}
                aria-label="Quitar audio"
                className="rounded p-1.5 text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
