import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { AlertTriangle, Barcode, Printer, Sparkles, CheckCircle2 } from "lucide-react";
import { generateUniqueEan13Barcode, renderBarcodeSvgMarkup } from "@/lib/barcode";
import { BookBarcodeSvg } from "@/components/book-barcode-svg";

export interface PrintableBookItem {
  id: string;
  ten_sach: string;
  ma_so_sach?: string | null;
  barcode?: string | null;
}

interface LabelSizePreset {
  id: "31.35x22.85" | "31.9x26" | "29.8x21" | "custom";
  label: string;
  hint: string;
  widthMm: number;
  heightMm: number;
}

const LABEL_PRESETS: LabelSizePreset[] = [
  {
    id: "31.35x22.85",
    label: "31,35 × 22,85 mm (Khuyên dùng)",
    hint: "Chuẩn tem thư viện ~85% EAN-13, quét rất nhạy",
    widthMm: 31.35,
    heightMm: 22.85,
  },
  {
    id: "31.9x26",
    label: "31,9 × 26 mm (Thoáng chữ)",
    hint: "Chiều cao lớn hơn, hiển thị tên sách rõ hơn",
    widthMm: 31.9,
    heightMm: 26,
  },
  {
    id: "29.8x21",
    label: "29,8 × 21 mm (Tối thiểu)",
    hint: "Ngưỡng tối thiểu để máy quét đọc ổn định",
    widthMm: 29.8,
    heightMm: 21,
  },
  {
    id: "custom",
    label: "Tùy chỉnh kích thước (mm)",
    hint: "Nhập chiều rộng & chiều cao theo cuộn/tờ tem của bạn",
    widthMm: 31.35,
    heightMm: 22.85,
  },
];

const MIN_RECOMMENDED_WIDTH_MM = 29.8;
const MIN_RECOMMENDED_HEIGHT_MM = 21;

interface BookBarcodePrintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  books: PrintableBookItem[];
  allExistingBarcodes: string[];
  onAssignBarcodes?: (updates: Array<{ id: string; barcode: string }>) => Promise<void>;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMm(val: number): string {
  return Number.isInteger(val)
    ? String(val)
    : val
        .toFixed(2)
        .replace(/\.?0+$/, "")
        .replace(".", ",");
}

export function BookBarcodePrintDialog({
  open,
  onOpenChange,
  books,
  allExistingBarcodes,
  onAssignBarcodes,
}: BookBarcodePrintDialogProps) {
  const [presetId, setPresetId] = useState<LabelSizePreset["id"]>("31.35x22.85");
  const [customWidthInput, setCustomWidthInput] = useState("31.35");
  const [customHeightInput, setCustomHeightInput] = useState("22.85");
  const [paperMode, setPaperMode] = useState<"a4" | "thermal">("a4");
  const [copiesPerBook, setCopiesPerBook] = useState(1);
  const [gapMm, setGapMm] = useState(2.5);
  const [showOrgName, setShowOrgName] = useState(true);
  const [showBookTitle, setShowBookTitle] = useState(true);
  const [showBookCode, setShowBookCode] = useState(true);
  const [showCutBorder, setShowCutBorder] = useState(true);
  const [assignedMap, setAssignedMap] = useState<Record<string, string>>({});
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    if (open) {
      setAssignedMap({});
    }
  }, [open, books]);

  const widthMm = useMemo(() => {
    if (presetId !== "custom") {
      return LABEL_PRESETS.find((p) => p.id === presetId)?.widthMm ?? 31.35;
    }
    const parsed = Number(customWidthInput.replace(",", "."));
    return Number.isFinite(parsed) && parsed > 10 ? parsed : 31.35;
  }, [presetId, customWidthInput]);

  const heightMm = useMemo(() => {
    if (presetId !== "custom") {
      return LABEL_PRESETS.find((p) => p.id === presetId)?.heightMm ?? 22.85;
    }
    const parsed = Number(customHeightInput.replace(",", "."));
    return Number.isFinite(parsed) && parsed > 10 ? parsed : 22.85;
  }, [presetId, customHeightInput]);

  const isBelowMinimum =
    widthMm < MIN_RECOMMENDED_WIDTH_MM - 0.01 || heightMm < MIN_RECOMMENDED_HEIGHT_MM - 0.01;

  const resolvedBooks = useMemo(() => {
    return books.map((b) => {
      const code = (assignedMap[b.id] ?? b.barcode ?? "").trim();
      return {
        ...b,
        resolvedBarcode: code,
      };
    });
  }, [books, assignedMap]);

  const missingBooks = useMemo(
    () => resolvedBooks.filter((b) => !b.resolvedBarcode),
    [resolvedBooks],
  );
  const printableBooks = useMemo(
    () => resolvedBooks.filter((b) => Boolean(b.resolvedBarcode)),
    [resolvedBooks],
  );

  const safeCopies = Math.max(1, Math.min(50, Math.floor(copiesPerBook) || 1));
  const totalLabelsCount = printableBooks.length * safeCopies;

  const a4Estimate = useMemo(() => {
    const usableW = 210 - 16; // 8mm left/right page margins
    const usableH = 297 - 16; // 8mm top/bottom page margins
    const cols = Math.max(1, Math.floor((usableW + gapMm) / (widthMm + gapMm)));
    const rows = Math.max(1, Math.floor((usableH + gapMm) / (heightMm + gapMm)));
    return { cols, rows, perPage: cols * rows };
  }, [widthMm, heightMm, gapMm]);

  async function handleAutoAssignMissing() {
    if (missingBooks.length === 0) return;
    setAssigning(true);
    try {
      const usedSet = new Set<string>(
        allExistingBarcodes.map((b) => b.trim().toLowerCase()).filter(Boolean),
      );
      for (const val of Object.values(assignedMap)) {
        if (val.trim()) usedSet.add(val.trim().toLowerCase());
      }

      const updates: Array<{ id: string; barcode: string }> = [];
      const nextMap: Record<string, string> = { ...assignedMap };

      for (const book of missingBooks) {
        const nextCode = generateUniqueEan13Barcode(usedSet);
        usedSet.add(nextCode.toLowerCase());
        nextMap[book.id] = nextCode;
        updates.push({ id: book.id, barcode: nextCode });
      }

      if (onAssignBarcodes) {
        await onAssignBarcodes(updates);
      }
      setAssignedMap(nextMap);
      toast.success(`Đã tự sinh & lưu ${updates.length} mã barcode mới`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể lưu barcode mới";
      toast.error(msg);
    } finally {
      setAssigning(false);
    }
  }

  function handlePrint() {
    if (printableBooks.length === 0) {
      toast.error("Chưa có sách nào có mã barcode để in. Hãy bấm 'Tự sinh & lưu barcode'.");
      return;
    }

    const items: Array<{
      ten_sach: string;
      ma_so_sach: string;
      barcode: string;
    }> = [];

    for (const b of printableBooks) {
      for (let c = 0; c < safeCopies; c++) {
        items.push({
          ten_sach: b.ten_sach,
          ma_so_sach: (b.ma_so_sach || "").trim(),
          barcode: b.resolvedBarcode,
        });
      }
    }

    const compactHeight = heightMm < 23;
    const headerFontPt = compactHeight ? 4.6 : 5.2;
    const titleFontPt = compactHeight ? 5.2 : 6;
    const paddingMm = compactHeight ? "0.9mm 1.3mm" : "1.1mm 1.5mm";

    const labelsHtml = items
      .map((item) => {
        const svgMarkup = renderBarcodeSvgMarkup(item.barcode, {
          showText: true,
          barHeight: 42,
          guardExtra: 5,
          fontSize: 9,
        });

        const showHeaderRow = showOrgName || (showBookCode && Boolean(item.ma_so_sach));
        const headerHtml = showHeaderRow
          ? `<div class="lbl-meta">
               <span class="lbl-org">${showOrgName ? "Phòng Hồ Chí Minh" : ""}</span>
               ${showBookCode && item.ma_so_sach ? `<span class="lbl-code">${escapeHtml(item.ma_so_sach)}</span>` : ""}
             </div>`
          : "";

        const titleHtml = showBookTitle
          ? `<div class="lbl-title">${escapeHtml(item.ten_sach)}</div>`
          : "";

        return `<div class="barcode-label">
          ${headerHtml}
          ${titleHtml}
          <div class="lbl-svg">${svgMarkup}</div>
        </div>`;
      })
      .join("");

    const pageCss =
      paperMode === "thermal"
        ? `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
           body { margin: 0; padding: 0; }
           .sheet { display: block; }
           .barcode-label {
             page-break-after: always;
             break-after: page;
             border: none !important;
           }
           .barcode-label:last-child {
             page-break-after: auto;
             break-after: auto;
           }`
        : `@page { size: A4 portrait; margin: 8mm; }
           body { margin: 0; padding: 0; }
           .sheet {
             display: flex;
             flex-wrap: wrap;
             align-content: flex-start;
             gap: ${gapMm}mm;
           }
           .barcode-label {
             border: ${showCutBorder ? "0.2mm dashed #94a3b8" : "0.15mm solid transparent"};
             break-inside: avoid;
             page-break-inside: avoid;
           }`;

    const htmlDoc = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>In tem Barcode sách</title>
<style>
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  ${pageCss}
  body {
    background: #ffffff;
    color: #000000;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
  }
  .barcode-label {
    width: ${widthMm}mm;
    height: ${heightMm}mm;
    padding: ${paddingMm};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    background: #ffffff;
  }
  .lbl-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1mm;
    font-size: ${headerFontPt}pt;
    line-height: 1.1;
    color: #334155;
    flex-shrink: 0;
  }
  .lbl-org {
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .lbl-code {
    font-family: "Courier New", monospace;
    font-weight: 700;
    color: #000000;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .lbl-title {
    font-size: ${titleFontPt}pt;
    font-weight: 700;
    line-height: 1.15;
    color: #000000;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin: 0.35mm 0 0.4mm;
    flex-shrink: 0;
  }
  .lbl-svg {
    flex: 1 1 auto;
    min-height: 0;
    width: 100%;
    display: flex;
    align-items: stretch;
    justify-content: center;
  }
</style>
</head>
<body>
  <div class="sheet">${labelsHtml}</div>
</body>
</html>`;

    const existingFrame = document.getElementById("book-barcode-print-iframe");
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "book-barcode-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.setAttribute("aria-hidden", "true");
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!frameDoc || !iframe.contentWindow) {
      iframe.remove();
      toast.error("Không thể khởi tạo khung in.");
      return;
    }

    frameDoc.open();
    frameDoc.write(htmlDoc);
    frameDoc.close();

    const printWin = iframe.contentWindow;
    const cleanup = () => {
      setTimeout(() => {
        iframe.remove();
      }, 400);
    };

    printWin.addEventListener("afterprint", cleanup, { once: true });

    window.setTimeout(() => {
      try {
        printWin.focus();
        printWin.print();
      } catch {
        toast.error("Trình duyệt không mở được hộp thoại in.");
        cleanup();
      }
    }, 80);
  }

  const previewSample = printableBooks[0] ?? resolvedBooks[0];
  // Display scale factor for screen preview (1 mm ~ 5.2 px so 31.35mm looks clear at ~163px)
  const previewScale = 5.2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Printer className="h-5 w-5 text-primary" />
            In tem Barcode sách
          </DialogTitle>
          <DialogDescription>
            Chuẩn tem thư viện ({formatMm(widthMm)} × {formatMm(heightMm)} mm) dùng được cho cả giấy
            A4 cắt tem và máy in tem nhiệt.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Missing barcodes warning & 1-click generate */}
          {missingBooks.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    Có {missingBooks.length} / {books.length} sách chưa có mã barcode
                  </div>
                  <div className="text-muted-foreground mt-0.5">
                    Bấm nút bên cạnh để tự sinh mã EAN-13 duy nhất và lưu vào sổ trước khi in.
                  </div>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleAutoAssignMissing}
                disabled={assigning}
                className="shrink-0 gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {assigning ? "Đang tạo..." : `Tự sinh & lưu (${missingBooks.length})`}
              </Button>
            </div>
          )}

          {missingBooks.length === 0 && books.length > 0 && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                Tất cả {printableBooks.length} sách đã sẵn sàng mã barcode để in ({totalLabelsCount}{" "}
                tem).
              </span>
              {paperMode === "a4" && (
                <Badge variant="outline" className="text-[11px] bg-background">
                  ~{a4Estimate.perPage} tem/tờ A4 ({a4Estimate.cols}×{a4Estimate.rows})
                </Badge>
              )}
            </div>
          )}

          {/* Print configuration grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3 rounded-lg border p-3.5 bg-muted/20">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Kích thước tem vật lý</Label>
                <Select
                  value={presetId}
                  onValueChange={(v) => {
                    const nextId = v as LabelSizePreset["id"];
                    setPresetId(nextId);
                    const found = LABEL_PRESETS.find((p) => p.id === nextId);
                    if (found && nextId !== "custom") {
                      setCustomWidthInput(String(found.widthMm));
                      setCustomHeightInput(String(found.heightMm));
                    }
                  }}
                >
                  <SelectTrigger className="bg-background h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LABEL_PRESETS.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        <div className="flex flex-col">
                          <span className="font-medium text-xs">{p.label}</span>
                          <span className="text-[10px] text-muted-foreground">{p.hint}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {presetId === "custom" && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Chiều rộng (mm)</Label>
                    <Input
                      type="number"
                      step="0.05"
                      min={15}
                      max={100}
                      className="h-8 text-xs bg-background"
                      value={customWidthInput}
                      onChange={(e) => setCustomWidthInput(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Chiều cao (mm)</Label>
                    <Input
                      type="number"
                      step="0.05"
                      min={12}
                      max={80}
                      className="h-8 text-xs bg-background"
                      value={customHeightInput}
                      onChange={(e) => setCustomHeightInput(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {isBelowMinimum && (
                <div className="rounded-md bg-destructive/10 border border-destructive/30 px-2.5 py-2 text-[11px] text-destructive flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    Kích thước nhỏ hơn mức tối thiểu khuyến nghị (<strong>29,8 × 21 mm</strong>),
                    máy quét mã vạch có thể đọc thiếu ổn định.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Loại giấy / Máy in</Label>
                  <Select
                    value={paperMode}
                    onValueChange={(v) => setPaperMode(v as "a4" | "thermal")}
                  >
                    <SelectTrigger className="bg-background h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="a4">Giấy A4 nhiều tem</SelectItem>
                      <SelectItem value="thermal">Máy in tem nhiệt (1 tem/trang)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Số tem / mỗi sách</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    className="h-9 text-xs bg-background"
                    value={copiesPerBook}
                    onChange={(e) =>
                      setCopiesPerBook(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                    }
                  />
                </div>
              </div>

              {paperMode === "a4" && (
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">
                    Khoảng cách giữa các tem trên giấy A4 (mm)
                  </Label>
                  <Input
                    type="number"
                    step="0.5"
                    min={0}
                    max={15}
                    className="h-8 text-xs bg-background w-32"
                    value={gapMm}
                    onChange={(e) =>
                      setGapMm(Math.max(0, Math.min(15, Number(e.target.value) || 0)))
                    }
                  />
                </div>
              )}

              <div className="pt-1 space-y-2 border-t">
                <Label className="text-xs font-semibold block">Thông tin hiển thị trên tem</Label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={showBookTitle}
                      onCheckedChange={(c) => setShowBookTitle(Boolean(c))}
                    />
                    <span>Tên sách</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={showBookCode}
                      onCheckedChange={(c) => setShowBookCode(Boolean(c))}
                    />
                    <span>Mã số sách</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={showOrgName}
                      onCheckedChange={(c) => setShowOrgName(Boolean(c))}
                    />
                    <span>Phòng Hồ Chí Minh</span>
                  </label>
                  {paperMode === "a4" && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={showCutBorder}
                        onCheckedChange={(c) => setShowCutBorder(Boolean(c))}
                      />
                      <span>Viền cắt nét đứt</span>
                    </label>
                  )}
                </div>
              </div>
            </div>

            {/* Live label preview & book list */}
            <div className="space-y-3 rounded-lg border p-3.5 bg-muted/10 flex flex-col">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Barcode className="h-3.5 w-3.5 text-primary" />
                  Xem trước tem mẫu ({formatMm(widthMm)} × {formatMm(heightMm)} mm)
                </Label>
                <Badge variant="secondary" className="text-[10px]">
                  EAN-13 / Code128
                </Badge>
              </div>

              <div className="flex-1 min-h-[145px] flex items-center justify-center rounded-md border border-dashed bg-slate-100/70 dark:bg-slate-900/40 p-4">
                {previewSample && previewSample.resolvedBarcode ? (
                  <div
                    className="bg-white text-black shadow-sm flex flex-col justify-between overflow-hidden"
                    style={{
                      width: `${Math.round(widthMm * previewScale)}px`,
                      height: `${Math.round(heightMm * previewScale)}px`,
                      padding: heightMm < 23 ? "4px 6px" : "5px 7px",
                      border: showCutBorder ? "1px dashed #94a3b8" : "1px solid #e2e8f0",
                    }}
                  >
                    {(showOrgName || (showBookCode && previewSample.ma_so_sach)) && (
                      <div className="flex items-center justify-between gap-1 text-[8px] leading-none text-slate-700 shrink-0">
                        <span className="font-bold uppercase truncate">
                          {showOrgName ? "PHÒNG HỒ CHÍ MINH" : ""}
                        </span>
                        {showBookCode && previewSample.ma_so_sach && (
                          <span className="font-mono font-bold text-black shrink-0">
                            {previewSample.ma_so_sach}
                          </span>
                        )}
                      </div>
                    )}
                    {showBookTitle && (
                      <div className="text-[9px] font-bold leading-tight text-black truncate my-0.5 shrink-0">
                        {previewSample.ten_sach}
                      </div>
                    )}
                    <div className="flex-1 min-h-0 w-full">
                      <BookBarcodeSvg
                        value={previewSample.resolvedBarcode}
                        showText
                        barHeight={42}
                        guardExtra={5}
                        fontSize={9}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="text-center text-xs text-muted-foreground space-y-1">
                    <Barcode className="h-7 w-7 mx-auto opacity-40" />
                    <p>Sách đang chọn chưa có mã barcode.</p>
                    <p className="text-[11px]">Bấm "Tự sinh & lưu" ở trên để tạo mã ngay.</p>
                  </div>
                )}
              </div>

              {/* Target list summary */}
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                  <span>Danh sách in ({books.length} đầu sách)</span>
                  <span>Tổng cộng: {totalLabelsCount} tem</span>
                </div>
                <div className="max-h-28 overflow-y-auto rounded-md border bg-background divide-y text-xs">
                  {resolvedBooks.map((b) => (
                    <div
                      key={b.id}
                      className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{b.ten_sach}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {b.ma_so_sach || "Không mã số"}
                        </div>
                      </div>
                      {b.resolvedBarcode ? (
                        <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                          {b.resolvedBarcode}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] shrink-0 border-amber-500/40 text-amber-700 bg-amber-500/10"
                        >
                          Chưa có mã
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
          <Button
            onClick={handlePrint}
            disabled={printableBooks.length === 0 || assigning}
            className="gap-2"
          >
            <Printer className="h-4 w-4" />
            In {totalLabelsCount} tem barcode
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
