import * as XLSX from "xlsx";

export function exportToExcel<T extends Record<string, unknown>>(
  rows: T[],
  filename: string,
  sheetName = "Sheet1",
) {
  const sanitizedRows = rows.map((row) => {
    const cleanedRow: Record<string, any> = {};
    for (const [k, v] of Object.entries(row)) {
      if (typeof v === "string" && v.length > 30000) {
        cleanedRow[k] = v.slice(0, 30000) + "… [Đã cắt bớt do giới hạn ô Excel]";
      } else {
        cleanedRow[k] = v;
      }
    }
    return cleanedRow;
  });

  const ws = XLSX.utils.json_to_sheet(sanitizedRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function downloadExcelTemplate(
  sampleRows: Record<string, any>[],
  filename: string,
  sheetName = "Mau_Nhap_Lieu",
) {
  exportToExcel(sampleRows, filename, sheetName);
}

export async function readExcelFile(file: File): Promise<Record<string, any>[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array", cellDates: true });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          resolve([]);
          return;
        }
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: "" });
        resolve(json);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
}

export function normalizeHeader(key: string): string {
  return key
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-z0-9]/g, "");
}

export function parseExcelDate(val: any): string | null {
  if (val === null || val === undefined || val === "") return null;

  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  if (typeof val === "number") {
    try {
      const parsedDate = XLSX.SSF.parse_date_code(val);
      if (parsedDate && parsedDate.y && parsedDate.m && parsedDate.d) {
        const y = parsedDate.y;
        const m = String(parsedDate.m).padStart(2, "0");
        const d = String(parsedDate.d).padStart(2, "0");
        return `${y}-${m}-${d}`;
      }
    } catch {
      // Fallback
    }
  }

  const str = String(val).trim();
  if (!str || str === "—" || str === "–" || str === "-") return null;

  // If already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  // If DD/MM/YYYY or DD-MM-YYYY
  const dmYMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmYMatch) {
    const d = dmYMatch[1].padStart(2, "0");
    const m = dmYMatch[2].padStart(2, "0");
    const y = dmYMatch[3];
    return `${y}-${m}-${d}`;
  }

  // ISO string with T
  if (str.includes("T")) {
    const datePart = str.split("T")[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return datePart;
  }

  return str;
}
