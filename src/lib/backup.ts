import { db, type TableName } from "@/lib/db";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { deriveBarcodeFromBookCode } from "@/lib/barcode";
import { uploadBroadcastDataUrlToSupabase } from "@/lib/audio-storage";

export interface SystemBackupData {
  version: string;
  createdAt: string;
  system: string;
  tables: {
    books: Record<string, unknown>[];
    vat_tu: Record<string, unknown>[];
    muon_tra: Record<string, unknown>[];
    hoat_dong: Record<string, unknown>[];
    bao: Record<string, unknown>[];
    cap_phat_bao: Record<string, unknown>[];
    phat_thanh: Record<string, unknown>[];
    don_vi?: Record<string, unknown>[];
    vi_tri?: Record<string, unknown>[];
    thuyet_minh_videos?: Record<string, unknown>[];
  };
}

const UPSERT_BATCH_SIZE = 200;

function splitUnitNames(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  return raw
    .split(/[,;]/)
    .map((part) => part.replace(/\s*[:(]\s*\d+\s*\)?$/, "").trim())
    .filter(Boolean);
}

function parseAllocationFromUnitString(
  raw: unknown,
  fallbackQty: number,
): Array<{ don_vi: string; so_luong: number }> | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(/[,;]/);
  const allocations: Array<{ don_vi: string; so_luong: number }> = [];

  for (const part of parts) {
    const item = part.trim();
    if (!item) continue;
    const matchColon = item.match(/^(.+?)\s*:\s*(\d+)$/);
    const matchParen = item.match(/^(.+?)\s*\(\s*(\d+)\s*\)$/);
    if (matchColon) {
      allocations.push({
        don_vi: matchColon[1].trim(),
        so_luong: Math.max(1, Number(matchColon[2])),
      });
    } else if (matchParen) {
      allocations.push({
        don_vi: matchParen[1].trim(),
        so_luong: Math.max(1, Number(matchParen[2])),
      });
    } else {
      allocations.push({
        don_vi: item,
        so_luong: parts.length === 1 ? Math.max(1, fallbackQty || 1) : 1,
      });
    }
  }

  return allocations.length > 0 ? allocations : null;
}

function clampIsoCalendarDate(datePart: string): string {
  const match = datePart.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return datePart;
  const year = Number(match[1]);
  const month = Math.min(12, Math.max(1, Number(match[2])));
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(maxDay, Math.max(1, Number(match[3])));
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeDateField(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  const match = str.match(/^(\d{4}-\d{1,2}-\d{1,2})/);
  if (match) {
    return clampIsoCalendarDate(match[1]);
  }
  return str;
}

function normalizeDateTimeField(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;

  const match = str.match(
    /^(\d{4}-\d{1,2}-\d{1,2})(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(.*))?$/,
  );
  if (match) {
    const safeDate = clampIsoCalendarDate(match[1]);
    if (match[2] === undefined) {
      return safeDate;
    }
    const hh = String(Math.min(23, Math.max(0, Number(match[2])))).padStart(2, "0");
    const mm = String(Math.min(59, Math.max(0, Number(match[3])))).padStart(2, "0");
    const ss =
      match[4] !== undefined
        ? `:${String(Math.min(59, Math.max(0, Number(match[4])))).padStart(2, "0")}`
        : "";
    const rest = match[5] || "";
    return `${safeDate}T${hh}:${mm}${ss}${rest}`;
  }

  return str;
}

/**
 * Ensures every object in a bulk PostgREST batch has the exact same key set
 * so PostgREST never throws `PGRST102: All object keys must match`.
 */
export function uniformizeBatchKeys(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  if (rows.length <= 1) return rows;
  const allKeys = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      allKeys.add(key);
    }
  }
  const keyList = Array.from(allKeys);
  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const key of keyList) {
      out[key] = row[key] !== undefined ? row[key] : null;
    }
    return out;
  });
}

async function upsertInChunks(
  tableName: TableName,
  rows: Record<string, unknown>[],
  onConflict: string,
  batchSize = UPSERT_BATCH_SIZE,
): Promise<void> {
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = uniformizeBatchKeys(rows.slice(i, i + batchSize));
    const { error } = await db.from(tableName).upsert(chunk, { onConflict });
    if (error) throw error;
  }
}

export interface NormalizedBackupTables {
  don_vi: Record<string, unknown>[];
  vi_tri: Record<string, unknown>[];
  books: Record<string, unknown>[];
  vat_tu: Record<string, unknown>[];
  bao: Record<string, unknown>[];
  cap_phat_bao: Record<string, unknown>[];
  muon_tra: Record<string, unknown>[];
  hoat_dong: Record<string, unknown>[];
  phat_thanh: Record<string, unknown>[];
  thuyet_minh_videos: Record<string, unknown>[];
}

/**
 * Converts v1.0 / older system backup structures into records compatible
 * with the current schema (derived Code 128 barcodes, extracted units/locations,
 * linked borrow codes, uniform keys, and normalized timestamps).
 */
export function normalizeBackupForRestore(backupData: SystemBackupData): NormalizedBackupTables {
  if (!backupData || !backupData.tables) {
    throw new Error("File backup không hợp lệ hoặc thiếu cấu trúc 'tables'");
  }

  const rawTables = backupData.tables;

  const rawBooks = Array.isArray(rawTables.books) ? rawTables.books : [];
  const rawVatTu = Array.isArray(rawTables.vat_tu) ? rawTables.vat_tu : [];
  const rawMuonTra = Array.isArray(rawTables.muon_tra) ? rawTables.muon_tra : [];
  const rawHoatDong = Array.isArray(rawTables.hoat_dong) ? rawTables.hoat_dong : [];
  const rawBao = Array.isArray(rawTables.bao) ? rawTables.bao : [];
  const rawCapPhatBao = Array.isArray(rawTables.cap_phat_bao) ? rawTables.cap_phat_bao : [];
  const rawPhatThanh = Array.isArray(rawTables.phat_thanh) ? rawTables.phat_thanh : [];
  const rawDonVi = Array.isArray(rawTables.don_vi) ? rawTables.don_vi : [];
  const rawViTri = Array.isArray(rawTables.vi_tri) ? rawTables.vi_tri : [];
  const rawVideos = Array.isArray(rawTables.thuyet_minh_videos) ? rawTables.thuyet_minh_videos : [];

  // 1. Normalize Books & regenerate barcode from ma_so_sach
  const bookCodeByTitle = new Map<string, string>();
  const normalizedBooks = rawBooks.map((row) => {
    const maSo = row.ma_so_sach ? String(row.ma_so_sach).trim() : "";
    const tenSach = row.ten_sach ? String(row.ten_sach).trim() : "";
    const derivedBarcode = maSo ? deriveBarcodeFromBookCode(maSo) : "";

    if (tenSach && maSo) {
      const key = tenSach.toLowerCase();
      if (!bookCodeByTitle.has(key)) {
        bookCodeByTitle.set(key, maSo);
      }
    }

    return {
      ...row,
      ma_so_sach: maSo || null,
      barcode: derivedBarcode || (row.barcode ? String(row.barcode).trim() : null),
      ten_sach: tenSach || "Sách chưa đặt tên",
      tac_gia: row.tac_gia !== undefined && row.tac_gia !== null ? String(row.tac_gia) : "",
      vi_tri: row.vi_tri ? String(row.vi_tri).trim() : null,
      ghi_chu: row.ghi_chu !== undefined && row.ghi_chu !== null ? String(row.ghi_chu) : null,
      ngay_vao_so: normalizeDateField(row.ngay_vao_so) || "2026-01-01",
    };
  });

  // 2. Collect distinct vi_tri from explicit table + books.vi_tri
  const viTriMap = new Map<string, Record<string, unknown>>();
  for (const row of rawViTri) {
    const ten = row.ten ? String(row.ten).trim() : "";
    if (!ten) continue;
    const key = ten.toLowerCase();
    if (!viTriMap.has(key)) {
      viTriMap.set(key, { ...row, ten });
    }
  }
  for (const book of normalizedBooks) {
    const ten = book.vi_tri ? String(book.vi_tri).trim() : "";
    if (!ten) continue;
    const key = ten.toLowerCase();
    if (!viTriMap.has(key)) {
      viTriMap.set(key, { ten });
    }
  }

  // 3. Normalize Vat Tu
  const normalizedVatTu = rawVatTu.map((row): Record<string, unknown> => {
    const hasAllocList = Array.isArray(row.danh_sach_cap_phat) && row.danh_sach_cap_phat.length > 0;
    const soLuong = Math.max(0, Number(row.so_luong) || 0);
    const derivedAllocList = hasAllocList
      ? row.danh_sach_cap_phat
      : parseAllocationFromUnitString(row.don_vi_nhan, soLuong);

    return {
      ...row,
      danh_sach_cap_phat: derivedAllocList ?? null,
    };
  });

  // 4. Collect distinct don_vi from explicit table + cap_phat_bao + vat_tu
  const donViMap = new Map<string, Record<string, unknown>>();
  const addDonViName = (name: string, extra?: Record<string, unknown>) => {
    const cleaned = name.trim();
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (!donViMap.has(key)) {
      donViMap.set(key, extra ? { ...extra, ten: cleaned } : { ten: cleaned });
    }
  };

  for (const row of rawDonVi) {
    if (row.ten) addDonViName(String(row.ten), row);
  }
  for (const cpb of rawCapPhatBao) {
    for (const unit of splitUnitNames(cpb.don_vi)) {
      addDonViName(unit);
    }
  }
  for (const vt of normalizedVatTu) {
    for (const unit of splitUnitNames(vt.don_vi_nhan)) {
      addDonViName(unit);
    }
    if (Array.isArray(vt.danh_sach_cap_phat)) {
      for (const alloc of vt.danh_sach_cap_phat) {
        if (alloc && typeof alloc === "object" && "don_vi" in alloc) {
          for (const unit of splitUnitNames((alloc as { don_vi?: unknown }).don_vi)) {
            addDonViName(unit);
          }
        }
      }
    }
    if (Array.isArray(vt.lich_su_cap_phat)) {
      for (const hist of vt.lich_su_cap_phat) {
        if (hist && typeof hist === "object" && "don_vi" in hist) {
          for (const unit of splitUnitNames((hist as { don_vi?: unknown }).don_vi)) {
            addDonViName(unit);
          }
        }
      }
    }
  }

  // 5. Normalize Bao & Cap phat bao
  const baoIds = new Set<string>();
  const baoIdByName = new Map<string, string>();
  const normalizedBao = rawBao.map((row) => {
    const id = typeof row.id === "string" ? row.id : "";
    const tenBao = row.ten_bao ? String(row.ten_bao).trim() : "";
    if (id) baoIds.add(id);
    if (id && tenBao) baoIdByName.set(tenBao.toLowerCase(), id);
    return { ...row, ten_bao: tenBao };
  });

  const normalizedCapPhatBao = rawCapPhatBao.map((row) => {
    const tenBao = row.ten_bao ? String(row.ten_bao).trim() : "";
    const rawBaoId = typeof row.bao_id === "string" ? row.bao_id : "";
    let resolvedBaoId: string | null = null;
    if (rawBaoId && baoIds.has(rawBaoId)) {
      resolvedBaoId = rawBaoId;
    } else if (tenBao) {
      resolvedBaoId = baoIdByName.get(tenBao.toLowerCase()) ?? null;
    }
    return {
      ...row,
      ten_bao: tenBao,
      bao_id: resolvedBaoId,
      ngay_dang_ky: normalizeDateField(row.ngay_dang_ky) || "2026-01-01",
    };
  });

  // 6. Normalize Muon Tra (backfill ma_so_sach from matched book title + uniformize optional fields)
  const normalizedMuonTra = rawMuonTra.map((row) => {
    const tenSach = row.ten_sach ? String(row.ten_sach).trim() : "";
    const existingCode = row.ma_so_sach ? String(row.ma_so_sach).trim() : "";
    const matchedCode =
      existingCode || (tenSach ? bookCodeByTitle.get(tenSach.toLowerCase()) || "" : "");

    return {
      ...row,
      ten_sach: tenSach,
      ma_so_sach: matchedCode || null,
      ma_the: row.ma_the ? String(row.ma_the).trim() : null,
      thoi_gian_muon: normalizeDateField(row.thoi_gian_muon),
      thoi_gian_tra: normalizeDateField(row.thoi_gian_tra),
      ky_ten: row.ky_ten ? String(row.ky_ten).trim() : null,
      ghi_chu: row.ghi_chu !== undefined && row.ghi_chu !== null ? String(row.ghi_chu) : null,
    };
  });

  // 7. Normalize Hoat Dong timestamps
  const normalizedHoatDong = rawHoatDong.map((row) => ({
    ...row,
    thoi_gian: normalizeDateTimeField(row.thoi_gian) || new Date().toISOString(),
    thoi_gian_ket_thuc: normalizeDateTimeField(row.thoi_gian_ket_thuc),
  }));

  // 8. Normalize Phat Thanh defaults
  const normalizedPhatThanh = rawPhatThanh.map((row) => {
    const tuanNum = Math.min(5, Math.max(1, Number(row.tuan) || 1));
    const thangNum = Math.min(12, Math.max(1, Number(row.thang) || 1));
    const namNum = Number(row.nam) || new Date().getFullYear();
    return {
      ...row,
      tuan: tuanNum,
      thang: thangNum,
      nam: namNum,
      gio_phat: row.gio_phat ? String(row.gio_phat).trim() : null,
      kich_hoat_tu_dong:
        row.kich_hoat_tu_dong !== undefined && row.kich_hoat_tu_dong !== null
          ? Boolean(row.kich_hoat_tu_dong)
          : Boolean(row.gio_phat),
      storage_path: row.storage_path ? String(row.storage_path) : null,
    };
  });

  // 9. Strip transient fields on thuyet_minh_videos if present
  const normalizedVideos = rawVideos.map((row) => {
    const copy = { ...row };
    delete copy.video_data_url;
    delete copy.storage_mode;
    delete copy.is_chunked;
    return copy;
  });

  return {
    don_vi: Array.from(donViMap.values()),
    vi_tri: Array.from(viTriMap.values()),
    books: normalizedBooks,
    vat_tu: normalizedVatTu,
    bao: normalizedBao,
    cap_phat_bao: normalizedCapPhatBao,
    muon_tra: normalizedMuonTra,
    hoat_dong: normalizedHoatDong,
    phat_thanh: normalizedPhatThanh,
    thuyet_minh_videos: normalizedVideos,
  };
}

export async function fetchSystemData(): Promise<SystemBackupData> {
  const [
    booksRes,
    vatTuRes,
    muonTraRes,
    hoatDongRes,
    baoRes,
    capPhatBaoRes,
    phatThanhRes,
    donViRes,
    viTriRes,
    videosRes,
  ] = await Promise.all([
    db.from("books").select("*"),
    db.from("vat_tu").select("*"),
    db.from("muon_tra").select("*"),
    db.from("hoat_dong").select("*"),
    db.from("bao").select("*"),
    db.from("cap_phat_bao").select("*"),
    db.from("phat_thanh").select("*"),
    db.from("don_vi").select("*"),
    db.from("vi_tri").select("*"),
    db.from("thuyet_minh_videos").select("*"),
  ]);

  if (booksRes.error) throw booksRes.error;
  if (vatTuRes.error) throw vatTuRes.error;
  if (muonTraRes.error) throw muonTraRes.error;
  if (hoatDongRes.error) throw hoatDongRes.error;
  if (baoRes.error) throw baoRes.error;
  if (capPhatBaoRes.error) throw capPhatBaoRes.error;
  if (phatThanhRes.error) throw phatThanhRes.error;

  return {
    version: "2.0",
    createdAt: new Date().toISOString(),
    system: "Hệ thống quản lý Phòng Hồ Chí Minh",
    tables: {
      books: booksRes.data || [],
      vat_tu: vatTuRes.data || [],
      muon_tra: muonTraRes.data || [],
      hoat_dong: hoatDongRes.data || [],
      bao: baoRes.data || [],
      cap_phat_bao: capPhatBaoRes.data || [],
      phat_thanh: phatThanhRes.data || [],
      don_vi: donViRes.data || [],
      vi_tri: viTriRes.data || [],
      thuyet_minh_videos: videosRes.data || [],
    },
  };
}

export function exportBackupToJSON(backupData: SystemBackupData, customFileName?: string) {
  const filename =
    customFileName || `backup-he-thong-phong-hcm-${format(new Date(), "yyyy-MM-dd_HH-mm")}.json`;
  const jsonStr = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportBackupToExcel(backupData: SystemBackupData, customFileName?: string) {
  const filename =
    customFileName || `backup-he-thong-phong-hcm-${format(new Date(), "yyyy-MM-dd_HH-mm")}`;
  const wb = XLSX.utils.book_new();

  const sheetMappings: { key: keyof SystemBackupData["tables"]; sheetName: string }[] = [
    { key: "books", sheetName: "Sách" },
    { key: "vat_tu", sheetName: "Vật tư" },
    { key: "muon_tra", sheetName: "Mượn trả" },
    { key: "hoat_dong", sheetName: "Hoạt động" },
    { key: "bao", sheetName: "Tên báo" },
    { key: "cap_phat_bao", sheetName: "Cấp phát báo" },
    { key: "phat_thanh", sheetName: "Phát thanh" },
    { key: "don_vi", sheetName: "Đơn vị" },
    { key: "vi_tri", sheetName: "Vị trí" },
  ];

  sheetMappings.forEach(({ key, sheetName }) => {
    const rows = backupData.tables[key] || [];
    const cleanedRows = rows.map((row) => {
      const cleanedRow: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        if (typeof v === "string" && (v.startsWith("data:") || v.length > 30000)) {
          if (k === "file_url" && row.file_name) {
            cleanedRow[k] = `[File âm thanh: ${String(row.file_name)}]`;
          } else {
            cleanedRow[k] = `[Dữ liệu đính kèm Base64 - Dùng file Backup JSON để giữ nguyên 100%]`;
          }
        } else {
          cleanedRow[k] = v;
        }
      }
      return cleanedRow;
    });

    const ws = XLSX.utils.json_to_sheet(
      cleanedRows.length > 0 ? cleanedRows : [{ Status: "Chưa có dữ liệu" }],
    );
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export async function restoreSystemBackup(
  backupData: SystemBackupData,
  onProgress?: (status: string) => void,
): Promise<{ restoredCount: number }> {
  onProgress?.("Đang chuẩn hóa dữ liệu từ bản sao lưu...");
  const normalized = normalizeBackupForRestore(backupData);
  let totalRestored = 0;

  if (normalized.don_vi.length > 0) {
    onProgress?.(`Đang đồng bộ ${normalized.don_vi.length} đơn vị...`);
    await upsertInChunks("don_vi", normalized.don_vi, "ten", 100);
    totalRestored += normalized.don_vi.length;
  }

  if (normalized.vi_tri.length > 0) {
    onProgress?.(`Đang đồng bộ ${normalized.vi_tri.length} vị trí lưu trữ...`);
    await upsertInChunks("vi_tri", normalized.vi_tri, "ten", 100);
    totalRestored += normalized.vi_tri.length;
  }

  if (normalized.books.length > 0) {
    onProgress?.(`Đang nhập ${normalized.books.length} sách & tạo mã barcode...`);
    await upsertInChunks("books", normalized.books, "id", 200);
    totalRestored += normalized.books.length;
  }

  if (normalized.vat_tu.length > 0) {
    onProgress?.(`Đang nhập ${normalized.vat_tu.length} vật tư...`);
    await upsertInChunks("vat_tu", normalized.vat_tu, "id", 50);
    totalRestored += normalized.vat_tu.length;
  }

  if (normalized.bao.length > 0) {
    onProgress?.(`Đang nhập ${normalized.bao.length} đầu báo...`);
    await upsertInChunks("bao", normalized.bao, "id", 100);
    totalRestored += normalized.bao.length;
  }

  if (normalized.cap_phat_bao.length > 0) {
    onProgress?.(`Đang nhập ${normalized.cap_phat_bao.length} lượt cấp phát báo...`);
    await upsertInChunks("cap_phat_bao", normalized.cap_phat_bao, "id", 200);
    totalRestored += normalized.cap_phat_bao.length;
  }

  if (normalized.muon_tra.length > 0) {
    onProgress?.(`Đang nhập ${normalized.muon_tra.length} phiếu mượn trả...`);
    await upsertInChunks("muon_tra", normalized.muon_tra, "id", 200);
    totalRestored += normalized.muon_tra.length;
  }

  if (normalized.hoat_dong.length > 0) {
    onProgress?.(`Đang nhập ${normalized.hoat_dong.length} hoạt động...`);
    await upsertInChunks("hoat_dong", normalized.hoat_dong, "id", 200);
    totalRestored += normalized.hoat_dong.length;
  }

  if (normalized.phat_thanh.length > 0) {
    const processedBroadcasts: Record<string, unknown>[] = [];
    for (let i = 0; i < normalized.phat_thanh.length; i++) {
      const row = { ...normalized.phat_thanh[i] };
      const rawUrl = typeof row.file_url === "string" ? row.file_url.trim() : "";

      if (rawUrl.startsWith("data:")) {
        onProgress?.(
          `Đang tải file âm thanh (${i + 1}/${normalized.phat_thanh.length}): ${String(row.file_name || row.tieu_de || "audio.mp3")}...`,
        );
        const uploaded = await uploadBroadcastDataUrlToSupabase(
          rawUrl,
          typeof row.file_name === "string" ? row.file_name : null,
        );
        row.storage_path = uploaded.storage_path;
        row.file_url = uploaded.file_url;
        row.file_name = uploaded.file_name;
      }

      processedBroadcasts.push(row);
    }

    onProgress?.(`Đang lưu ${processedBroadcasts.length} bản tin phát thanh...`);
    await upsertInChunks("phat_thanh", processedBroadcasts, "id", 10);
    totalRestored += processedBroadcasts.length;
  }

  if (normalized.thuyet_minh_videos.length > 0) {
    onProgress?.(`Đang nhập ${normalized.thuyet_minh_videos.length} video thuyết minh...`);
    await upsertInChunks("thuyet_minh_videos", normalized.thuyet_minh_videos, "id", 50);
    totalRestored += normalized.thuyet_minh_videos.length;
  }

  return { restoredCount: totalRestored };
}
