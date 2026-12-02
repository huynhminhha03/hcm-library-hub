import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  FileUp,
  Download,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
} from "lucide-react";
import { readExcelFile, downloadExcelTemplate, normalizeHeader } from "@/lib/excel";

export interface ColumnDef {
  key: string;
  label: string;
  aliases?: string[];
  required?: boolean;
  transform?: (val: any) => any;
}

export interface DuplicateCheckConfig {
  key: string;
  existingValues: string[];
  label?: string;
}

export interface ImportResult {
  importedCount: number;
  skippedCount?: number;
}

export interface ExcelImportDialogProps {
  title: string;
  description?: string;
  sampleFileName: string;
  sampleData: Record<string, any>[];
  columns: ColumnDef[];
  onImport: (rows: Record<string, any>[]) => Promise<void | ImportResult>;
  buttonText?: string;
  duplicateCheck?: DuplicateCheckConfig;
}

export function ExcelImportDialog({
  title,
  description = "Tải lên file Excel (.xlsx, .xls, .csv) để nhập dữ liệu hàng loạt vào hệ thống.",
  sampleFileName,
  sampleData,
  columns,
  onImport,
  buttonText = "Nhập Excel",
  duplicateCheck,
}: ExcelImportDialogProps) {
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<Record<string, any>[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setFileName(null);
    setParsedRows([]);
    setIsReading(false);
    setIsSubmitting(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDownloadTemplate = () => {
    downloadExcelTemplate(sampleData, sampleFileName);
    toast.success("Đã tải xuống file mẫu Excel");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setIsReading(true);

    try {
      const rawData = await readExcelFile(file);
      if (!rawData || rawData.length === 0) {
        toast.error("File Excel không có dữ liệu hoặc định dạng không đúng");
        setParsedRows([]);
        return;
      }

      const existingDuplicateSet = new Set(
        (duplicateCheck?.existingValues || [])
          .map((v) => String(v).trim().toLowerCase())
          .filter(Boolean),
      );
      const seenInFileSet = new Set<string>();

      // Map raw columns to target schema
      const mappedRows = rawData.map((rawRow, rowIndex) => {
        const mappedRow: Record<string, any> = {
          _rowIndex: rowIndex + 1,
          _errors: [],
          _isDuplicate: false,
        };

        columns.forEach((col) => {
          // Find matching key in rawRow
          const rawKeys = Object.keys(rawRow);
          let matchedKey: string | undefined = undefined;

          // Check direct match or normalized match
          const normalizedLabel = normalizeHeader(col.label);
          const normalizedKey = normalizeHeader(col.key);
          const normalizedAliases = (col.aliases || []).map(normalizeHeader);

          for (const k of rawKeys) {
            const normK = normalizeHeader(k);
            if (
              normK === normalizedLabel ||
              normK === normalizedKey ||
              normalizedAliases.includes(normK)
            ) {
              matchedKey = k;
              break;
            }
          }

          let rawVal = matchedKey !== undefined ? rawRow[matchedKey] : undefined;

          if (col.transform) {
            try {
              rawVal = col.transform(rawVal);
            } catch {
              // Ignore transform error
            }
          }

          if (
            col.required &&
            (rawVal === undefined || rawVal === null || String(rawVal).trim() === "")
          ) {
            mappedRow._errors.push(`Thiếu ${col.label}`);
          }

          mappedRow[col.key] = rawVal !== undefined ? rawVal : null;
        });

        if (duplicateCheck) {
          const dupVal = mappedRow[duplicateCheck.key];
          const normalizedVal =
            dupVal !== undefined && dupVal !== null ? String(dupVal).trim().toLowerCase() : "";
          if (normalizedVal) {
            if (existingDuplicateSet.has(normalizedVal) || seenInFileSet.has(normalizedVal)) {
              mappedRow._isDuplicate = true;
              mappedRow._errors.push(duplicateCheck.label || "Trùng mã");
            } else {
              seenInFileSet.add(normalizedVal);
            }
          }
        }

        return mappedRow;
      });

      setParsedRows(mappedRows);
      toast.success(`Đã đọc ${mappedRows.length} dòng từ file Excel`);
    } catch (err: any) {
      console.error(err);
      toast.error("Không thể đọc file Excel: " + (err.message || "Lỗi định dạng"));
      setParsedRows([]);
    } finally {
      setIsReading(false);
    }
  };

  const validRowsCount = parsedRows.filter((r) => r._errors.length === 0).length;
  const duplicateRowsCount = parsedRows.filter((r) => r._isDuplicate).length;

  const handleConfirmImport = async () => {
    const validRows = parsedRows
      .filter((r) => r._errors.length === 0)
      .map(({ _rowIndex, _errors, _isDuplicate, ...rest }) => rest);

    if (validRows.length === 0) {
      toast.error(
        duplicateRowsCount > 0
          ? "Tất cả các dòng đều bị trùng mã hoặc không hợp lệ để nhập"
          : "Không có dòng dữ liệu hợp lệ nào để nhập",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onImport(validRows);
      const importedCount =
        result && typeof result === "object" ? result.importedCount : validRows.length;
      const extraSkipped = result && typeof result === "object" ? result.skippedCount || 0 : 0;
      const totalSkipped = duplicateRowsCount + extraSkipped;

      if (totalSkipped > 0) {
        toast.success(
          `Đã nhập thành công ${importedCount} dòng (bỏ qua ${totalSkipped} dòng trùng mã)`,
        );
      } else {
        toast.success(`Đã nhập thành công ${importedCount} dòng dữ liệu`);
      }
      setOpen(false);
      resetState();
    } catch (err: any) {
      console.error(err);
      toast.error("Lỗi khi nhập dữ liệu: " + (err.message || "Lỗi CSDL"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) resetState();
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="shadow-sm border-emerald-600/30 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
        >
          <FileUp className="mr-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          {buttonText}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[95vw] xl:max-w-6xl w-[calc(100vw-1.5rem)] sm:w-full max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 my-2 min-h-0 flex-1 overflow-hidden flex flex-col">
          {/* Top Actions: Template Download & File Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-muted/40 rounded-lg border">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadTemplate}
                className="bg-background shadow-xs text-xs"
              >
                <Download className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
                Tải file mẫu Excel
              </Button>
              <span className="text-xs text-muted-foreground hidden sm:inline">
                Tải file mẫu để xem cấu trúc các cột dữ liệu
              </span>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileChange}
                className="hidden"
                id="excel-file-input"
              />
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isReading || isSubmitting}
                className="shadow-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isReading ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                )}
                {fileName ? "Chọn file khác" : "Chọn file Excel"}
              </Button>
            </div>
          </div>

          {fileName && (
            <div className="flex items-center justify-between text-xs px-1 text-muted-foreground">
              <span className="font-medium text-foreground">File đã chọn: {fileName}</span>
              <span>
                Tổng số dòng: <strong>{parsedRows.length}</strong> | Hợp lệ:{" "}
                <strong className="text-emerald-600">{validRowsCount}</strong>
                {duplicateRowsCount > 0 && (
                  <>
                    {" "}
                    | Trùng (bỏ qua):{" "}
                    <strong className="text-amber-600">{duplicateRowsCount}</strong>
                  </>
                )}
              </span>
            </div>
          )}

          {/* Preview Table */}
          {parsedRows.length > 0 ? (
            <div className="min-h-0 flex-1 border rounded-md overflow-auto bg-background max-h-[52vh]">
              <table className="w-full caption-bottom text-sm min-w-max">
                <TableHeader className="bg-muted/95 sticky top-0 z-10 backdrop-blur">
                  <TableRow>
                    <TableHead className="w-[48px] text-center whitespace-nowrap px-3">#</TableHead>
                    <TableHead className="whitespace-nowrap px-3">Trạng thái</TableHead>
                    {columns.map((col) => (
                      <TableHead key={col.key} className="whitespace-nowrap px-3">
                        {col.label} {col.required && <span className="text-destructive">*</span>}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedRows.map((row, idx) => {
                    const hasError = row._errors.length > 0;
                    return (
                      <TableRow key={idx} className={hasError ? "bg-destructive/5" : ""}>
                        <TableCell className="text-center text-xs text-muted-foreground px-3 py-2 align-top">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="px-3 py-2 align-top whitespace-nowrap">
                          {hasError ? (
                            <Badge
                              variant={row._isDuplicate ? "outline" : "destructive"}
                              className={
                                row._isDuplicate
                                  ? "bg-amber-500/10 text-amber-700 border-amber-500/30 text-[10px] py-0 px-1.5 gap-1 whitespace-nowrap"
                                  : "text-[10px] py-0 px-1.5 gap-1 whitespace-nowrap"
                              }
                            >
                              <AlertCircle className="h-3 w-3" />
                              {row._errors[0]}
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-emerald-500/10 text-emerald-700 border-emerald-500/20 text-[10px] py-0 px-1.5 gap-1 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Hợp lệ
                            </Badge>
                          )}
                        </TableCell>
                        {columns.map((col) => (
                          <TableCell
                            key={col.key}
                            className="text-xs px-3 py-2 align-top max-w-[240px] whitespace-normal break-words"
                          >
                            {row[col.key] !== null && row[col.key] !== undefined
                              ? String(row[col.key])
                              : "—"}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </table>
            </div>
          ) : (
            <div className="flex-1 border border-dashed rounded-md flex flex-col items-center justify-center p-8 text-center bg-muted/20">
              <FileSpreadsheet className="h-10 w-10 text-muted-foreground/40 mb-2" />
              <p className="text-sm font-medium text-muted-foreground">
                Chưa có dữ liệu. Vui lòng tải file mẫu và chọn file Excel để xem trước.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isSubmitting}
          >
            Hủy
          </Button>
          <Button
            type="button"
            onClick={handleConfirmImport}
            disabled={validRowsCount === 0 || isSubmitting}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Xác nhận nhập ({validRowsCount} dòng)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
