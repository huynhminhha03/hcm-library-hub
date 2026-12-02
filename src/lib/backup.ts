import { db } from "@/lib/db";
import * as XLSX from "xlsx";
import { format } from "date-fns";

export interface SystemBackupData {
  version: string;
  createdAt: string;
  system: string;
  tables: {
    books: any[];
    vat_tu: any[];
    muon_tra: any[];
    hoat_dong: any[];
    bao: any[];
    cap_phat_bao: any[];
    phat_thanh: any[];
  };
}

export async function fetchSystemData(): Promise<SystemBackupData> {
  const [booksRes, vatTuRes, muonTraRes, hoatDongRes, baoRes, capPhatBaoRes, phatThanhRes] =
    await Promise.all([
      db.from("books").select("*"),
      db.from("vat_tu").select("*"),
      db.from("muon_tra").select("*"),
      db.from("hoat_dong").select("*"),
      db.from("bao").select("*"),
      db.from("cap_phat_bao").select("*"),
      db.from("phat_thanh").select("*"),
    ]);

  if (booksRes.error) throw booksRes.error;
  if (vatTuRes.error) throw vatTuRes.error;
  if (muonTraRes.error) throw muonTraRes.error;
  if (hoatDongRes.error) throw hoatDongRes.error;
  if (baoRes.error) throw baoRes.error;
  if (capPhatBaoRes.error) throw capPhatBaoRes.error;
  if (phatThanhRes.error) throw phatThanhRes.error;

  return {
    version: "1.0",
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
  ];

  sheetMappings.forEach(({ key, sheetName }) => {
    const rows = backupData.tables[key] || [];
    const cleanedRows = rows.map((row) => {
      const cleanedRow: Record<string, any> = {};
      for (const [k, v] of Object.entries(row)) {
        if (typeof v === "string" && (v.startsWith("data:") || v.length > 30000)) {
          if (k === "file_url" && row.file_name) {
            cleanedRow[k] = `[File âm thanh: ${row.file_name}]`;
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
): Promise<{ restoredCount: number }> {
  if (!backupData.tables) {
    throw new Error("File backup không hợp lệ hoặc thiếu cấu trúc 'tables'");
  }

  const { books, vat_tu, muon_tra, hoat_dong, bao, cap_phat_bao, phat_thanh } = backupData.tables;
  let totalRestored = 0;

  if (books && books.length > 0) {
    const { error } = await db.from("books").upsert(books);
    if (error) throw error;
    totalRestored += books.length;
  }

  if (vat_tu && vat_tu.length > 0) {
    const { error } = await db.from("vat_tu").upsert(vat_tu);
    if (error) throw error;
    totalRestored += vat_tu.length;
  }

  if (bao && bao.length > 0) {
    const { error } = await db.from("bao").upsert(bao);
    if (error) throw error;
    totalRestored += bao.length;
  }

  if (cap_phat_bao && cap_phat_bao.length > 0) {
    const { error } = await db.from("cap_phat_bao").upsert(cap_phat_bao);
    if (error) throw error;
    totalRestored += cap_phat_bao.length;
  }

  if (muon_tra && muon_tra.length > 0) {
    const { error } = await db.from("muon_tra").upsert(muon_tra);
    if (error) throw error;
    totalRestored += muon_tra.length;
  }

  if (hoat_dong && hoat_dong.length > 0) {
    const { error } = await db.from("hoat_dong").upsert(hoat_dong);
    if (error) throw error;
    totalRestored += hoat_dong.length;
  }

  if (phat_thanh && phat_thanh.length > 0) {
    const { error } = await db.from("phat_thanh").upsert(phat_thanh);
    if (error) throw error;
    totalRestored += phat_thanh.length;
  }

  return { restoredCount: totalRestored };
}
