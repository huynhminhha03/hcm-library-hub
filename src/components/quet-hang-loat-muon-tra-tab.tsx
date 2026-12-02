import { useMemo, useState } from "react";
import { db } from "@/lib/db";
import { generateUUID } from "@/lib/utils";
import { BookLookupItem, findBookByScannedValue } from "@/lib/book-qr";
import { BookQrScannerDialog } from "@/components/book-qr-scanner-dialog";
import { MuonTraExistingRow } from "@/components/muon-nhieu-sach-tab";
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
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  CreditCard,
  Layers,
  Plus,
  QrCode,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";

interface BatchReturnItem {
  loanId: string;
  stt: number;
  ma_the: string;
  ho_ten: string;
  ten_sach: string;
  ma_so_sach: string | null;
  thoi_gian_muon: string | null;
  thoi_gian_tra: string;
  ghi_chu: string;
}

interface BatchBorrowItem {
  key: string;
  book_id?: string;
  ten_sach: string;
  ma_so_sach?: string;
  ho_ten: string;
  ma_the: string;
  thoi_gian_muon: string;
  ghi_chu: string;
}

interface QuetHangLoatMuonTraTabProps {
  registeredBooks: BookLookupItem[];
  existingRows: MuonTraExistingRow[];
  onSuccess: () => void;
}

export function QuetHangLoatMuonTraTab({
  registeredBooks,
  existingRows,
  onSuccess,
}: QuetHangLoatMuonTraTabProps) {
  const today = format(new Date(), "yyyy-MM-dd");
  const [actionMode, setActionMode] = useState<"return" | "borrow">("return");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [quickCodeInput, setQuickCodeInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Return batch state
  const [globalReturnDate, setGlobalReturnDate] = useState(today);
  const [returnQueue, setReturnQueue] = useState<BatchReturnItem[]>([]);
  const [activeLoanPickerOpen, setActiveLoanPickerOpen] = useState(false);

  // Borrow batch state
  const [borrowGroupMode, setBorrowGroupMode] = useState<"single" | "multiple">("single");
  const [sharedBorrower, setSharedBorrower] = useState("");
  const [sharedCardCode, setSharedCardCode] = useState("");
  const [sharedBorrowDate, setSharedBorrowDate] = useState(today);
  const [sharedBorrowNote, setSharedBorrowNote] = useState("");
  const [borrowQueue, setBorrowQueue] = useState<BatchBorrowItem[]>([]);
  const [borrowBookPickerOpen, setBorrowBookPickerOpen] = useState(false);

  const activeLoans = useMemo(() => existingRows.filter((r) => !r.thoi_gian_tra), [existingRows]);

  const findMatchingActiveLoan = (
    rawValue: string,
    alreadyQueuedIds: Set<string>,
  ): { loan: MuonTraExistingRow | null; label: string } => {
    const { book, extractedCode } = findBookByScannedValue(registeredBooks, rawValue);
    const normalizedCode = extractedCode.trim().toLowerCase();

    const matchedLoan = activeLoans.find((loan) => {
      if (alreadyQueuedIds.has(loan.id)) return false;

      if (book) {
        const loanCode = (loan.ma_so_sach || "").trim().toLowerCase();
        const bookCode = (book.ma_so_sach || "").trim().toLowerCase();
        if (loanCode && bookCode && loanCode === bookCode) return true;
        if (loan.ten_sach.trim().toLowerCase() === book.ten_sach.trim().toLowerCase()) return true;
      }

      if (normalizedCode) {
        if ((loan.ma_so_sach || "").trim().toLowerCase() === normalizedCode) return true;
        if ((loan.ma_the || "").trim().toLowerCase() === normalizedCode) return true;
        if (loan.ten_sach.trim().toLowerCase() === normalizedCode) return true;
      }

      return false;
    });

    return {
      loan: matchedLoan || null,
      label: book?.ten_sach || extractedCode || rawValue,
    };
  };

  const addLoanToReturnQueue = (loan: MuonTraExistingRow) => {
    setReturnQueue((prev) => {
      if (prev.some((item) => item.loanId === loan.id)) {
        toast.info(`Phiếu "${loan.ten_sach}" đã có trong danh sách trả.`);
        return prev;
      }
      return [
        ...prev,
        {
          loanId: loan.id,
          stt: loan.stt,
          ma_the: loan.ma_the || `TM-${String(loan.stt).padStart(3, "0")}`,
          ho_ten: loan.ho_ten,
          ten_sach: loan.ten_sach,
          ma_so_sach: loan.ma_so_sach || null,
          thoi_gian_muon: loan.thoi_gian_muon,
          thoi_gian_tra: globalReturnDate || today,
          ghi_chu: loan.ghi_chu || "",
        },
      ];
    });
  };

  const handleBatchScanForReturn = (rawValues: string[]) => {
    const queuedIds = new Set(returnQueue.map((item) => item.loanId));
    const foundLoans: MuonTraExistingRow[] = [];
    const notFoundLabels: string[] = [];

    rawValues.forEach((raw) => {
      const { loan, label } = findMatchingActiveLoan(raw, queuedIds);
      if (loan) {
        queuedIds.add(loan.id);
        foundLoans.push(loan);
      } else {
        notFoundLabels.push(label);
      }
    });

    if (foundLoans.length > 0) {
      setReturnQueue((prev) => [
        ...prev,
        ...foundLoans.map((loan) => ({
          loanId: loan.id,
          stt: loan.stt,
          ma_the: loan.ma_the || `TM-${String(loan.stt).padStart(3, "0")}`,
          ho_ten: loan.ho_ten,
          ten_sach: loan.ten_sach,
          ma_so_sach: loan.ma_so_sach || null,
          thoi_gian_muon: loan.thoi_gian_muon,
          thoi_gian_tra: globalReturnDate || today,
          ghi_chu: loan.ghi_chu || "",
        })),
      ]);
      toast.success(`Đã thêm ${foundLoans.length} phiếu vào danh sách trả sách`);
    }

    if (notFoundLabels.length > 0) {
      toast.error(`Không tìm thấy phiếu đang mượn khớp với: ${notFoundLabels.join(", ")}`);
    }
  };

  const handleBatchScanForBorrow = (rawValues: string[]) => {
    const foundBooks: BookLookupItem[] = [];
    const missingCodes: string[] = [];

    rawValues.forEach((raw) => {
      const { book, extractedCode } = findBookByScannedValue(registeredBooks, raw);
      if (book) {
        foundBooks.push(book);
      } else if (extractedCode) {
        missingCodes.push(extractedCode);
      }
    });

    if (foundBooks.length > 0) {
      setBorrowQueue((prev) => [
        ...prev,
        ...foundBooks.map((book) => ({
          key: generateUUID(),
          book_id: book.id,
          ten_sach: book.ten_sach,
          ma_so_sach: book.ma_so_sach || undefined,
          ho_ten: borrowGroupMode === "single" ? sharedBorrower : "",
          ma_the: borrowGroupMode === "single" ? sharedCardCode : "",
          thoi_gian_muon: sharedBorrowDate || today,
          ghi_chu: sharedBorrowNote,
        })),
      ]);
      toast.success(`Đã quét thêm ${foundBooks.length} cuốn sách để cho mượn`);
    }

    if (missingCodes.length > 0) {
      toast.error(`Không tìm thấy sách có mã: ${missingCodes.join(", ")}`);
    }
  };

  const handleQuickCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = quickCodeInput.trim();
    if (!code) return;
    if (actionMode === "return") {
      handleBatchScanForReturn([code]);
    } else {
      handleBatchScanForBorrow([code]);
    }
    setQuickCodeInput("");
  };

  const applyGlobalReturnDateToAll = (newDate: string) => {
    setGlobalReturnDate(newDate);
    setReturnQueue((prev) => prev.map((item) => ({ ...item, thoi_gian_tra: newDate })));
  };

  const handleConfirmBatchReturn = async () => {
    if (returnQueue.length === 0) return;
    const missingDate = returnQueue.find((r) => !r.thoi_gian_tra);
    if (missingDate) {
      toast.error(`Vui lòng chọn ngày trả cho "${missingDate.ten_sach}"`);
      return;
    }

    setSubmitting(true);
    try {
      for (const item of returnQueue) {
        const { error } = await db
          .from("muon_tra")
          .update({
            thoi_gian_tra: item.thoi_gian_tra,
            ghi_chu: item.ghi_chu.trim() || null,
          })
          .eq("id", item.loanId);
        if (error) throw error;
      }
      toast.success(`Đã xác nhận trả thành công ${returnQueue.length} cuốn sách!`);
      setReturnQueue([]);
      onSuccess();
    } catch (err) {
      toast.error("Lỗi khi cập nhật trả sách: " + (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBatchBorrow = async () => {
    if (borrowQueue.length === 0) return;

    if (borrowGroupMode === "single" && !sharedBorrower.trim()) {
      toast.error("Vui lòng nhập họ tên người mượn.");
      return;
    }

    if (borrowGroupMode === "multiple") {
      const invalidIdx = borrowQueue.findIndex((item) => !item.ho_ten.trim());
      if (invalidIdx !== -1) {
        toast.error(`Cuốn thứ ${invalidIdx + 1} chưa nhập họ tên người mượn.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const startStt = (existingRows.reduce((m, r) => Math.max(m, r.stt || 0), 0) || 0) + 1;
      const sharedGeneratedCard =
        sharedCardCode.trim() || `TM-${String(startStt).padStart(3, "0")}`;

      const payload = borrowQueue.map((item, idx) => {
        const stt = startStt + idx;
        const borrowerName =
          borrowGroupMode === "single" ? sharedBorrower.trim() : item.ho_ten.trim();
        const cardCode =
          borrowGroupMode === "single"
            ? sharedGeneratedCard
            : item.ma_the.trim() || `TM-${String(stt).padStart(3, "0")}`;

        return {
          id: generateUUID(),
          stt,
          ma_the: cardCode,
          ho_ten: borrowerName,
          ten_sach: item.ten_sach.trim(),
          ma_so_sach: item.ma_so_sach || null,
          thoi_gian_muon:
            (borrowGroupMode === "single" ? sharedBorrowDate : item.thoi_gian_muon) || today,
          thoi_gian_tra: null,
          ghi_chu:
            (borrowGroupMode === "single"
              ? item.ghi_chu.trim() || sharedBorrowNote.trim()
              : item.ghi_chu.trim()) || null,
        };
      });

      const { error } = await db.from("muon_tra").insert(payload);
      if (error) throw error;

      toast.success(`Đã tạo thành công ${payload.length} phiếu mượn sách!`);
      setBorrowQueue([]);
      setSharedBorrower("");
      setSharedCardCode("");
      setSharedBorrowNote("");
      onSuccess();
    } catch (err) {
      toast.error("Lỗi khi lưu phiếu mượn: " + (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Mode Card */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                <Layers className="h-5 w-5 text-primary shrink-0" />
                <span>Quét hàng loạt Mượn / Trả sách</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Quét liên tiếp nhiều mã QR/barcode hoặc nhập mã để điều chỉnh danh sách trước khi
                xác nhận.
              </CardDescription>
            </div>

            <div className="grid grid-cols-2 rounded-lg border bg-muted p-1 gap-1 w-full sm:w-auto">
              <Button
                type="button"
                variant={actionMode === "return" ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs font-semibold"
                onClick={() => setActionMode("return")}
              >
                <ArrowDownLeft className="mr-1.5 h-3.5 w-3.5" />
                Quét Trả sách
              </Button>
              <Button
                type="button"
                variant={actionMode === "borrow" ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs font-semibold"
                onClick={() => setActionMode("borrow")}
              >
                <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" />
                Quét Mượn sách
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Scan & Quick Code Input Bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="font-semibold shrink-0"
            >
              <QrCode className="mr-2 h-4 w-4" />
              Mở camera quét hàng loạt
            </Button>

            <form onSubmit={handleQuickCodeSubmit} className="flex flex-1 gap-2">
              <Input
                placeholder={
                  actionMode === "return"
                    ? "Nhập / bắn mã sách hoặc mã thẻ đang mượn + Enter..."
                    : "Nhập / bắn mã sách hoặc barcode để cho mượn + Enter..."
                }
                value={quickCodeInput}
                onChange={(e) => setQuickCodeInput(e.target.value)}
                className="h-10 text-xs sm:text-sm"
              />
              <Button type="submit" variant="secondary" className="h-10 px-3 text-xs shrink-0">
                <Plus className="mr-1 h-3.5 w-3.5" />
                Thêm mã
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      {/* Active Mode Body */}
      {actionMode === "return" ? (
        <Card className="border shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <span>Danh sách chờ trả ({returnQueue.length} cuốn)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Đang có {activeLoans.length} phiếu chưa trả trong sổ. Bạn có thể điều chỉnh ngày
                  trả hoặc bỏ bớt trước khi lưu.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Popover open={activeLoanPickerOpen} onOpenChange={setActiveLoanPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="text-xs h-8">
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Chọn từ phiếu đang mượn
                      <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[min(400px,calc(100vw-2rem))] p-0" align="end">
                    <Command>
                      <CommandInput
                        placeholder="Tìm mã thẻ, người mượn, tên sách..."
                        className="h-9 text-xs"
                      />
                      <CommandList className="max-h-[260px] overflow-y-auto">
                        <CommandEmpty className="p-3 text-xs text-muted-foreground text-center">
                          Không có phiếu đang mượn phù hợp.
                        </CommandEmpty>
                        <CommandGroup heading="Phiếu đang mượn">
                          {activeLoans.map((loan) => {
                            const queued = returnQueue.some((q) => q.loanId === loan.id);
                            return (
                              <CommandItem
                                key={loan.id}
                                value={`${loan.ma_the || ""} ${loan.ho_ten} ${loan.ma_so_sach || ""} ${loan.ten_sach}`.trim()}
                                onSelect={() => addLoanToReturnQueue(loan)}
                                className="flex items-center justify-between py-2 cursor-pointer text-xs"
                              >
                                <div className="min-w-0 pr-2 space-y-0.5">
                                  <div className="flex items-center gap-1.5 truncate">
                                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary shrink-0">
                                      {loan.ma_the || `TM-${String(loan.stt).padStart(3, "0")}`}
                                    </span>
                                    <span className="font-semibold truncate">{loan.ten_sach}</span>
                                  </div>
                                  <div className="text-[11px] text-muted-foreground truncate">
                                    {loan.ho_ten}
                                    {loan.ma_so_sach ? ` · Mã sách: ${loan.ma_so_sach}` : ""}
                                  </div>
                                </div>
                                <Check
                                  className={`h-4 w-4 shrink-0 text-emerald-600 ${
                                    queued ? "opacity-100" : "opacity-0"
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

                {returnQueue.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => setReturnQueue([])}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    Xoá hết
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Global Return Date Adjustment */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border bg-muted/30 p-3">
              <Label className="text-xs font-semibold shrink-0">Ngày trả áp dụng chung:</Label>
              <Input
                type="date"
                value={globalReturnDate}
                onChange={(e) => applyGlobalReturnDateToAll(e.target.value)}
                className="h-9 text-xs w-full sm:w-[160px] bg-background"
              />
              <span className="text-[11px] text-muted-foreground">
                Thay đổi sẽ tự cập nhật cho toàn bộ danh sách chờ trả bên dưới (có thể sửa riêng
                từng cuốn).
              </span>
            </div>

            {returnQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground space-y-1.5">
                <QrCode className="h-8 w-8 mx-auto text-muted-foreground/50" />
                <p className="font-medium text-foreground/80">
                  Chưa có sách nào trong hàng đợi trả
                </p>
                <p>Nhấn "Mở camera quét hàng loạt" hoặc chọn nhanh từ "Phiếu đang mượn" để thêm.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {returnQueue.map((item) => (
                  <div
                    key={item.loanId}
                    className="rounded-lg border bg-background p-3 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant="outline"
                            className="font-mono text-[11px] bg-primary/5 text-primary border-primary/20"
                          >
                            {item.ma_the}
                          </Badge>
                          {item.ma_so_sach && (
                            <Badge variant="secondary" className="font-mono text-[11px]">
                              {item.ma_so_sach}
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground">
                            Mượn: {item.thoi_gian_muon || "—"}
                          </span>
                        </div>
                        <div className="font-semibold text-sm text-foreground">{item.ten_sach}</div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1">
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Người mượn:</span>
                          <span className="font-medium text-foreground">{item.ho_ten}</span>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() =>
                          setReturnQueue((prev) => prev.filter((r) => r.loanId !== item.loanId))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Ngày trả</Label>
                        <Input
                          type="date"
                          value={item.thoi_gian_tra}
                          onChange={(e) =>
                            setReturnQueue((prev) =>
                              prev.map((r) =>
                                r.loanId === item.loanId
                                  ? { ...r, thoi_gian_tra: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Ghi chú trả</Label>
                        <Input
                          placeholder="Tình trạng sách khi trả..."
                          value={item.ghi_chu}
                          onChange={(e) =>
                            setReturnQueue((prev) =>
                              prev.map((r) =>
                                r.loanId === item.loanId ? { ...r, ghi_chu: e.target.value } : r,
                              ),
                            )
                          }
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t">
              <Button
                type="button"
                disabled={submitting || returnQueue.length === 0}
                onClick={handleConfirmBatchReturn}
                className="w-full sm:w-auto font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Xác nhận trả ({returnQueue.length} cuốn)
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary shrink-0" />
                  <span>Danh sách quét cho mượn ({borrowQueue.length} cuốn)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Chọn cho 1 người mượn chung hoặc nhập người mượn riêng cho từng cuốn sách vừa
                  quét.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Popover open={borrowBookPickerOpen} onOpenChange={setBorrowBookPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="text-xs h-8">
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Chọn thêm sách
                      <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[min(380px,calc(100vw-2rem))] p-0" align="end">
                    <Command>
                      <CommandInput
                        placeholder="Tìm mã sách, tên sách..."
                        className="h-9 text-xs"
                      />
                      <CommandList className="max-h-[240px] overflow-y-auto">
                        <CommandEmpty className="p-3 text-xs text-muted-foreground text-center">
                          Không thấy sách phù hợp.
                        </CommandEmpty>
                        <CommandGroup heading="Chọn sách để thêm vào danh sách">
                          {registeredBooks.map((b) => (
                            <CommandItem
                              key={b.id}
                              value={`${b.ma_so_sach || ""} ${b.ten_sach} ${b.barcode || ""}`.trim()}
                              onSelect={() => {
                                setBorrowQueue((prev) => [
                                  ...prev,
                                  {
                                    key: generateUUID(),
                                    book_id: b.id,
                                    ten_sach: b.ten_sach,
                                    ma_so_sach: b.ma_so_sach || undefined,
                                    ho_ten: borrowGroupMode === "single" ? sharedBorrower : "",
                                    ma_the: borrowGroupMode === "single" ? sharedCardCode : "",
                                    thoi_gian_muon: sharedBorrowDate || today,
                                    ghi_chu: sharedBorrowNote,
                                  },
                                ]);
                                setBorrowBookPickerOpen(false);
                              }}
                              className="text-xs py-2 cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary shrink-0">
                                  {b.ma_so_sach || "Không mã"}
                                </span>
                                <span className="truncate font-medium">{b.ten_sach}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>

                {borrowQueue.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => setBorrowQueue([])}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    Xoá hết
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Single vs Multiple Borrower Switch */}
            <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
              <div className="grid grid-cols-2 rounded-lg border bg-background p-1 gap-1 max-w-md">
                <Button
                  type="button"
                  variant={borrowGroupMode === "single" ? "default" : "ghost"}
                  size="sm"
                  className="h-8 text-xs font-semibold"
                  onClick={() => setBorrowGroupMode("single")}
                >
                  <UserCheck className="mr-1.5 h-3.5 w-3.5" />1 người mượn chung
                </Button>
                <Button
                  type="button"
                  variant={borrowGroupMode === "multiple" ? "default" : "ghost"}
                  size="sm"
                  className="h-8 text-xs font-semibold"
                  onClick={() => setBorrowGroupMode("multiple")}
                >
                  <Users className="mr-1.5 h-3.5 w-3.5" />
                  Từng người riêng
                </Button>
              </div>

              {borrowGroupMode === "single" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Họ tên người mượn *</Label>
                    <Input
                      placeholder="Ví dụ: Trung uý Nguyễn Văn A"
                      value={sharedBorrower}
                      onChange={(e) => setSharedBorrower(e.target.value)}
                      className="h-9 text-sm bg-background"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold flex items-center gap-1">
                      <CreditCard className="h-3 w-3 text-primary" />
                      Mã thẻ chung
                    </Label>
                    <Input
                      placeholder="Để trống tự cấp TM-xxx"
                      value={sharedCardCode}
                      onChange={(e) => setSharedCardCode(e.target.value)}
                      className="h-9 text-sm font-mono bg-background"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Ngày mượn</Label>
                    <Input
                      type="date"
                      value={sharedBorrowDate}
                      onChange={(e) => setSharedBorrowDate(e.target.value)}
                      className="h-9 text-sm bg-background"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                    <Label className="text-xs font-semibold">Ghi chú chung</Label>
                    <Textarea
                      rows={2}
                      placeholder="Nhập mục đích mượn, thời hạn dự kiến hoặc lưu ý..."
                      value={sharedBorrowNote}
                      onChange={(e) => setSharedBorrowNote(e.target.value)}
                      className="min-h-[58px] text-sm bg-background leading-relaxed resize-y"
                    />
                  </div>
                </div>
              )}
            </div>

            {borrowQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground space-y-1.5">
                <QrCode className="h-8 w-8 mx-auto text-muted-foreground/50" />
                <p className="font-medium text-foreground/80">
                  Chưa có sách nào trong danh sách cho mượn
                </p>
                <p>Nhấn "Mở camera quét hàng loạt" hoặc nhập mã để thêm sách nhanh.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {borrowQueue.map((item, idx) => (
                  <div
                    key={item.key}
                    className="rounded-lg border bg-background p-3 space-y-2.5 shadow-2xs"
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
                        </div>
                        <div className="font-semibold text-sm text-foreground">{item.ten_sach}</div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() =>
                          setBorrowQueue((prev) => prev.filter((b) => b.key !== item.key))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    {borrowGroupMode === "multiple" ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-muted-foreground">
                            Họ tên người mượn *
                          </Label>
                          <Input
                            placeholder="Nhập đầy đủ cấp bậc, họ tên..."
                            value={item.ho_ten}
                            onChange={(e) =>
                              setBorrowQueue((prev) =>
                                prev.map((b) =>
                                  b.key === item.key ? { ...b, ho_ten: e.target.value } : b,
                                ),
                              )
                            }
                            className="h-9 text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold text-muted-foreground">
                              Mã thẻ
                            </Label>
                            <Input
                              placeholder="TM-xxx"
                              value={item.ma_the}
                              onChange={(e) =>
                                setBorrowQueue((prev) =>
                                  prev.map((b) =>
                                    b.key === item.key ? { ...b, ma_the: e.target.value } : b,
                                  ),
                                )
                              }
                              className="h-9 text-sm font-mono"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold text-muted-foreground">
                              Ngày mượn
                            </Label>
                            <Input
                              type="date"
                              value={item.thoi_gian_muon}
                              onChange={(e) =>
                                setBorrowQueue((prev) =>
                                  prev.map((b) =>
                                    b.key === item.key
                                      ? { ...b, thoi_gian_muon: e.target.value }
                                      : b,
                                  ),
                                )
                              }
                              className="h-9 text-sm"
                            />
                          </div>
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-[11px] font-semibold text-muted-foreground">
                            Ghi chú
                          </Label>
                          <Textarea
                            rows={2}
                            placeholder="Nhập ghi chú cho cuốn sách này..."
                            value={item.ghi_chu}
                            onChange={(e) =>
                              setBorrowQueue((prev) =>
                                prev.map((b) =>
                                  b.key === item.key ? { ...b, ghi_chu: e.target.value } : b,
                                ),
                              )
                            }
                            className="min-h-[56px] text-sm leading-relaxed resize-y"
                          />
                        </div>
                      </div>
                    ) : (
                      <Textarea
                        rows={2}
                        placeholder="Ghi chú riêng cho cuốn này (tùy chọn)..."
                        value={item.ghi_chu}
                        onChange={(e) =>
                          setBorrowQueue((prev) =>
                            prev.map((b) =>
                              b.key === item.key ? { ...b, ghi_chu: e.target.value } : b,
                            ),
                          )
                        }
                        className="min-h-[54px] text-sm bg-muted/20 leading-relaxed resize-y"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t">
              <Button
                type="button"
                disabled={submitting || borrowQueue.length === 0}
                onClick={handleConfirmBatchBorrow}
                className="w-full sm:w-auto font-semibold"
              >
                <Check className="mr-2 h-4 w-4" />
                Xác nhận cho mượn ({borrowQueue.length} cuốn)
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <BookQrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        defaultBatchMode
        allowBatchToggle
        title={actionMode === "return" ? "Quét hàng loạt Trả sách" : "Quét hàng loạt Mượn sách"}
        description={
          actionMode === "return"
            ? "Quét liên tiếp các cuốn sách đang được hoàn trả."
            : "Quét liên tiếp các cuốn sách cần lập phiếu mượn."
        }
        onScanned={(code) =>
          actionMode === "return"
            ? handleBatchScanForReturn([code])
            : handleBatchScanForBorrow([code])
        }
        onBatchScanned={(codes) =>
          actionMode === "return"
            ? handleBatchScanForReturn(codes)
            : handleBatchScanForBorrow(codes)
        }
        resolveLabel={(code) => {
          if (actionMode === "return") {
            const { loan, label } = findMatchingActiveLoan(code, new Set());
            return loan
              ? {
                  label: loan.ten_sach,
                  sublabel: `Người mượn: ${loan.ho_ten} (${loan.ma_the || `TM-${String(loan.stt).padStart(3, "0")}`})`,
                  valid: true,
                }
              : {
                  label: `Không thấy phiếu đang mượn (${label})`,
                  valid: false,
                };
          }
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
