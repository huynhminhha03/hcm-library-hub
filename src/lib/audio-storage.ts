import { supabase } from "@/integrations/supabase/client";
import { generateUUID } from "@/lib/utils";

const AUDIO_BUCKET = "phat-thanh-audio";
const SIGNED_URL_EXPIRY_SECONDS = 60 * 60 * 12;
const DIRECT_UPLOAD_MAX_BYTES = 40 * 1024 * 1024;
const DEFAULT_CHUNK_SIZE_BYTES = 10 * 1024 * 1024;
const FALLBACK_SMALL_CHUNK_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_CACHED_CHUNKED_URLS = 5;

interface AudioChunkManifest {
  version: 1;
  fileName: string;
  fileSize: number;
  mimeType: string;
  chunkSize: number;
  parts: string[];
}

const chunkedUrlCache = new Map<string, string>();
const inFlightChunkDownloads = new Map<string, Promise<string>>();

function cacheChunkedUrl(storagePath: string, objectUrl: string) {
  if (chunkedUrlCache.has(storagePath)) {
    chunkedUrlCache.delete(storagePath);
  }
  chunkedUrlCache.set(storagePath, objectUrl);
  while (chunkedUrlCache.size > MAX_CACHED_CHUNKED_URLS) {
    const oldestKey = chunkedUrlCache.keys().next().value;
    if (!oldestKey) break;
    const oldUrl = chunkedUrlCache.get(oldestKey);
    chunkedUrlCache.delete(oldestKey);
    if (oldUrl) {
      URL.revokeObjectURL(oldUrl);
    }
  }
}

export function isChunkedAudioPath(storagePath?: string | null): boolean {
  return Boolean(storagePath && storagePath.endsWith("/manifest.json"));
}

function isPayloadTooLargeError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const obj = err as { message?: string; statusCode?: string | number; status?: string | number };
  const msg = (obj.message || "").toLowerCase();
  const code = String(obj.statusCode ?? obj.status ?? "");
  return (
    code === "413" ||
    msg.includes("maximum allowed size") ||
    msg.includes("payload too large") ||
    msg.includes("entity too large") ||
    msg.includes("too large")
  );
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "audio.mp3";
}

async function uploadSingleAudioObject(
  storagePath: string,
  body: Blob,
  contentType: string,
): Promise<void> {
  const { error } = await supabase.storage.from(AUDIO_BUCKET).upload(storagePath, body, {
    contentType,
    upsert: false,
  });
  if (error) throw error;
}

async function uploadChunkedAudio(
  file: File,
  chunkSizeBytes: number,
): Promise<{ storagePath: string }> {
  const folderId = generateUUID();
  const safeName = sanitizeFileName(file.name);
  const folderPath = `audio/chunked/${folderId}-${safeName}`;
  const totalParts = Math.max(1, Math.ceil(file.size / chunkSizeBytes));
  const uploadedParts: string[] = [];

  try {
    for (let index = 0; index < totalParts; index++) {
      const start = index * chunkSizeBytes;
      const end = Math.min(file.size, start + chunkSizeBytes);
      const chunkBlob = file.slice(start, end);
      const partPath = `${folderPath}/part-${String(index).padStart(4, "0")}`;

      await uploadSingleAudioObject(partPath, chunkBlob, "application/octet-stream");
      uploadedParts.push(partPath);
    }

    const manifest: AudioChunkManifest = {
      version: 1,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || "audio/mpeg",
      chunkSize: chunkSizeBytes,
      parts: uploadedParts,
    };

    const manifestPath = `${folderPath}/manifest.json`;
    const manifestBlob = new Blob([JSON.stringify(manifest)], { type: "application/json" });
    await uploadSingleAudioObject(manifestPath, manifestBlob, "application/json");
    return { storagePath: manifestPath };
  } catch (err) {
    if (uploadedParts.length > 0) {
      await supabase.storage
        .from(AUDIO_BUCKET)
        .remove(uploadedParts)
        .catch(() => {});
    }
    throw err;
  }
}

export async function uploadBroadcastAudioToSupabase(file: File): Promise<{
  storage_path: string;
  file_url: string;
  file_name: string;
}> {
  const contentType = file.type || "audio/mpeg";

  if (file.size <= DIRECT_UPLOAD_MAX_BYTES) {
    const id = generateUUID();
    const storagePath = `audio/${id}-${sanitizeFileName(file.name)}`;
    try {
      await uploadSingleAudioObject(storagePath, file, contentType);
      const { data: signedData } = await supabase.storage
        .from(AUDIO_BUCKET)
        .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);

      return {
        storage_path: storagePath,
        file_url: signedData?.signedUrl || storagePath,
        file_name: file.name,
      };
    } catch (err) {
      if (!isPayloadTooLargeError(err)) {
        const msg =
          err instanceof Error ? err.message : (err as { message?: string })?.message || "";
        throw new Error(`Upload file âm thanh lên Supabase thất bại: ${msg}`);
      }
      // Fall through to chunked upload on 413
    }
  }

  let chunkedResult: { storagePath: string };
  try {
    chunkedResult = await uploadChunkedAudio(file, DEFAULT_CHUNK_SIZE_BYTES);
  } catch (err) {
    if (!isPayloadTooLargeError(err)) {
      const msg = err instanceof Error ? err.message : (err as { message?: string })?.message || "";
      throw new Error(`Upload file âm thanh phân mảnh lên Supabase thất bại: ${msg}`);
    }
    try {
      chunkedResult = await uploadChunkedAudio(file, FALLBACK_SMALL_CHUNK_SIZE_BYTES);
    } catch (smallErr) {
      const msg =
        smallErr instanceof Error
          ? smallErr.message
          : (smallErr as { message?: string })?.message || "";
      throw new Error(`Upload file âm thanh lên Supabase thất bại: ${msg}`);
    }
  }

  return {
    storage_path: chunkedResult.storagePath,
    file_url: chunkedResult.storagePath,
    file_name: file.name,
  };
}

/**
 * Converts a legacy base64 Data URL (`data:audio/...`) into a File object and uploads
 * it cleanly to Supabase Storage (supporting files > 50 MB via chunked manifests).
 */
export async function uploadBroadcastDataUrlToSupabase(
  dataUrl: string,
  fileName?: string | null,
): Promise<{
  storage_path: string;
  file_url: string;
  file_name: string;
}> {
  const trimmed = dataUrl.trim();
  const commaIdx = trimmed.indexOf(",");
  if (!trimmed.startsWith("data:") || commaIdx === -1) {
    throw new Error("Dữ liệu âm thanh Base64 không hợp lệ");
  }

  const header = trimmed.slice(5, commaIdx);
  const mimeType = header.split(";")[0] || "audio/mpeg";
  const resolvedName = fileName?.trim() || "ban-tin-phat-thanh.mp3";

  let file: File;
  try {
    const res = await fetch(trimmed);
    const blob = await res.blob();
    file = new File([blob], resolvedName, { type: blob.type || mimeType });
  } catch {
    const base64Body = trimmed.slice(commaIdx + 1);
    const binaryStr = atob(base64Body);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    file = new File([bytes], resolvedName, { type: mimeType });
  }

  return uploadBroadcastAudioToSupabase(file);
}

export async function resolveBroadcastAudioUrl(
  storagePath: string | null | undefined,
  fallbackUrl: string,
): Promise<string> {
  if (!storagePath) return fallbackUrl;

  if (isChunkedAudioPath(storagePath)) {
    const cachedUrl = chunkedUrlCache.get(storagePath);
    if (cachedUrl) return cachedUrl;

    let promise = inFlightChunkDownloads.get(storagePath);
    if (!promise) {
      promise = (async () => {
        const { data: manifestBlob, error: manifestErr } = await supabase.storage
          .from(AUDIO_BUCKET)
          .download(storagePath);
        if (manifestErr || !manifestBlob) {
          throw new Error(manifestErr?.message || "Không thể tải manifest audio");
        }
        const manifest = JSON.parse(await manifestBlob.text()) as AudioChunkManifest;
        const parts = manifest.parts || [];
        if (parts.length === 0) {
          throw new Error("Danh sách phần audio trống");
        }

        const partBlobs: Blob[] = new Array(parts.length);
        let cursor = 0;
        const concurrency = Math.min(2, parts.length);
        const worker = async () => {
          while (cursor < parts.length) {
            const idx = cursor++;
            const { data: partData, error: partErr } = await supabase.storage
              .from(AUDIO_BUCKET)
              .download(parts[idx]);
            if (partErr || !partData) {
              throw new Error(partErr?.message || `Lỗi tải phần âm thanh #${idx + 1}`);
            }
            partBlobs[idx] = partData;
          }
        };
        await Promise.all(Array.from({ length: concurrency }, () => worker()));

        const joined = new Blob(partBlobs, { type: manifest.mimeType || "audio/mpeg" });
        const objectUrl = URL.createObjectURL(joined);
        cacheChunkedUrl(storagePath, objectUrl);
        return objectUrl;
      })().finally(() => {
        inFlightChunkDownloads.delete(storagePath);
      });
      inFlightChunkDownloads.set(storagePath, promise);
    }

    try {
      return await promise;
    } catch {
      return fallbackUrl;
    }
  }

  const { data, error } = await supabase.storage
    .from(AUDIO_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
  if (error || !data?.signedUrl) return fallbackUrl;
  return data.signedUrl;
}

export async function deleteBroadcastAudioFromSupabase(
  storagePath: string | null | undefined,
): Promise<void> {
  if (!storagePath) return;

  const cachedUrl = chunkedUrlCache.get(storagePath);
  if (cachedUrl) {
    chunkedUrlCache.delete(storagePath);
    URL.revokeObjectURL(cachedUrl);
  }

  if (isChunkedAudioPath(storagePath)) {
    const folderPath = storagePath.slice(0, -"/manifest.json".length);
    const pathsToRemove = new Set<string>([storagePath]);

    try {
      const { data: listed } = await supabase.storage
        .from(AUDIO_BUCKET)
        .list(folderPath, { limit: 1000 });
      if (listed) {
        for (const entry of listed) {
          if (entry.name) pathsToRemove.add(`${folderPath}/${entry.name}`);
        }
      }
    } catch {
      // Best-effort cleanup
    }

    await supabase.storage
      .from(AUDIO_BUCKET)
      .remove(Array.from(pathsToRemove))
      .catch(() => {});
    return;
  }

  await supabase.storage
    .from(AUDIO_BUCKET)
    .remove([storagePath])
    .catch(() => {});
}
