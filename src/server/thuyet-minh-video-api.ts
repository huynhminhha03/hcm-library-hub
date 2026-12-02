import { randomUUID } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

export interface ServerVideoRecord {
  id: string;
  tieu_de: string;
  mo_ta: string;
  file_name: string;
  stored_file_name: string;
  file_size: number;
  mime_type: string;
  created_at: string;
  updated_at: string;
}

const MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".ogg": "video/ogg",
  ".ogv": "video/ogg",
  ".avi": "video/x-msvideo",
  ".mkv": "video/x-matroska",
};

let metadataQueue: Promise<unknown> = Promise.resolve();

function withMetadataLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = metadataQueue.then(fn, fn);
  metadataQueue = next.catch(() => {});
  return next;
}

function getVideoDataDir(): string {
  const baseDir = process.env.HCM_DATA_DIR
    ? path.resolve(process.env.HCM_DATA_DIR)
    : path.resolve(process.cwd(), "data");
  return path.join(baseDir, "thuyet-minh-videos");
}

function getMetadataPath(dir: string): string {
  return path.join(dir, "videos.json");
}

async function ensureVideoDir(): Promise<string> {
  const dir = getVideoDataDir();
  await fsp.mkdir(dir, { recursive: true });
  return dir;
}

async function readMetadataList(dir: string): Promise<ServerVideoRecord[]> {
  const metaPath = getMetadataPath(dir);
  try {
    const raw = await fsp.readFile(metaPath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ServerVideoRecord[]) : [];
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") return [];
    console.error("Lỗi đọc videos.json:", err);
    return [];
  }
}

async function writeMetadataList(dir: string, items: ServerVideoRecord[]): Promise<void> {
  const metaPath = getMetadataPath(dir);
  const tmpPath = `${metaPath}.tmp`;
  await fsp.writeFile(tmpPath, JSON.stringify(items, null, 2), "utf-8");
  await fsp.rename(tmpPath, metaPath);
}

function resolveSafeFilePath(dir: string, storedFileName: string): string | null {
  const cleanName = path.basename(storedFileName);
  if (!cleanName || cleanName !== storedFileName) return null;
  const fullPath = path.resolve(dir, cleanName);
  const resolvedDir = path.resolve(dir);
  if (!fullPath.startsWith(resolvedDir + path.sep)) return null;
  return fullPath;
}

function sanitizeExtension(fileName: string, mimeType: string): string {
  const rawExt = path.extname(fileName || "").toLowerCase();
  if (/^\.[a-z0-9]{1,8}$/.test(rawExt)) return rawExt;
  if (mimeType.includes("webm")) return ".webm";
  if (mimeType.includes("quicktime")) return ".mov";
  if (mimeType.includes("ogg")) return ".ogv";
  return ".mp4";
}

function decodeHeaderValue(val: string | null): string {
  if (!val) return "";
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

function toClientItem(record: ServerVideoRecord) {
  return {
    id: record.id,
    tieu_de: record.tieu_de,
    mo_ta: record.mo_ta,
    file_name: record.file_name,
    file_size: record.file_size,
    mime_type: record.mime_type,
    storage_mode: "server" as const,
    video_url: `/api/thuyet-minh-videos/${encodeURIComponent(record.id)}/stream`,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function writeRequestUploadToDisk(
  request: Request,
  destPath: string,
): Promise<{
  tieu_de: string;
  mo_ta: string;
  file_name: string;
  mime_type: string;
  file_size: number;
}> {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const tieu_de = String(formData.get("tieu_de") || "").trim();
    const mo_ta = String(formData.get("mo_ta") || "").trim();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) {
      throw new Error("Thiếu file video tải lên");
    }

    const webStream = file.stream() as unknown as NodeReadableStream<Uint8Array>;
    const writeStream = fs.createWriteStream(destPath);
    await pipeline(Readable.fromWeb(webStream), writeStream);
    const stat = await fsp.stat(destPath);

    return {
      tieu_de,
      mo_ta,
      file_name: file.name || "video.mp4",
      mime_type: file.type || "video/mp4",
      file_size: stat.size,
    };
  }

  // Raw binary stream upload (zero multipart memory overhead + supports upload progress via XHR)
  const tieu_de = decodeHeaderValue(request.headers.get("x-video-title")).trim();
  const mo_ta = decodeHeaderValue(request.headers.get("x-video-description")).trim();
  const file_name = decodeHeaderValue(request.headers.get("x-file-name")).trim() || "video.mp4";
  const mime_type =
    decodeHeaderValue(request.headers.get("x-mime-type")).trim() ||
    contentType.split(";")[0].trim() ||
    "video/mp4";

  if (request.body) {
    const webStream = request.body as unknown as NodeReadableStream<Uint8Array>;
    const writeStream = fs.createWriteStream(destPath);
    await pipeline(Readable.fromWeb(webStream), writeStream);
  } else {
    const buf = Buffer.from(await request.arrayBuffer());
    await fsp.writeFile(destPath, buf);
  }

  const stat = await fsp.stat(destPath);
  return {
    tieu_de,
    mo_ta,
    file_name,
    mime_type,
    file_size: stat.size,
  };
}

async function handleStream(
  request: Request,
  dir: string,
  record: ServerVideoRecord,
  isDownload: boolean,
): Promise<Response> {
  const filePath = resolveSafeFilePath(dir, record.stored_file_name);
  if (!filePath) {
    return jsonResponse({ error: "Đường dẫn video không hợp lệ" }, 400);
  }

  let stat: fs.Stats;
  try {
    stat = await fsp.stat(filePath);
    if (!stat.isFile()) {
      return jsonResponse({ error: "Không tìm thấy file video trên máy chủ" }, 404);
    }
  } catch {
    return jsonResponse({ error: "Không tìm thấy file video trên máy chủ" }, 404);
  }

  const fileSize = stat.size;
  const ext = path.extname(record.stored_file_name).toLowerCase();
  const contentType = record.mime_type || MIME_BY_EXT[ext] || "video/mp4";

  const baseHeaders: Record<string, string> = {
    "content-type": contentType,
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=3600",
  };

  if (isDownload) {
    baseHeaders["content-disposition"] =
      `attachment; filename*=UTF-8''${encodeURIComponent(record.file_name || record.stored_file_name)}`;
  }

  const rangeHeader = request.headers.get("range");
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match) {
      return new Response(null, {
        status: 416,
        headers: { "content-range": `bytes */${fileSize}` },
      });
    }

    const rawStart = match[1];
    const rawEnd = match[2];
    let start: number;
    let end: number;

    if (rawStart === "" && rawEnd !== "") {
      const suffixLen = Number.parseInt(rawEnd, 10);
      start = Math.max(0, fileSize - suffixLen);
      end = fileSize - 1;
    } else {
      start = rawStart ? Number.parseInt(rawStart, 10) : 0;
      end = rawEnd ? Math.min(fileSize - 1, Number.parseInt(rawEnd, 10)) : fileSize - 1;
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start >= fileSize || start > end) {
      return new Response(null, {
        status: 416,
        headers: { "content-range": `bytes */${fileSize}` },
      });
    }

    const chunkSize = end - start + 1;
    const headers = {
      ...baseHeaders,
      "content-range": `bytes ${start}-${end}/${fileSize}`,
      "content-length": String(chunkSize),
    };

    if (request.method === "HEAD") {
      return new Response(null, { status: 206, headers });
    }

    const nodeStream = fs.createReadStream(filePath, { start, end });
    const webStream = Readable.toWeb(nodeStream) as unknown as BodyInit;
    return new Response(webStream, { status: 206, headers });
  }

  const headers = {
    ...baseHeaders,
    "content-length": String(fileSize),
  };

  if (request.method === "HEAD") {
    return new Response(null, { status: 200, headers });
  }

  const nodeStream = fs.createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream) as unknown as BodyInit;
  return new Response(webStream, { status: 200, headers });
}

export async function handleThuyetMinhVideoApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const dir = await ensureVideoDir();

  // GET /api/thuyet-minh-videos
  if (pathname === "/api/thuyet-minh-videos" && method === "GET") {
    const records = await readMetadataList(dir);
    return jsonResponse({
      items: records.map(toClientItem),
      storageDir: dir,
    });
  }

  // POST /api/thuyet-minh-videos
  if (pathname === "/api/thuyet-minh-videos" && method === "POST") {
    const id = randomUUID();
    const tempFileName = `${id}.upload.tmp`;
    const tempPath = path.join(dir, tempFileName);

    try {
      const uploaded = await writeRequestUploadToDisk(request, tempPath);

      if (!uploaded.tieu_de) {
        await fsp.rm(tempPath, { force: true });
        return jsonResponse({ error: "Vui lòng nhập tiêu đề video" }, 400);
      }
      if (uploaded.file_size <= 0) {
        await fsp.rm(tempPath, { force: true });
        return jsonResponse({ error: "File video rỗng hoặc không hợp lệ" }, 400);
      }

      const ext = sanitizeExtension(uploaded.file_name, uploaded.mime_type);
      const storedFileName = `${id}${ext}`;
      const finalPath = path.join(dir, storedFileName);
      await fsp.rename(tempPath, finalPath);

      const now = new Date().toISOString();
      const record: ServerVideoRecord = {
        id,
        tieu_de: uploaded.tieu_de,
        mo_ta: uploaded.mo_ta,
        file_name: uploaded.file_name,
        stored_file_name: storedFileName,
        file_size: uploaded.file_size,
        mime_type: uploaded.mime_type,
        created_at: now,
        updated_at: now,
      };

      await withMetadataLock(async () => {
        const list = await readMetadataList(dir);
        await writeMetadataList(dir, [record, ...list]);
      });

      return jsonResponse({ item: toClientItem(record) }, 201);
    } catch (err) {
      await fsp.rm(tempPath, { force: true });
      const message = err instanceof Error ? err.message : "Lỗi khi lưu video lên máy chủ";
      return jsonResponse({ error: message }, 500);
    }
  }

  // Routes with /:id
  const streamMatch = /^\/api\/thuyet-minh-videos\/([^/]+)\/stream$/.exec(pathname);
  if (streamMatch && (method === "GET" || method === "HEAD")) {
    const id = decodeURIComponent(streamMatch[1]);
    const list = await readMetadataList(dir);
    const record = list.find((item) => item.id === id);
    if (!record) {
      return jsonResponse({ error: "Không tìm thấy video" }, 404);
    }
    const isDownload = url.searchParams.get("download") === "1";
    return await handleStream(request, dir, record, isDownload);
  }

  const itemMatch = /^\/api\/thuyet-minh-videos\/([^/]+)$/.exec(pathname);
  if (itemMatch && (method === "PUT" || method === "PATCH")) {
    const id = decodeURIComponent(itemMatch[1]);
    const contentType = request.headers.get("content-type") || "";
    const now = new Date().toISOString();

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { tieu_de?: string; mo_ta?: string };
      const tieu_de = String(body.tieu_de || "").trim();
      const mo_ta = String(body.mo_ta || "").trim();
      if (!tieu_de) {
        return jsonResponse({ error: "Vui lòng nhập tiêu đề video" }, 400);
      }

      const updated = await withMetadataLock(async () => {
        const list = await readMetadataList(dir);
        const idx = list.findIndex((item) => item.id === id);
        if (idx === -1) return null;
        const nextRecord: ServerVideoRecord = {
          ...list[idx],
          tieu_de,
          mo_ta,
          updated_at: now,
        };
        list[idx] = nextRecord;
        await writeMetadataList(dir, list);
        return nextRecord;
      });

      if (!updated) {
        return jsonResponse({ error: "Không tìm thấy video" }, 404);
      }
      return jsonResponse({ item: toClientItem(updated) });
    }

    // Update with new video file upload
    const tempPath = path.join(dir, `${id}.${Date.now()}.upload.tmp`);
    try {
      const uploaded = await writeRequestUploadToDisk(request, tempPath);
      if (!uploaded.tieu_de) {
        await fsp.rm(tempPath, { force: true });
        return jsonResponse({ error: "Vui lòng nhập tiêu đề video" }, 400);
      }
      if (uploaded.file_size <= 0) {
        await fsp.rm(tempPath, { force: true });
        return jsonResponse({ error: "File video rỗng hoặc không hợp lệ" }, 400);
      }

      const ext = sanitizeExtension(uploaded.file_name, uploaded.mime_type);
      const newStoredFileName = `${id}-${Date.now()}${ext}`;
      const newFinalPath = path.join(dir, newStoredFileName);
      await fsp.rename(tempPath, newFinalPath);

      let oldStoredFileName: string | null = null;
      const updated = await withMetadataLock(async () => {
        const list = await readMetadataList(dir);
        const idx = list.findIndex((item) => item.id === id);
        if (idx === -1) return null;
        oldStoredFileName = list[idx].stored_file_name;
        const nextRecord: ServerVideoRecord = {
          ...list[idx],
          tieu_de: uploaded.tieu_de,
          mo_ta: uploaded.mo_ta,
          file_name: uploaded.file_name,
          stored_file_name: newStoredFileName,
          file_size: uploaded.file_size,
          mime_type: uploaded.mime_type,
          updated_at: now,
        };
        list[idx] = nextRecord;
        await writeMetadataList(dir, list);
        return nextRecord;
      });

      if (!updated) {
        await fsp.rm(newFinalPath, { force: true });
        return jsonResponse({ error: "Không tìm thấy video" }, 404);
      }

      if (oldStoredFileName && oldStoredFileName !== newStoredFileName) {
        const oldPath = resolveSafeFilePath(dir, oldStoredFileName);
        if (oldPath) await fsp.rm(oldPath, { force: true });
      }

      return jsonResponse({ item: toClientItem(updated) });
    } catch (err) {
      await fsp.rm(tempPath, { force: true });
      const message = err instanceof Error ? err.message : "Lỗi khi cập nhật video";
      return jsonResponse({ error: message }, 500);
    }
  }

  if (itemMatch && method === "DELETE") {
    const id = decodeURIComponent(itemMatch[1]);
    let removedRecord: ServerVideoRecord | null = null;

    await withMetadataLock(async () => {
      const list = await readMetadataList(dir);
      const idx = list.findIndex((item) => item.id === id);
      if (idx === -1) return;
      removedRecord = list[idx];
      const nextList = list.filter((item) => item.id !== id);
      await writeMetadataList(dir, nextList);
    });

    if (!removedRecord) {
      return jsonResponse({ error: "Không tìm thấy video" }, 404);
    }

    const oldPath = resolveSafeFilePath(dir, (removedRecord as ServerVideoRecord).stored_file_name);
    if (oldPath) {
      await fsp.rm(oldPath, { force: true });
    }
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "Endpoint không hỗ trợ" }, 404);
}
