import { generateUUID } from "@/lib/utils";

export const THUYET_MINH_STORAGE_KEY = "thuyet_minh_bang_anh_videos";
const VIDEO_IDB_NAME = "HCM_ThuyetMinh_Video_DB";
const VIDEO_IDB_VERSION = 1;
const VIDEO_IDB_STORE = "videos";
const API_BASE = "/api/thuyet-minh-videos";

// Keep small videos directly in localStorage if under 1MB when running without the Node server;
// larger videos spill over to IndexedDB.
const LOCALSTORAGE_INLINE_LIMIT_BYTES = 1 * 1024 * 1024;

export interface ThuyetMinhVideoItem {
  id: string;
  tieu_de: string;
  mo_ta: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  storage_mode: "server" | "localstorage" | "indexeddb";
  video_url?: string;
  video_data_url?: string;
  created_at: string;
  updated_at: string;
}

export interface ThuyetMinhLoadResult {
  mode: "server" | "browser";
  items: ThuyetMinhVideoItem[];
  storageDir?: string;
}

function openVideoDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB không khả dụng trong môi trường hiện tại"));
      return;
    }
    const req = indexedDB.open(VIDEO_IDB_NAME, VIDEO_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VIDEO_IDB_STORE)) {
        db.createObjectStore(VIDEO_IDB_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putVideoBlob(id: string, blob: Blob): Promise<void> {
  const db = await openVideoDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_IDB_STORE, "readwrite");
    const store = tx.objectStore(VIDEO_IDB_STORE);
    const req = store.put({ id, blob });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function getVideoBlob(id: string): Promise<Blob | null> {
  const db = await openVideoDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_IDB_STORE, "readonly");
    const store = tx.objectStore(VIDEO_IDB_STORE);
    const req = store.get(id);
    req.onsuccess = () => {
      const result = req.result as { id: string; blob: Blob } | undefined;
      resolve(result?.blob ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

async function deleteVideoBlob(id: string): Promise<void> {
  try {
    const db = await openVideoDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VIDEO_IDB_STORE, "readwrite");
      const store = tx.objectStore(VIDEO_IDB_STORE);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("Không thể xóa video blob trong IndexedDB:", err);
  }
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function loadThuyetMinhVideos(): ThuyetMinhVideoItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(THUYET_MINH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ThuyetMinhVideoItem[]) : [];
  } catch (err) {
    console.error("Lỗi đọc danh sách video thuyết minh từ localStorage:", err);
    return [];
  }
}

function saveThuyetMinhList(items: ThuyetMinhVideoItem[]): void {
  localStorage.setItem(THUYET_MINH_STORAGE_KEY, JSON.stringify(items));
}

export async function loadThuyetMinhVideosAsync(): Promise<ThuyetMinhLoadResult> {
  if (typeof window === "undefined") {
    return { mode: "browser", items: [] };
  }

  try {
    const res = await fetch(API_BASE, { cache: "no-store" });
    const contentType = res.headers.get("content-type") || "";
    if (res.ok && contentType.includes("application/json")) {
      const data = (await res.json()) as {
        items?: ThuyetMinhVideoItem[];
        storageDir?: string;
      };
      if (Array.isArray(data.items)) {
        return {
          mode: "server",
          items: data.items,
          storageDir: data.storageDir,
        };
      }
    }
  } catch {
    // Fallback to browser storage when server API is unavailable (e.g. Electron static server)
  }

  return {
    mode: "browser",
    items: loadThuyetMinhVideos(),
  };
}

function uploadVideoToServerViaXhr(
  method: "POST" | "PUT",
  url: string,
  input: {
    tieu_de: string;
    mo_ta: string;
    file: File;
    onProgress?: (percent: number) => void;
  },
): Promise<ThuyetMinhVideoItem> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.setRequestHeader("content-type", input.file.type || "application/octet-stream");
    xhr.setRequestHeader("x-video-title", encodeURIComponent(input.tieu_de.trim()));
    xhr.setRequestHeader("x-video-description", encodeURIComponent(input.mo_ta.trim()));
    xhr.setRequestHeader("x-file-name", encodeURIComponent(input.file.name || "video.mp4"));
    xhr.setRequestHeader("x-mime-type", encodeURIComponent(input.file.type || "video/mp4"));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && input.onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        input.onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText || "{}") as {
          item?: ThuyetMinhVideoItem;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.item) {
          input.onProgress?.(100);
          resolve(payload.item);
        } else {
          reject(new Error(payload.error || `Lỗi tải lên máy chủ (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Máy chủ trả về phản hồi không hợp lệ (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error("Không thể kết nối tới máy chủ để tải video lên"));
    xhr.send(input.file);
  });
}

export async function createThuyetMinhVideo(input: {
  tieu_de: string;
  mo_ta: string;
  file: File;
  mode?: "server" | "browser";
  onProgress?: (percent: number) => void;
}): Promise<ThuyetMinhVideoItem> {
  if (input.mode !== "browser") {
    try {
      return await uploadVideoToServerViaXhr("POST", API_BASE, input);
    } catch (err) {
      if (input.mode === "server") {
        throw err;
      }
    }
  }

  const id = generateUUID();
  const now = new Date().toISOString();
  const existing = loadThuyetMinhVideos();

  const baseItem: ThuyetMinhVideoItem = {
    id,
    tieu_de: input.tieu_de.trim(),
    mo_ta: input.mo_ta.trim(),
    file_name: input.file.name,
    file_size: input.file.size,
    mime_type: input.file.type || "video/mp4",
    storage_mode: "indexeddb",
    created_at: now,
    updated_at: now,
  };

  if (input.file.size <= LOCALSTORAGE_INLINE_LIMIT_BYTES) {
    try {
      const dataUrl = await readFileAsDataURL(input.file);
      const inlineItem: ThuyetMinhVideoItem = {
        ...baseItem,
        storage_mode: "localstorage",
        video_data_url: dataUrl,
      };
      saveThuyetMinhList([inlineItem, ...existing]);
      input.onProgress?.(100);
      return inlineItem;
    } catch {
      // Fallback to IndexedDB if localStorage quota is exceeded
    }
  }

  await putVideoBlob(id, input.file);
  saveThuyetMinhList([baseItem, ...existing]);
  input.onProgress?.(100);
  return baseItem;
}

export async function updateThuyetMinhVideo(
  id: string,
  input: {
    tieu_de: string;
    mo_ta: string;
    file?: File | null;
    storageMode?: "server" | "localstorage" | "indexeddb";
    onProgress?: (percent: number) => void;
  },
): Promise<ThuyetMinhVideoItem> {
  if (input.storageMode === "server") {
    const endpoint = `${API_BASE}/${encodeURIComponent(id)}`;
    if (input.file) {
      return await uploadVideoToServerViaXhr("PUT", endpoint, {
        tieu_de: input.tieu_de,
        mo_ta: input.mo_ta,
        file: input.file,
        onProgress: input.onProgress,
      });
    }

    const res = await fetch(endpoint, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tieu_de: input.tieu_de.trim(),
        mo_ta: input.mo_ta.trim(),
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      item?: ThuyetMinhVideoItem;
      error?: string;
    };
    if (!res.ok || !payload.item) {
      throw new Error(payload.error || "Không thể cập nhật video trên máy chủ");
    }
    return payload.item;
  }

  const items = loadThuyetMinhVideos();
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new Error("Không tìm thấy video cần cập nhật");
  }

  const current = items[index];
  const now = new Date().toISOString();
  let updated: ThuyetMinhVideoItem = {
    ...current,
    tieu_de: input.tieu_de.trim(),
    mo_ta: input.mo_ta.trim(),
    updated_at: now,
  };

  if (input.file) {
    const newFile = input.file;
    let savedInline = false;

    if (newFile.size <= LOCALSTORAGE_INLINE_LIMIT_BYTES) {
      try {
        const dataUrl = await readFileAsDataURL(newFile);
        const candidate: ThuyetMinhVideoItem = {
          ...updated,
          file_name: newFile.name,
          file_size: newFile.size,
          mime_type: newFile.type || "video/mp4",
          storage_mode: "localstorage",
          video_data_url: dataUrl,
        };
        const nextItems = [...items];
        nextItems[index] = candidate;
        saveThuyetMinhList(nextItems);
        if (current.storage_mode === "indexeddb") {
          await deleteVideoBlob(id);
        }
        return candidate;
      } catch {
        savedInline = false;
      }
    }

    if (!savedInline) {
      await putVideoBlob(id, newFile);
      updated = {
        ...updated,
        file_name: newFile.name,
        file_size: newFile.size,
        mime_type: newFile.type || "video/mp4",
        storage_mode: "indexeddb",
      };
      delete updated.video_data_url;
    }
  }

  const nextItems = [...items];
  nextItems[index] = updated;
  saveThuyetMinhList(nextItems);
  return updated;
}

export async function deleteThuyetMinhVideo(
  id: string,
  storageMode?: "server" | "localstorage" | "indexeddb",
): Promise<void> {
  if (storageMode === "server") {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload.error || "Không thể xoá video trên máy chủ");
    }
    return;
  }

  const items = loadThuyetMinhVideos();
  const target = items.find((item) => item.id === id);
  const remaining = items.filter((item) => item.id !== id);
  saveThuyetMinhList(remaining);

  if (target?.storage_mode === "indexeddb") {
    await deleteVideoBlob(id);
  }
}

export async function resolveThuyetMinhVideoUrl(
  item: ThuyetMinhVideoItem,
): Promise<{ url: string; isObjectUrl: boolean } | null> {
  if (item.storage_mode === "server" && item.video_url) {
    return { url: item.video_url, isObjectUrl: false };
  }
  if (item.storage_mode === "localstorage" && item.video_data_url) {
    return { url: item.video_data_url, isObjectUrl: false };
  }
  const blob = await getVideoBlob(item.id);
  if (!blob) return null;
  return { url: URL.createObjectURL(blob), isObjectUrl: true };
}

export function formatVideoFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
