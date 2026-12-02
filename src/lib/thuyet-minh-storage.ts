import { supabase } from "@/integrations/supabase/client";
import { generateUUID } from "@/lib/utils";

const VIDEO_BUCKET = "thuyet-minh-videos";
const SIGNED_URL_EXPIRY_SECONDS = 60 * 60 * 12;
// Supabase Free tier & default global Storage limit is 50 MB per object.
// Files larger than 40 MiB (or rejected with 413) are automatically split into smaller chunks.
const DIRECT_UPLOAD_MAX_BYTES = 40 * 1024 * 1024;
const DEFAULT_CHUNK_SIZE_BYTES = 10 * 1024 * 1024;
const FALLBACK_SMALL_CHUNK_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_CACHED_CHUNKED_BLOBS = 3;

export interface ThuyetMinhVideoItem {
  id: string;
  tieu_de: string;
  mo_ta: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  storage_mode: "supabase" | "server" | "localstorage" | "indexeddb";
  storage_path?: string;
  is_chunked?: boolean;
  video_url?: string;
  video_data_url?: string;
  created_at: string;
  updated_at: string;
}

export interface ThuyetMinhLoadResult {
  mode: "supabase" | "server" | "browser";
  items: ThuyetMinhVideoItem[];
  storageDir?: string;
}

interface ChunkManifest {
  version: 1;
  fileName: string;
  fileSize: number;
  mimeType: string;
  chunkSize: number;
  parts: string[];
}

const chunkedBlobCache = new Map<string, Blob>();

function cacheChunkedBlob(key: string, blob: Blob) {
  if (chunkedBlobCache.has(key)) {
    chunkedBlobCache.delete(key);
  }
  chunkedBlobCache.set(key, blob);
  while (chunkedBlobCache.size > MAX_CACHED_CHUNKED_BLOBS) {
    const oldestKey = chunkedBlobCache.keys().next().value;
    if (!oldestKey) break;
    chunkedBlobCache.delete(oldestKey);
  }
}

export function isChunkedStoragePath(storagePath?: string | null): boolean {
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
  return cleaned || "video.mp4";
}

async function createSignedVideoUrl(
  storagePath: string,
  downloadFileName?: string,
): Promise<string | undefined> {
  if (!storagePath) return undefined;
  const { data, error } = await supabase.storage
    .from(VIDEO_BUCKET)
    .createSignedUrl(
      storagePath,
      SIGNED_URL_EXPIRY_SECONDS,
      downloadFileName ? { download: downloadFileName } : undefined,
    );
  if (error || !data?.signedUrl) return undefined;
  return data.signedUrl;
}

async function uploadSinglePartWithRetry(
  path: string,
  body: Blob,
  contentType: string,
): Promise<void> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await supabase.storage.from(VIDEO_BUCKET).upload(path, body, {
      contentType,
      upsert: attempt > 0,
    });
    if (!error) return;
    lastError = error;
    if (isPayloadTooLargeError(error)) {
      throw error;
    }
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error((lastError as { message?: string })?.message || "Upload thất bại");
}

async function uploadChunkedVideoToSupabase(
  folderKey: string,
  file: File,
  chunkSizeBytes: number,
  onProgress?: (percent: number, detail?: string) => void,
): Promise<string> {
  const folderPath = `videos/${folderKey}`;
  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSizeBytes));
  const uploadedPaths: string[] = [];
  const partPaths: string[] = [];

  try {
    for (let idx = 0; idx < totalChunks; idx++) {
      const start = idx * chunkSizeBytes;
      const end = Math.min(file.size, start + chunkSizeBytes);
      const slice = file.slice(start, end);
      const partPath = `${folderPath}/part-${String(idx).padStart(4, "0")}.bin`;

      onProgress?.(
        10 + Math.round((idx / totalChunks) * 72),
        `Đang tải phần ${idx + 1}/${totalChunks} (${formatVideoFileSize(end)} / ${formatVideoFileSize(file.size)})...`,
      );

      await uploadSinglePartWithRetry(partPath, slice, "application/octet-stream");
      uploadedPaths.push(partPath);
      partPaths.push(partPath);
    }

    onProgress?.(84, "Đang hoàn tất thông tin video...");

    const manifest: ChunkManifest = {
      version: 1,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || "video/mp4",
      chunkSize: chunkSizeBytes,
      parts: partPaths,
    };

    const manifestPath = `${folderPath}/manifest.json`;
    const manifestBlob = new Blob([JSON.stringify(manifest)], { type: "application/json" });
    await uploadSinglePartWithRetry(manifestPath, manifestBlob, "application/json");
    uploadedPaths.push(manifestPath);

    return manifestPath;
  } catch (err) {
    if (uploadedPaths.length > 0) {
      await supabase.storage
        .from(VIDEO_BUCKET)
        .remove(uploadedPaths)
        .catch(() => {});
    }

    if (isPayloadTooLargeError(err) && chunkSizeBytes > FALLBACK_SMALL_CHUNK_SIZE_BYTES) {
      return uploadChunkedVideoToSupabase(
        `${folderKey}-sm`,
        file,
        FALLBACK_SMALL_CHUNK_SIZE_BYTES,
        onProgress,
      );
    }
    throw err;
  }
}

async function uploadVideoSmart(
  folderKey: string,
  file: File,
  onProgress?: (percent: number, detail?: string) => void,
): Promise<string> {
  if (file.size <= DIRECT_UPLOAD_MAX_BYTES) {
    onProgress?.(10, "Đang tải video lên Supabase Storage...");
    const directPath = `videos/${folderKey}-${sanitizeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from(VIDEO_BUCKET)
      .upload(directPath, file, {
        contentType: file.type || "video/mp4",
        upsert: false,
      });

    if (!uploadError) {
      onProgress?.(85, "Đang lưu thông tin video...");
      return directPath;
    }

    if (!isPayloadTooLargeError(uploadError)) {
      throw new Error(`Upload video lên Supabase Storage thất bại: ${uploadError.message}`);
    }
    // Bucket/project limit is smaller than file size -> fall back seamlessly to chunked upload
  }

  try {
    return await uploadChunkedVideoToSupabase(
      folderKey,
      file,
      DEFAULT_CHUNK_SIZE_BYTES,
      onProgress,
    );
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : (err as { message?: string })?.message || "Lỗi không xác định";
    if (isPayloadTooLargeError(err)) {
      throw new Error(
        `Dung lượng mỗi phần vẫn vượt giới hạn của Supabase Storage. Vui lòng nén video nhỏ hơn hoặc kiểm tra hạn mức Storage trên Supabase (${msg}).`,
      );
    }
    throw new Error(`Upload video lên Supabase Storage thất bại: ${msg}`);
  }
}

async function removeStoredVideoPath(storagePath?: string | null): Promise<void> {
  if (!storagePath) return;
  chunkedBlobCache.delete(storagePath);

  if (isChunkedStoragePath(storagePath)) {
    const folderPath = storagePath.slice(0, -"/manifest.json".length);
    const pathsToRemove = new Set<string>([storagePath]);

    try {
      const { data: listed } = await supabase.storage
        .from(VIDEO_BUCKET)
        .list(folderPath, { limit: 1000 });
      if (listed) {
        for (const entry of listed) {
          if (entry.name) {
            pathsToRemove.add(`${folderPath}/${entry.name}`);
          }
        }
      }
    } catch {
      // Fallback to reading manifest directly
    }

    if (pathsToRemove.size === 1) {
      try {
        const { data: manifestBlob } = await supabase.storage
          .from(VIDEO_BUCKET)
          .download(storagePath);
        if (manifestBlob) {
          const parsed = JSON.parse(await manifestBlob.text()) as Partial<ChunkManifest>;
          for (const part of parsed.parts || []) {
            pathsToRemove.add(part);
          }
        }
      } catch {
        // Best-effort cleanup
      }
    }

    await supabase.storage
      .from(VIDEO_BUCKET)
      .remove(Array.from(pathsToRemove))
      .catch(() => {});
    return;
  }

  await supabase.storage
    .from(VIDEO_BUCKET)
    .remove([storagePath])
    .catch(() => {});
}

const inFlightChunkDownloads = new Map<string, Promise<Blob>>();

async function resolveChunkedVideoBlob(
  storagePath: string,
  fallbackMimeType?: string,
  onProgress?: (percent: number) => void,
): Promise<Blob> {
  const cached = chunkedBlobCache.get(storagePath);
  if (cached) {
    onProgress?.(100);
    return cached;
  }

  let promise = inFlightChunkDownloads.get(storagePath);
  if (!promise) {
    promise = (async () => {
      onProgress?.(2);
      const { data: manifestBlob, error: manifestErr } = await supabase.storage
        .from(VIDEO_BUCKET)
        .download(storagePath);
      if (manifestErr || !manifestBlob) {
        throw new Error(manifestErr?.message || "Không thể tải thông tin phân mảnh video.");
      }

      const manifest = JSON.parse(await manifestBlob.text()) as ChunkManifest;
      const parts = manifest.parts || [];
      if (parts.length === 0) {
        throw new Error("Danh sách phần video trống.");
      }

      const partBlobs: Blob[] = new Array(parts.length);
      let completed = 0;
      let cursor = 0;
      const concurrency = Math.min(2, parts.length);

      async function worker() {
        while (cursor < parts.length) {
          const idx = cursor++;
          const partPath = parts[idx];
          const { data: partData, error: partErr } = await supabase.storage
            .from(VIDEO_BUCKET)
            .download(partPath);
          if (partErr || !partData) {
            throw new Error(
              `Không thể tải phần ${idx + 1}/${parts.length}: ${partErr?.message || "Lỗi mạng"}`,
            );
          }
          partBlobs[idx] = partData;
          completed++;
          onProgress?.(Math.min(98, Math.round((completed / parts.length) * 96) + 2));
        }
      }

      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      const assembled = new Blob(partBlobs, {
        type: manifest.mimeType || fallbackMimeType || "video/mp4",
      });
      cacheChunkedBlob(storagePath, assembled);
      onProgress?.(100);
      return assembled;
    })().finally(() => {
      inFlightChunkDownloads.delete(storagePath);
    });

    inFlightChunkDownloads.set(storagePath, promise);
  }

  return promise;
}

export async function loadThuyetMinhVideosAsync(): Promise<ThuyetMinhLoadResult> {
  if (typeof window === "undefined") {
    return { mode: "supabase", items: [] };
  }

  const { data, error } = await supabase
    .from("thuyet_minh_videos")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Không thể tải danh sách video từ Supabase: ${error.message}`);
  }

  const rows = data || [];
  const items: ThuyetMinhVideoItem[] = await Promise.all(
    rows.map(async (row) => {
      const chunked = isChunkedStoragePath(row.storage_path);
      const signedUrl =
        row.storage_path && !chunked ? await createSignedVideoUrl(row.storage_path) : undefined;
      return {
        id: row.id,
        tieu_de: row.tieu_de,
        mo_ta: row.mo_ta,
        file_name: row.file_name,
        file_size: row.file_size,
        mime_type: row.mime_type,
        storage_mode: "supabase",
        storage_path: row.storage_path,
        is_chunked: chunked,
        video_url: signedUrl || row.video_url || undefined,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    }),
  );

  return {
    mode: "supabase",
    items,
    storageDir: "Supabase Storage (thuyet-minh-videos)",
  };
}

export async function createThuyetMinhVideo(input: {
  tieu_de: string;
  mo_ta: string;
  file: File;
  onProgress?: (percent: number, detail?: string) => void;
}): Promise<ThuyetMinhVideoItem> {
  const id = generateUUID();
  const storagePath = await uploadVideoSmart(id, input.file, input.onProgress);

  const { data: inserted, error: insertError } = await supabase
    .from("thuyet_minh_videos")
    .insert({
      id,
      tieu_de: input.tieu_de.trim(),
      mo_ta: input.mo_ta.trim(),
      file_name: input.file.name,
      file_size: input.file.size,
      mime_type: input.file.type || "video/mp4",
      storage_path: storagePath,
      video_url: null,
    })
    .select()
    .single();

  if (insertError || !inserted) {
    await removeStoredVideoPath(storagePath);
    throw new Error(insertError?.message || "Không thể lưu thông tin video.");
  }

  input.onProgress?.(100, "Hoàn tất!");
  const chunked = isChunkedStoragePath(storagePath);
  const signedUrl = !chunked ? await createSignedVideoUrl(storagePath) : undefined;

  return {
    id: inserted.id,
    tieu_de: inserted.tieu_de,
    mo_ta: inserted.mo_ta,
    file_name: inserted.file_name,
    file_size: inserted.file_size,
    mime_type: inserted.mime_type,
    storage_mode: "supabase",
    storage_path: inserted.storage_path,
    is_chunked: chunked,
    video_url: signedUrl,
    created_at: inserted.created_at,
    updated_at: inserted.updated_at,
  };
}

export async function updateThuyetMinhVideo(
  id: string,
  input: {
    tieu_de: string;
    mo_ta: string;
    file?: File | null;
    onProgress?: (percent: number, detail?: string) => void;
  },
): Promise<ThuyetMinhVideoItem> {
  const { data: existing, error: fetchErr } = await supabase
    .from("thuyet_minh_videos")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !existing) {
    throw new Error(fetchErr?.message || "Không tìm thấy video cần cập nhật.");
  }

  let nextStoragePath = existing.storage_path;
  let nextFileName = existing.file_name;
  let nextFileSize = existing.file_size;
  let nextMimeType = existing.mime_type;

  if (input.file) {
    nextStoragePath = await uploadVideoSmart(`${id}-${Date.now()}`, input.file, input.onProgress);
    nextFileName = input.file.name;
    nextFileSize = input.file.size;
    nextMimeType = input.file.type || "video/mp4";
  }

  const { data: updated, error: updateErr } = await supabase
    .from("thuyet_minh_videos")
    .update({
      tieu_de: input.tieu_de.trim(),
      mo_ta: input.mo_ta.trim(),
      file_name: nextFileName,
      file_size: nextFileSize,
      mime_type: nextMimeType,
      storage_path: nextStoragePath,
    })
    .eq("id", id)
    .select()
    .single();

  if (updateErr || !updated) {
    if (input.file && nextStoragePath !== existing.storage_path) {
      await removeStoredVideoPath(nextStoragePath);
    }
    throw new Error(updateErr?.message || "Không thể cập nhật thông tin video.");
  }

  if (input.file && existing.storage_path && existing.storage_path !== nextStoragePath) {
    await removeStoredVideoPath(existing.storage_path);
  }

  input.onProgress?.(100, "Hoàn tất!");
  const chunked = isChunkedStoragePath(nextStoragePath);
  const signedUrl =
    nextStoragePath && !chunked ? await createSignedVideoUrl(nextStoragePath) : undefined;

  return {
    id: updated.id,
    tieu_de: updated.tieu_de,
    mo_ta: updated.mo_ta,
    file_name: updated.file_name,
    file_size: updated.file_size,
    mime_type: updated.mime_type,
    storage_mode: "supabase",
    storage_path: updated.storage_path,
    is_chunked: chunked,
    video_url: signedUrl || updated.video_url || undefined,
    created_at: updated.created_at,
    updated_at: updated.updated_at,
  };
}

export async function deleteThuyetMinhVideo(id: string): Promise<void> {
  const { data: existing } = await supabase
    .from("thuyet_minh_videos")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("thuyet_minh_videos").delete().eq("id", id);
  if (error) {
    throw new Error(`Không thể xoá video: ${error.message}`);
  }

  if (existing?.storage_path) {
    await removeStoredVideoPath(existing.storage_path);
  }
}

export async function resolveThuyetMinhVideoUrl(
  item: ThuyetMinhVideoItem,
  options?: { onProgress?: (percent: number) => void },
): Promise<{ url: string; isObjectUrl: boolean } | null> {
  if (item.storage_path) {
    if (item.is_chunked || isChunkedStoragePath(item.storage_path)) {
      const blob = await resolveChunkedVideoBlob(
        item.storage_path,
        item.mime_type,
        options?.onProgress,
      );
      return { url: URL.createObjectURL(blob), isObjectUrl: true };
    }
    const signed = await createSignedVideoUrl(item.storage_path);
    if (signed) {
      return { url: signed, isObjectUrl: false };
    }
  }
  if (item.video_url) {
    return { url: item.video_url, isObjectUrl: false };
  }
  if (item.video_data_url) {
    return { url: item.video_data_url, isObjectUrl: false };
  }
  return null;
}

export async function resolveThuyetMinhDownloadUrl(
  item: ThuyetMinhVideoItem,
  options?: { onProgress?: (percent: number) => void },
): Promise<{ url: string; isObjectUrl: boolean } | null> {
  if (item.storage_path && !item.is_chunked && !isChunkedStoragePath(item.storage_path)) {
    const signed = await createSignedVideoUrl(item.storage_path, item.file_name || "video.mp4");
    if (signed) {
      return { url: signed, isObjectUrl: false };
    }
  }
  return resolveThuyetMinhVideoUrl(item, options);
}

export function formatVideoFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let idx = 0;
  while (size >= 1024 && idx < units.length - 1) {
    size /= 1024;
    idx++;
  }
  return `${size.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
