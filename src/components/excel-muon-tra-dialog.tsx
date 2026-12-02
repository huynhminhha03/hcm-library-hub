import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/lib/db";
import { generateUUID } from "@/lib/utils";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Plus,
  Trash2,
  FileSpreadsheet,
  Copy,
  ChevronsUpDown,
  Check,
  ScanLine,
  BookOpen,
} from "lucide-react";
import { format } from "date-fns";
import { BookQrScannerDialog } from "@/components/book-qr-scanner-dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { BookLookupItem, findBookByScannedValue } from "@/lib/book-qr";

interface ExcelRowItem {
  id: string;
  ma_the?: string;
  ho_ten: string;
  ten_sach: string;
  ma_so_sach?: string;
  book_id?: string;
  isBookAssigned?: boolean;
  thoi_gian_muon: string;
  thoi_gian_tra: string;
  ghi_chu: string;
}

interface ExcelMuonTraDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registeredBooks: BookLookupItem[];
  onSuccess: () => void;
  existingRows?: { stt: number }[];
  initialScannedBooks?: BookLookupItem[];
  onConsumeInitialScannedBooks?: () => void;
}

function ExcelBookPicker({
  value,
  bookId,
  registeredBooks,
  onSelectBook,
}: {
  value: string;
  bookId?: string;
  registeredBooks: BookLookupItem[];
  onSelectBook: (bookId: string, tenSach: string, maSoSach?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedBook = registeredBooks.find((b) => b.id === bookId);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between bg-background font-normal text-left h-9 px-2.5 text-xs border"
        >
          <div className="flex items-center gap-1.5 truncate">
            {selectedBook?.ma_so_sach && (
              <span className="font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                {selectedBook.ma_so_sach}
              </span>
            )}
            <span className="truncate">{value || "Chọn hoặc tìm kiếm sách..."}</span>
          </div>
          <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(360px,calc(100vw-3rem))] p-0" align="start">
        <Command>
          <CommandInput
            placeholder="Gõ Mã số sách để tìm (vd: MS-001, MS-002)..."
            className="h-9 text-xs"
          />
          <CommandList className="max-h-[220px] overflow-y-auto">
            <CommandEmpty className="p-3 text-xs text-muted-foreground text-center">
              Không thấy mã sách phù hợp. Bạn có thể chọn nhập tự do bên dưới.
            </CommandEmpty>
            <CommandGroup heading="Tìm theo Mã số sách đăng ký">
              {registeredBooks.map((b) => (
                <CommandItem
                  key={b.id}
                  value={`${b.ma_so_sach || ""} ${b.ten_sach} ${b.barcode || ""}`.trim()}
                  onSelect={() => {
                    onSelectBook(b.id, b.ten_sach, b.ma_so_sach || undefined);
                    setOpen(false);
                  }}
                  className="flex items-center justify-between py-2 cursor-pointer text-xs"
                >
                  <div className="flex flex-col min-w-0 pr-2 space-y-0.5">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                        {b.ma_so_sach || "Chưa có mã"}
                      </span>
                      <span className="font-semibold text-foreground truncate">{b.ten_sach}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground truncate">
                      {b.tac_gia && <span>TG: {b.tac_gia}</span>}
                      {b.vi_tri && <span className="text-primary font-medium">📍 {b.vi_tri}</span>}
                    </div>
                  </div>
                  <Check
                    className={`h-4 w-4 shrink-0 text-primary ${
                      bookId === b.id ? "opacity-100" : "opacity-0"
                    }`}
                  />
                </CommandItem>
              ))}
              <CommandItem
                value="custom tự nhập tên sách khác"
                onSelect={() => {
                  onSelectBook("custom", "");
                  setOpen(false);
                }}
                className="text-xs italic text-muted-foreground font-medium border-t mt-1 pt-2"
              >
                + Tự nhập tên sách khác...
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function ExcelMuonTraDialog({
  open,
  onOpenChange,
  registeredBooks = [],
  onSuccess,
  existingRows = [],
  initialScannedBooks,
  onConsumeInitialScannedBooks,
}: ExcelMuonTraDialogProps) {
  const isMobile = useIsMobile();
  const today = format(new Date(), "yyyy-MM-dd");
  const onConsumeRef = useRef(onConsumeInitialScannedBooks);
  onConsumeRef.current = onConsumeInitialScannedBooks;

  const createDefaultRow = useCallback(
    (book?: BookLookupItem | null, isBookAssigned = false): ExcelRowItem => {
      const targetBook = book ?? registeredBooks[0];
      return {
        id: generateUUID(),
        ma_the: "",
        ho_ten: "",
        ten_sach: targetBook?.ten_sach || "",
        ma_so_sach: targetBook?.ma_so_sach || undefined,
        book_id: targetBook?.id || "custom",
        isBookAssigned,
        thoi_gian_muon: today,
        thoi_gian_tra: "",
        ghi_chu: "",
      };
    },
    [registeredBooks, today],
  );

  const [rows, setRows] = useState<ExcelRowItem[]>(() => [
    createDefaultRow(),
    createDefaultRow(),
    createDefaultRow(),
  ]);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Apply book(s) scanned from parent view when dialog opens
  useEffect(() => {
    if (!open || !initialScannedBooks || initialScannedBooks.length === 0) return;
    setRows(initialScannedBooks.map((book) => createDefaultRow(book, true)));
    onConsumeRef.current?.();
  }, [open, initialScannedBooks, createDefaultRow]);

  // Keep mobile dialog clean with 1 initial row if untouched
  useEffect(() => {
    if (!open || !isMobile || (initialScannedBooks && initialScannedBooks.length > 0)) return;
    setRows((prev) => {
      const allUntouched = prev.every(
        (r) => !r.ho_ten.trim() && !r.ma_the?.trim() && !r.ghi_chu.trim() && !r.isBookAssigned,
      );
      if (allUntouched && prev.length > 1) {
        return [createDefaultRow()];
      }
      return prev;
    });
  }, [open, isMobile, initialScannedBooks, createDefaultRow]);

  const handleScannedBooks = (rawValues: string[]) => {
    const foundBooks: BookLookupItem[] = [];
    const missingCodes: string[] = [];

    rawValues.forEach((rawValue) => {
      const { book, extractedCode } = findBookByScannedValue(registeredBooks, rawValue);
      if (book) {
        foundBooks.push(book);
      } else if (extractedCode) {
        missingCodes.push(extractedCode);
      }
    });

    if (missingCodes.length > 0) {
      toast.error(`Không tìm thấy sách có mã: ${missingCodes.join(", ")}`);
    }

    if (foundBooks.length === 0) return;

    setRows((prev) => {
      const next = [...prev];
      foundBooks.forEach((book) => {
        const emptyIndex = next.findIndex((row) => !row.ho_ten.trim() && !row.isBookAssigned);
        if (emptyIndex === -1) {
          next.push(createDefaultRow(book, true));
        } else {
          next[emptyIndex] = {
            ...next[emptyIndex],
            book_id: book.id,
            ten_sach: book.ten_sach,
            ma_so_sach: book.ma_so_sach || undefined,
            isBookAssigned: true,
          };
        }
      });
      return next;
    });

    if (foundBooks.length === 1) {
      toast.success(`Đã thêm sách: ${foundBooks[0].ten_sach}`);
    } else {
      toast.success(`Đã thêm ${foundBooks.length} cuốn sách vào danh sách`);
    }
  };

  // Add a new blank row
  const handleAddRow = () => {
    setRows((prev) => [...prev, createDefaultRow()]);
  };

  // Duplicate a row
  const handleDuplicateRow = (index: number) => {
    const target = rows[index];
    if (!target) return;
    const duplicated: ExcelRowItem = {
      ...target,
      id: generateUUID(),
    };
    setRows((prev) => [...prev.slice(0, index + 1), duplicated, ...prev.slice(index + 1)]);
  };

  // Remove a row
  const handleRemoveRow = (id: string) => {
    if (rows.length === 1) {
      toast.error("Bảng cần có ít nhất 1 hàng dữ liệu.");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Update field for a row
  const handleUpdateRow = (id: string, field: keyof ExcelRowItem, val: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "book_id") {
          if (val === "custom") {
            return {
              ...r,
              book_id: "custom",
              ten_sach: "",
              ma_so_sach: undefined,
              isBookAssigned: true,
            };
          }
          const found = registeredBooks.find((b) => b.id === val);
          return {
            ...r,
            book_id: val,
            ten_sach: found ? found.ten_sach : r.ten_sach,
            ma_so_sach: found ? found.ma_so_sach || undefined : undefined,
            isBookAssigned: true,
          };
        }
        return { ...r, [field]: val };
      }),
    );
  };

  const handleSelectRowBook = (rowId: string, bId: string, tenSach: string, maSoSach?: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        return {
          ...r,
          book_id: bId,
          ten_sach: tenSach,
          ma_so_sach: maSoSach,
          isBookAssigned: true,
        };
      }),
    );
  };

  // Batch save all rows to IndexedDB
  const handleSaveAll = async () => {
    const invalidRowIndex = rows.findIndex((r) => !r.ho_ten.trim() || !r.ten_sach.trim());
    if (invalidRowIndex !== -1) {
      toast.error(
        `${isMobile ? "Phiếu" : "Hàng"} thứ ${invalidRowIndex + 1} chưa nhập Họ tên người mượn hoặc Tên sách.`,
      );
      return;
    }

    try {
      const startStt = (existingRows.reduce((m, r) => Math.max(m, r.stt || 0), 0) || 0) + 1;

      const itemsToInsert = rows.map((r, index) => {
        const stt = startStt + index;
        const ma_the = r.ma_the?.trim() || `TM-${String(stt).padStart(3, "0")}`;
        return {
          id: generateUUID(),
          stt,
          ma_the,
          ho_ten: r.ho_ten.trim(),
          ten_sach: r.ten_sach.trim(),
          ma_so_sach: r.ma_so_sach ? r.ma_so_sach.trim() : null,
          thoi_gian_muon: r.thoi_gian_muon || today,
          thoi_gian_tra: r.thoi_gian_tra ? r.thoi_gian_tra : null,
          ghi_chu: r.ghi_chu.trim() || null,
        };
      });

      const { error } = await db.from("muon_tra").insert(itemsToInsert);
      if (error) throw error;

      toast.success(`Đã tạo thành công ${itemsToInsert.length} phiếu mượn sách!`);

      setRows(
        isMobile
          ? [createDefaultRow()]
          : [createDefaultRow(), createDefaultRow(), createDefaultRow()],
      );
      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error("Lỗi khi tạo phiếu mượn sách: " + (err as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[calc(100vw-1rem)] sm:w-full max-h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-4 sm:p-5 pb-3 border-b">
          <DialogTitle className="text-lg sm:text-xl font-bold flex items-center gap-2 text-primary pr-6">
            <FileSpreadsheet className="h-5 w-5 shrink-0" />
            <span>
              {isMobile
                ? "Tạo Phiếu Mượn Sách"
                : "Tạo Phiếu Mượn Sách Hàng Loạt (Dạng Excel Nằm Ngang)"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Nhập nhanh danh sách phiếu mượn sách với mã thẻ (tự động cấp hoặc tự nhập), họ tên người
            mượn, chọn tên sách, ngày mượn/trả và ghi chú.
          </DialogDescription>
          {isMobile && (
            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                className="w-full border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 font-medium"
                onClick={() => setScannerOpen(true)}
              >
                <ScanLine className="mr-2 h-4 w-4" />
                Quét mã QR / barcode để thêm sách
              </Button>
            </div>
          )}
        </DialogHeader>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-5">
          {isMobile ? (
            <div className="space-y-3">
              {rows.map((row, index) => {
                const isCustomBook = row.book_id === "custom" || !row.book_id;
                return (
                  <div key={row.id} className="rounded-xl border bg-card p-3.5 shadow-xs space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b pb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="secondary" className="bg-primary/10 text-primary font-bold">
                          Phiếu #{index + 1}
                        </Badge>
                        {row.ma_so_sach && (
                          <Badge variant="outline" className="font-mono text-[11px] truncate">
                            {row.ma_so_sach}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Nhân bản phiếu này"
                          onClick={() => handleDuplicateRow(index)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          title="Xóa phiếu này"
                          onClick={() => handleRemoveRow(row.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        Tên sách *
                      </Label>
                      <ExcelBookPicker
                        value={row.ten_sach}
                        bookId={row.book_id}
                        registeredBooks={registeredBooks}
                        onSelectBook={(bId, tenSach, maSoSach) =>
                          handleSelectRowBook(row.id, bId, tenSach, maSoSach)
                        }
                      />
                      {isCustomBook && (
                        <Input
                          placeholder="Nhập tên sách tự do..."
                          value={row.ten_sach}
                          onChange={(e) => handleUpdateRow(row.id, "ten_sach", e.target.value)}
                          className="h-9 text-xs bg-muted/20"
                        />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Họ tên người mượn *</Label>
                      <Input
                        placeholder="Nhập họ tên người mượn..."
                        value={row.ho_ten}
                        onChange={(e) => handleUpdateRow(row.id, "ho_ten", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Mã thẻ mượn</Label>
                      <Input
                        placeholder="Để trống tự động cấp (TM-xxx)"
                        value={row.ma_the ?? ""}
                        onChange={(e) => handleUpdateRow(row.id, "ma_the", e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Ngày mượn *</Label>
                        <Input
                          type="date"
                          value={row.thoi_gian_muon}
                          onChange={(e) =>
                            handleUpdateRow(row.id, "thoi_gian_muon", e.target.value)
                          }
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Ngày trả</Label>
                        <Input
                          type="date"
                          value={row.thoi_gian_tra}
                          onChange={(e) => handleUpdateRow(row.id, "thoi_gian_tra", e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">Ghi chú</Label>
                      <Input
                        placeholder="Ghi chú thêm..."
                        value={row.ghi_chu}
                        onChange={(e) => handleUpdateRow(row.id, "ghi_chu", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="border rounded-md shadow-xs bg-background">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="w-[50px] text-center font-bold">#</TableHead>
                    <TableHead className="w-[130px] font-bold">Mã thẻ mượn</TableHead>
                    <TableHead className="w-[180px] font-bold">Họ Tên Người Mượn *</TableHead>
                    <TableHead className="w-[260px] font-bold">Tên Sách *</TableHead>
                    <TableHead className="w-[145px] font-bold">Ngày Mượn *</TableHead>
                    <TableHead className="w-[145px] font-bold">Ngày Trả</TableHead>
                    <TableHead className="font-bold">Ghi Chú</TableHead>
                    <TableHead className="w-[80px] text-center font-bold">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {rows.map((row, index) => {
                    const isCustomBook = row.book_id === "custom" || !row.book_id;

                    return (
                      <TableRow key={row.id} className="hover:bg-muted/30">
                        <TableCell className="text-center font-medium text-xs text-muted-foreground">
                          {index + 1}
                        </TableCell>

                        {/* Card Code */}
                        <TableCell>
                          <Input
                            placeholder="TM-xxx"
                            value={row.ma_the ?? ""}
                            onChange={(e) => handleUpdateRow(row.id, "ma_the", e.target.value)}
                            className="h-9 text-xs font-mono"
                          />
                        </TableCell>

                        {/* Borrower Name */}
                        <TableCell>
                          <Input
                            placeholder="Nhập họ tên..."
                            value={row.ho_ten}
                            onChange={(e) => handleUpdateRow(row.id, "ho_ten", e.target.value)}
                            className="h-9 text-xs"
                          />
                        </TableCell>

                        {/* Book Selection */}
                        <TableCell>
                          <div className="space-y-1.5 py-1">
                            <ExcelBookPicker
                              value={row.ten_sach}
                              bookId={row.book_id}
                              registeredBooks={registeredBooks}
                              onSelectBook={(bId, tenSach, maSoSach) =>
                                handleSelectRowBook(row.id, bId, tenSach, maSoSach)
                              }
                            />

                            {isCustomBook && (
                              <Input
                                placeholder="Nhập tên sách tự do..."
                                value={row.ten_sach}
                                onChange={(e) =>
                                  handleUpdateRow(row.id, "ten_sach", e.target.value)
                                }
                                className="h-8 text-xs bg-muted/20"
                              />
                            )}
                          </div>
                        </TableCell>

                        {/* Borrow Date */}
                        <TableCell>
                          <Input
                            type="date"
                            value={row.thoi_gian_muon}
                            onChange={(e) =>
                              handleUpdateRow(row.id, "thoi_gian_muon", e.target.value)
                            }
                            className="h-9 text-xs"
                          />
                        </TableCell>

                        {/* Return Date */}
                        <TableCell>
                          <Input
                            type="date"
                            value={row.thoi_gian_tra}
                            onChange={(e) =>
                              handleUpdateRow(row.id, "thoi_gian_tra", e.target.value)
                            }
                            className="h-9 text-xs"
                          />
                        </TableCell>

                        {/* Notes */}
                        <TableCell>
                          <Input
                            placeholder="Ghi chú thêm..."
                            value={row.ghi_chu}
                            onChange={(e) => handleUpdateRow(row.id, "ghi_chu", e.target.value)}
                            className="h-9 text-xs"
                          />
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              title="Nhân bản hàng này"
                              onClick={() => handleDuplicateRow(index)}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              title="Xóa hàng này"
                              onClick={() => handleRemoveRow(row.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="flex items-center justify-between mt-3 text-xs">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAddRow}
              className="border-dashed hover:border-primary hover:text-primary"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              {isMobile ? "Thêm phiếu mới" : "+ Thêm hàng mới"}
            </Button>
            <div className="text-muted-foreground">
              Đã tạo <span className="font-bold text-foreground">{rows.length}</span> phiếu mượn
            </div>
          </div>
        </div>

        <DialogFooter className="p-4 border-t bg-muted/20 gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy Bỏ
          </Button>
          <Button
            onClick={handleSaveAll}
            className="bg-primary text-primary-foreground font-semibold"
          >
            Lưu Tất Cả ({rows.length} {isMobile ? "Phiếu" : "Hàng"})
          </Button>
        </DialogFooter>
      </DialogContent>
      <BookQrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        allowBatchToggle
        onScanned={(code) => handleScannedBooks([code])}
        onBatchScanned={handleScannedBooks}
        resolveLabel={(code) => {
          const { book, extractedCode } = findBookByScannedValue(registeredBooks, code);
          return book
            ? {
                label: book.ten_sach,
                sublabel: book.ma_so_sach ? `Mã: ${book.ma_so_sach}` : undefined,
                valid: true,
              }
            : {
                label: `Không tìm thấy (${extractedCode})`,
                valid: false,
              };
        }}
      />
    </Dialog>
  );
}
