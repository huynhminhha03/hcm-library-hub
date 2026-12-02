import { useMemo, useState } from "react";
import { db } from "@/lib/db";
import { generateUUID } from "@/lib/utils";
import { BookLookupItem, findBookByScannedValue } from "@/lib/book-qr";
import { BookQrScannerDialog } from "@/components/book-qr-scanner-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  BookOpen,
  Check,
  ChevronsUpDown,
  CreditCard,
  Plus,
  QrCode,
  Trash2,
  UserCheck,
  AlertTriangle,
  Save,
} from "lucide-react";

export interface MuonTraExistingRow {
  id: string;
  stt: number;
  ma_the?: string | null;
  ho_ten: string;
  ten_sach: string;
  ma_so_sach?: string | null;
  thoi_gian_muon: string | null;
  thoi_gian_tra: string | null;
  ghi_chu: string | null;
}

interface SelectedBookItem {
  key: string;
  book_id?: string;
  ten_sach: string;
  ma_so_sach?: string;
  tac_gia?: string | null;
  vi_tri?: string | null;
  ghi_chu: string;
}

interface MuonNhieuSachTabProps {
  registeredBooks: BookLookupItem[];
  existingRows: MuonTraExistingRow[];
  onSuccess: () => void;
}

export function MuonNhieuSachTab({
  registeredBooks,
  existingRows,
  onSuccess,
}: MuonNhieuSachTabProps) {
  const today = format(new Date(), "yyyy-MM-dd");
  const [hoTen, setHoTen] = useState("");
  const [maThe, setMaThe] = useState("");
  const [ngayMuon, setNgayMuon] = useState(today);
  const [ghiChuChung, setGhiChuChung] = useState("");
  const [customBookName, setCustomBookName] = useState("");
  const [selectedBooks, setSelectedBooks] = useState<SelectedBookItem[]>([]);
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeBorrowedCodes = useMemo(() => {
    const codeSet = new Set<string>();
    const titleSet = new Set<string>();
    existingRows.forEach((r) => {
      if (!r.thoi_gian_tra) {
        if (r.ma_so_sach) codeSet.add(r.ma_so_sach.trim().toLowerCase());
        if (r.ten_sach) titleSet.add(r.ten_sach.trim().toLowerCase());
      }
    });
    return { codeSet, titleSet };
  }, [existingRows]);

  const isBookCurrentlyBorrowed = (book: { ma_so_sach?: string | null; ten_sach: string }) => {
    if (book.ma_so_sach && activeBorrowedCodes.codeSet.has(book.ma_so_sach.trim().toLowerCase())) {
      return true;
    }
    return activeBorrowedCodes.titleSet.has(book.ten_sach.trim().toLowerCase());
  };

  const addBookToList = (book: BookLookupItem) => {
    setSelectedBooks((prev) => {
      const alreadyAdded = prev.some(
        (item) =>
          (item.book_id && item.book_id === book.id) ||
          (item.ma_so_sach &&
            book.ma_so_sach &&
            item.ma_so_sach.trim().toLowerCase() === book.ma_so_sach.trim().toLowerCase()),
      );
      if (alreadyAdded) {
        toast.info(`"${book.ten_sach}" đã có trong danh sách mượn.`);
        return prev;
      }
      return [
        ...prev,
        {
          key: generateUUID(),
          book_id: book.id,
          ten_sach: book.ten_sach,
          ma_so_sach: book.ma_so_sach || undefined,
          tac_gia: book.tac_gia,
          vi_tri: book.vi_tri,
          ghi_chu: "",
        },
      ];
    });
  };

  const handleAddCustomBook = () => {
    const trimmed = customBookName.trim();
    if (!trimmed) return;
    setSelectedBooks((prev) => [
      ...prev,
      {
        key: generateUUID(),
        ten_sach: trimmed,
        ghi_chu: "",
      },
    ]);
    setCustomBookName("");
  };

  const handleBatchScanned = (rawValues: string[]) => {
    let addedCount = 0;
    const missingCodes: string[] = [];

    const booksToAdd: BookLookupItem[] = [];
    rawValues.forEach((raw) => {
      const { book, extractedCode } = findBookByScannedValue(registeredBooks, raw);
      if (book) {
        booksToAdd.push(book);
      } else if (extractedCode) {
        missingCodes.push(extractedCode);
      }
    });

    if (booksToAdd.length > 0) {
      setSelectedBooks((prev) => {
        const next = [...prev];
        booksToAdd.forEach((book) => {
          const exists = next.some(
            (item) =>
              (item.book_id && item.book_id === book.id) ||
              (item.ma_so_sach &&
                book.ma_so_sach &&
                item.ma_so_sach.trim().toLowerCase() === book.ma_so_sach.trim().toLowerCase()),
          );
          if (!exists) {
            addedCount++;
            next.push({
              key: generateUUID(),
              book_id: book.id,
              ten_sach: book.ten_sach,
              ma_so_sach: book.ma_so_sach || undefined,
              tac_gia: book.tac_gia,
              vi_tri: book.vi_tri,
              ghi_chu: "",
            });
          }
        });
        return next;
      });
    }

    if (missingCodes.length > 0) {
      toast.error(`Không tìm thấy sách có mã: ${missingCodes.join(", ")}`);
    }
    if (addedCount > 0) {
      toast.success(`Đã thêm ${addedCount} cuốn sách vào phiếu mượn`);
    } else if (booksToAdd.length > 0 && missingCodes.length === 0) {
      toast.info("Các sách vừa quét đã có sẵn trong danh sách.");
    }
  };

  const handleSave = async () => {
    if (!hoTen.trim()) {
      toast.error("Vui lòng nhập họ tên người mượn.");
      return;
    }
    if (selectedBooks.length === 0) {
      toast.error("Vui lòng chọn hoặc quét ít nhất 1 cuốn sách.");
      return;
    }

    setSubmitting(true);
    try {
      const startStt = (existingRows.reduce((m, r) => Math.max(m, r.stt || 0), 0) || 0) + 1;
      const sharedMaThe = maThe.trim() || `TM-${String(startStt).padStart(3, "0")}`;

      const payload = selectedBooks.map((item, idx) => ({
        id: generateUUID(),
        stt: startStt + idx,
        ma_the: sharedMaThe,
        ho_ten: hoTen.trim(),
        ten_sach: item.ten_sach.trim(),
        ma_so_sach: item.ma_so_sach || null,
        thoi_gian_muon: ngayMuon || today,
        thoi_gian_tra: null,
        ghi_chu: item.ghi_chu.trim() || ghiChuChung.trim() || null,
      }));

      const { error } = await db.from("muon_tra").insert(payload);
      if (error) throw error;

      toast.success(
        `Đã tạo phiếu mượn ${payload.length} cuốn cho ${hoTen.trim()} (Mã thẻ: ${sharedMaThe})`,
      );
      setSelectedBooks([]);
      setHoTen("");
      setMaThe("");
      setGhiChuChung("");
      onSuccess();
    } catch (err) {
      toast.error("Lỗi khi lưu phiếu mượn: " + (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left: Borrower Info */}
      <Card className="lg:col-span-5 border shadow-sm h-fit">
        <CardHeader className="pb-3">
          <CardTitle className="text-base sm:text-lg flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary shrink-0" />
            <span>Thông tin người mượn</span>
          </CardTitle>
          <CardDescription className="text-xs">
            1 người có thể mượn cùng lúc nhiều đầu sách với chung một mã thẻ mượn.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Họ tên người mượn *</Label>
            <Input
              placeholder="Ví dụ: Trung uý Nguyễn Văn A"
              value={hoTen}
              onChange={(e) => setHoTen(e.target.value)}
              className="h-10 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1">
                <CreditCard className="h-3.5 w-3.5 text-primary" />
                Mã thẻ mượn
              </Label>
              <Input
                placeholder="Để trống tự cấp TM-xxx"
                value={maThe}
                onChange={(e) => setMaThe(e.target.value)}
                className="font-mono text-sm h-9"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Ngày mượn *</Label>
              <Input
                type="date"
                value={ngayMuon}
                onChange={(e) => setNgayMuon(e.target.value)}
                className="text-sm h-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Ghi chú chung</Label>
            <Textarea
              rows={2}
              placeholder="Mục đích mượn, thời hạn dự kiến..."
              value={ghiChuChung}
              onChange={(e) => setGhiChuChung(e.target.value)}
              className="min-h-[64px] text-sm leading-relaxed resize-y"
            />
          </div>

          <div className="pt-2 border-t space-y-2">
            <Button
              type="button"
              className="w-full font-semibold"
              disabled={submitting || selectedBooks.length === 0 || !hoTen.trim()}
              onClick={handleSave}
            >
              <Save className="mr-2 h-4 w-4" />
              Xác nhận cho mượn ({selectedBooks.length} cuốn)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Right: Select / Scan Multiple Books */}
      <Card className="lg:col-span-7 border shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-primary shrink-0" />
                <span>Danh sách sách mượn ({selectedBooks.length} cuốn)</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Quét QR hàng loạt hoặc chọn nhiều sách từ danh mục để thêm vào phiếu.
              </CardDescription>
            </div>
            {selectedBooks.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-muted-foreground hover:text-destructive self-start sm:self-auto"
                onClick={() => setSelectedBooks([])}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Xoá tất cả
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Action Toolbar: QR Scan + Dropdown Picker */}
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setScannerOpen(true)}
              className="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 font-medium shrink-0"
            >
              <QrCode className="mr-2 h-4 w-4" />
              Quét QR nhiều cuốn
            </Button>

            <Popover open={bookPickerOpen} onOpenChange={setBookPickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={bookPickerOpen}
                  className="flex-1 justify-between bg-background font-normal text-left h-10 px-3"
                >
                  <span className="truncate text-xs sm:text-sm text-muted-foreground">
                    + Chọn thêm sách từ danh mục...
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[min(420px,calc(100vw-2rem))] p-0" align="start">
                <Command>
                  <CommandInput
                    placeholder="Tìm mã sách hoặc tên sách..."
                    className="h-9 text-xs"
                  />
                  <CommandList className="max-h-[260px] overflow-y-auto">
                    <CommandEmpty className="p-3 text-xs text-muted-foreground text-center">
                      Không tìm thấy sách phù hợp.
                    </CommandEmpty>
                    <CommandGroup heading="Bấm để thêm vào danh sách mượn">
                      {registeredBooks.map((b) => {
                        const isSelected = selectedBooks.some((s) => s.book_id === b.id);
                        const borrowed = isBookCurrentlyBorrowed(b);
                        return (
                          <CommandItem
                            key={b.id}
                            value={`${b.ma_so_sach || ""} ${b.ten_sach} ${b.barcode || ""}`.trim()}
                            onSelect={() => addBookToList(b)}
                            className="flex items-center justify-between py-2 cursor-pointer text-xs"
                          >
                            <div className="flex flex-col min-w-0 pr-2 space-y-0.5">
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                                  {b.ma_so_sach || "Không mã"}
                                </span>
                                <span className="font-semibold truncate">{b.ten_sach}</span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground truncate">
                                {b.tac_gia && <span>TG: {b.tac_gia}</span>}
                                {b.vi_tri && <span className="text-primary">📍 {b.vi_tri}</span>}
                                {borrowed && (
                                  <span className="text-amber-600 font-medium">• Đang mượn</span>
                                )}
                              </div>
                            </div>
                            <Check
                              className={`h-4 w-4 shrink-0 text-primary ${
                                isSelected ? "opacity-100" : "opacity-0"
                              }`}
                            />
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {/* Quick Custom Book Input */}
          <div className="flex items-center gap-2">
            <Input
              placeholder="Hoặc nhập tên sách ngoài danh mục để thêm nhanh..."
              value={customBookName}
              onChange={(e) => setCustomBookName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCustomBook();
                }
              }}
              className="h-9 text-xs"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-9 px-3 text-xs shrink-0"
              onClick={handleAddCustomBook}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Thêm
            </Button>
          </div>

          {/* Selected Books Queue */}
          {selectedBooks.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground space-y-1.5">
              <BookOpen className="h-8 w-8 mx-auto text-muted-foreground/50" />
              <p className="font-medium text-foreground/80">Chưa có cuốn sách nào được chọn</p>
              <p>Nhấn "Quét QR nhiều cuốn" hoặc chọn từ danh mục ở trên.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
              {selectedBooks.map((item, idx) => {
                const borrowed = isBookCurrentlyBorrowed(item);
                return (
                  <div
                    key={item.key}
                    className="rounded-lg border bg-background p-3 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant="secondary"
                            className="text-[11px] font-bold bg-primary/10 text-primary"
                          >
                            #{idx + 1}
                          </Badge>
                          {item.ma_so_sach && (
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {item.ma_so_sach}
                            </Badge>
                          )}
                          {borrowed && (
                            <Badge
                              variant="outline"
                              className="text-[10px] bg-amber-500/10 text-amber-700 border-amber-300 gap-1"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              Đang có phiếu chưa trả
                            </Badge>
                          )}
                        </div>
                        <div className="font-semibold text-sm text-foreground leading-snug">
                          {item.ten_sach}
                        </div>
                        {(item.tac_gia || item.vi_tri) && (
                          <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                            {item.tac_gia && <span>TG: {item.tac_gia}</span>}
                            {item.vi_tri && <span className="text-primary">📍 {item.vi_tri}</span>}
                          </div>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() =>
                          setSelectedBooks((prev) => prev.filter((b) => b.key !== item.key))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Textarea
                      rows={2}
                      placeholder="Ghi chú riêng cho cuốn này (tùy chọn)..."
                      value={item.ghi_chu}
                      onChange={(e) =>
                        setSelectedBooks((prev) =>
                          prev.map((b) =>
                            b.key === item.key ? { ...b, ghi_chu: e.target.value } : b,
                          ),
                        )
                      }
                      className="min-h-[54px] text-sm bg-muted/20 leading-relaxed resize-y"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <BookQrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        defaultBatchMode
        allowBatchToggle
        title="Quét QR thêm nhiều sách"
        description="Quét liên tiếp nhiều mã sách — camera sẽ giữ mở cho tới khi bạn bấm Xác nhận."
        onScanned={(code) => handleBatchScanned([code])}
        onBatchScanned={handleBatchScanned}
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
    </div>
  );
}
