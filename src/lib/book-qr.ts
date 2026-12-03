import { deriveBarcodeFromBookCode } from "@/lib/barcode";

export interface BookLookupItem {
  id: string;
  ten_sach: string;
  tac_gia?: string | null;
  ma_so_sach?: string | null;
  barcode?: string | null;
  vi_tri?: string | null;
}

/**
 * Extracts a candidate book code (and optional title hint) from raw QR/barcode text.
 * Supports plain codes, JSON payloads, and URLs with query params or path segments.
 */
export function extractBookCodeFromScan(rawValue: string): { code: string; titleHint?: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) return { code: "" };

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      const candidate =
        parsed.ma_so_sach ?? parsed.ma_sach ?? parsed.barcode ?? parsed.code ?? parsed.id;
      const titleCandidate = parsed.ten_sach ?? parsed.title;
      return {
        code: candidate ? String(candidate).trim() : trimmed,
        titleHint: titleCandidate ? String(titleCandidate).trim() : undefined,
      };
    }
  } catch {
    // Not a JSON payload; try URL parsing next.
  }

  try {
    const url = new URL(trimmed);
    const paramCode =
      url.searchParams.get("ma_so_sach") ||
      url.searchParams.get("ma_sach") ||
      url.searchParams.get("barcode") ||
      url.searchParams.get("code") ||
      url.searchParams.get("id");
    const titleHint =
      url.searchParams.get("ten_sach") || url.searchParams.get("title") || undefined;
    const pathSegment = url.pathname.split("/").filter(Boolean).pop();

    return {
      code: (paramCode || pathSegment || trimmed).trim(),
      titleHint: titleHint?.trim() || undefined,
    };
  } catch {
    // Plain code string.
  }

  return { code: trimmed };
}

/**
 * Finds a registered book matching the scanned QR/barcode payload.
 */
export function findBookByScannedValue<T extends BookLookupItem>(
  books: T[],
  rawValue: string,
): { book: T | null; extractedCode: string } {
  const { code, titleHint } = extractBookCodeFromScan(rawValue);
  const normalized = code.trim().toLowerCase();

  if (!normalized && !titleHint) {
    return { book: null, extractedCode: "" };
  }

  const byCode = books.find((item) => {
    if (!normalized) return false;
    return (
      item.id.trim().toLowerCase() === normalized ||
      (item.ma_so_sach || "").trim().toLowerCase() === normalized ||
      (item.barcode || "").trim().toLowerCase() === normalized ||
      deriveBarcodeFromBookCode(item.ma_so_sach || "").toLowerCase() === normalized
    );
  });

  if (byCode) {
    return { book: byCode, extractedCode: code };
  }

  const normalizedTitle = (titleHint || code).trim().toLowerCase();
  if (normalizedTitle) {
    const byTitle = books.find((item) => item.ten_sach.trim().toLowerCase() === normalizedTitle);
    if (byTitle) {
      return { book: byTitle, extractedCode: code || titleHint || "" };
    }
  }

  return { book: null, extractedCode: code || titleHint || rawValue.trim() };
}
