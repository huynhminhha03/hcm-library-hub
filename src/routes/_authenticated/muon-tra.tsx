import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  Plus,
  Pencil,
  Trash2,
  FileDown,
  Search,
  X,
  RotateCcw,
  Check,
  ChevronsUpDown,
  BookOpen,
  UserCheck,
  Clock,
  CheckCircle2,
  List,
  LayoutGrid,
  Calendar,
  CreditCard,
  QrCode,
  ScanLine,
  Layers,
  Users,
} from "lucide-react";
import { exportToExcel, parseExcelDate } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { ExcelMuonTraDialog } from "@/components/excel-muon-tra-dialog";
import { BookQrScannerDialog } from "@/components/book-qr-scanner-dialog";
import { MuonNhieuSachTab } from "@/components/muon-nhieu-sach-tab";
import { QuetHangLoatMuonTraTab } from "@/components/quet-hang-loat-muon-tra-tab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsMobile } from "@/hooks/use-mobile";
import { BookLookupItem, findBookByScannedValue } from "@/lib/book-qr";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";
import { createFileRoute, useSearch } from "@tanstack/react-router";
import { format, startOfWeek, endOfWeek, isWithinInterval, parseISO } from "date-fns";

export const Route = createFileRoute("/_authenticated/muon-tra")({ component: MuonTraPage });

type M = {
  id: string;
  stt: number;
  ma_the?: string | null;
  ho_ten: string;
  ten_sach: string;
  ma_so_sach?: string | null;
  thoi_gian_muon: string | null;
  thoi_gian_tra: string | null;
  ky_ten?: string | null;
  ghi_chu: string | null;
};

function formatDateVN(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const [y, m, d] = dateStr.split("-");
    if (y && m && d) return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
    return dateStr;
  } catch {
    return dateStr || "—";
  }
}

function generateMaThe(stt: number): string {
  return `TM-${String(stt).padStart(3, "0")}`;
}

type MuonTraSortKey =
  | "stt"
  | "ma_the"
  | "ho_ten"
  | "ten_sach"
  | "thoi_gian_muon"
  | "thoi_gian_tra"
  | "trang_thai"
  | "ghi_chu";

const MUON_TRA_SORT_OPTIONS: SortOption<MuonTraSortKey>[] = [
  { key: "stt", label: "STT" },
  { key: "ma_the", label: "Mã thẻ mượn" },
  { key: "ho_ten", label: "Người mượn" },
  { key: "ten_sach", label: "Tên sách" },
  { key: "thoi_gian_muon", label: "Ngày mượn" },
  { key: "thoi_gian_tra", label: "Ngày trả" },
  { key: "trang_thai", label: "Trạng thái" },
  { key: "ghi_chu", label: "Ghi chú" },
];

function MuonTraPage() {
  const qc = useQueryClient();
  const isMobile = useIsMobile();
  const routeSearch = useSearch({ strict: false }) as { status?: string; time?: string };
  const [activeTab, setActiveTab] = useState("list");
  const [open, setOpen] = useState(false);
  const [openExcelDialog, setOpenExcelDialog] = useState(false);
  const [mobileScannerOpen, setMobileScannerOpen] = useState(false);
  const [editDialogScannerOpen, setEditDialogScannerOpen] = useState(false);
  const [pendingScannedBooks, setPendingScannedBooks] = useState<BookLookupItem[]>([]);
  const [editing, setEditing] = useState<Partial<M> | null>(null);
  const [bookPopoverOpen, setBookPopoverOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const hasManuallyChangedViewRef = useRef(false);

  useEffect(() => {
    if (isMobile && !hasManuallyChangedViewRef.current) {
      setViewMode("cards");
    }
  }, [isMobile]);

  // Filter states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(() =>
    routeSearch?.status === "borrowing" || routeSearch?.status === "returned"
      ? routeSearch.status
      : "all",
  );
  const [timeFilter, setTimeFilter] = useState<"all" | "day" | "week" | "month">(() =>
    routeSearch?.time === "day" || routeSearch?.time === "week" || routeSearch?.time === "month"
      ? routeSearch.time
      : "all",
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sort, setSort] = useState<SortConfig<MuonTraSortKey> | null>(null);

  useEffect(() => {
    if (routeSearch?.status === "borrowing" || routeSearch?.status === "returned") {
      setStatusFilter(routeSearch.status);
    }
    if (
      routeSearch?.time === "day" ||
      routeSearch?.time === "week" ||
      routeSearch?.time === "month"
    ) {
      setTimeFilter(routeSearch.time);
    }
  }, [routeSearch?.status, routeSearch?.time]);

  const { data: rows = [] } = useQuery({
    queryKey: ["muon_tra"],
    queryFn: async () => {
      const { data, error } = await db.from("muon_tra").select("*").order("stt");
      if (error) throw error;
      return (data as M[]) || [];
    },
  });

  // Query books for searchable dropdown
  const { data: registeredBooks = [] } = useQuery({
    queryKey: ["registered-books-list"],
    queryFn: async () => {
      const { data, error } = await db
        .from("books")
        .select("id, ten_sach, tac_gia, ma_so_sach, barcode, vi_tri")
        .order("ten_sach");
      if (error) return [];
      return (data as unknown as BookLookupItem[]) || [];
    },
  });

  const filteredRows = useMemo(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const todayMonthStr = format(new Date(), "yyyy-MM");
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchName = r.ho_ten.toLowerCase().includes(q);
        const matchBook = r.ten_sach.toLowerCase().includes(q);
        const matchBookCode = (r.ma_so_sach || "").toLowerCase().includes(q);
        const matchCard = (r.ma_the || "").toLowerCase().includes(q);
        const matchNotes = (r.ghi_chu || "").toLowerCase().includes(q);
        const matchStt = String(r.stt).includes(q);
        if (!matchName && !matchBook && !matchBookCode && !matchCard && !matchNotes && !matchStt)
          return false;
      }
      if (statusFilter === "borrowing" && r.thoi_gian_tra) return false;
      if (statusFilter === "returned" && !r.thoi_gian_tra) return false;

      // Custom date inputs
      if (startDate) {
        const dateToCompare = r.thoi_gian_muon || r.thoi_gian_tra;
        if (!dateToCompare || dateToCompare < startDate) return false;
      }
      if (endDate) {
        const dateToCompare = r.thoi_gian_muon || r.thoi_gian_tra;
        if (!dateToCompare || dateToCompare > endDate) return false;
      }

      // Quick time filter
      if (!startDate && !endDate && timeFilter !== "all") {
        const targetDate = r.thoi_gian_muon || r.thoi_gian_tra;
        if (!targetDate) return false;
        const rDateStr = targetDate.slice(0, 10);

        if (timeFilter === "day") {
          if (rDateStr !== todayStr) return false;
        } else if (timeFilter === "month") {
          if (rDateStr.slice(0, 7) !== todayMonthStr) return false;
        } else if (timeFilter === "week") {
          try {
            const rDateObj = parseISO(rDateStr);
            if (!isWithinInterval(rDateObj, { start: weekStart, end: weekEnd })) {
              return false;
            }
          } catch {
            return false;
          }
        }
      }

      return true;
    });
  }, [rows, search, statusFilter, startDate, endDate, timeFilter]);

  const sortedRows = useMemo(
    () =>
      sortItems(filteredRows, sort, {
        stt: (r) => r.stt,
        ma_the: (r) => r.ma_the || generateMaThe(r.stt),
        ho_ten: (r) => r.ho_ten,
        ten_sach: (r) => r.ten_sach,
        thoi_gian_muon: (r) => r.thoi_gian_muon,
        thoi_gian_tra: (r) => r.thoi_gian_tra,
        trang_thai: (r) => (r.thoi_gian_tra ? 1 : 0),
        ghi_chu: (r) => r.ghi_chu,
      }),
    [filteredRows, sort],
  );

  // Statistics calculated dynamically for filtered data
  const metrics = useMemo(() => {
    const totalCount = filteredRows.length;
    const borrowingCount = filteredRows.filter((r) => !r.thoi_gian_tra).length;
    const returnedCount = filteredRows.filter((r) => !!r.thoi_gian_tra).length;
    return { totalCount, borrowingCount, returnedCount };
  }, [filteredRows]);

  const hasFilter =
    search !== "" ||
    statusFilter !== "all" ||
    startDate !== "" ||
    endDate !== "" ||
    timeFilter !== "all";

  function resetFilters() {
    setSearch("");
    setStatusFilter("all");
    setTimeFilter("all");
    setStartDate("");
    setEndDate("");
  }

  async function save() {
    if (!editing?.ho_ten || !editing?.ten_sach)
      return toast.error("Nhập họ tên và chọn/nhập tên sách");

    const stt = editing.stt || (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
    const ma_the = editing.ma_the?.trim() || generateMaThe(stt);

    const payload = {
      ...editing,
      stt,
      ma_the,
    };

    if (editing.id) {
      const { error } = await db.from("muon_tra").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await db.from("muon_tra").insert(payload);
      if (error) return toast.error(error.message);
    }
    toast.success(`Đã lưu phiếu mượn (Mã thẻ: ${ma_the})`);
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["muon_tra"] });
  }

  async function remove(id: string) {
    const { error } = await db.from("muon_tra").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["muon_tra"] });
  }

  function doExport() {
    exportToExcel(
      filteredRows.map((r) => ({
        STT: r.stt,
        "Mã thẻ mượn": r.ma_the || generateMaThe(r.stt),
        "Họ tên người mượn": r.ho_ten,
        "Mã số sách": r.ma_so_sach || "—",
        "Tên sách": r.ten_sach,
        "Ngày mượn": formatDateVN(r.thoi_gian_muon),
        "Ngày trả": formatDateVN(r.thoi_gian_tra),
        "Ghi chú": r.ghi_chu,
      })),
      "so-muon-tra-sach",
    );
  }

  const sampleMuonTraData = [
    {
      STT: 1,
      "Mã thẻ mượn": "TM-001",
      "Họ tên người mượn": "Nguyễn Văn A",
      "Mã số sách": "MS-001",
      "Tên sách": "Nhật ký trong tù",
      "Ngày mượn": format(new Date(), "yyyy-MM-dd"),
      "Ngày trả": "",
      "Ghi chú": "Mượn phục vụ sinh hoạt",
    },
    {
      STT: 2,
      "Mã thẻ mượn": "TM-002",
      "Họ tên người mượn": "Trần Văn B",
      "Mã số sách": "MS-002",
      "Tên sách": "Đường Kách Mệnh",
      "Ngày mượn": "2026-07-01",
      "Ngày trả": "2026-07-10",
      "Ghi chú": "Đã trả đầy đủ",
    },
  ];

  const cleanExcelOptionalText = (v: unknown): string | null => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    if (!s || s === "—" || s === "–" || s === "-") return null;
    return s;
  };

  const muonTraImportColumns: ColumnDef[] = [
    { key: "stt", label: "STT", aliases: ["Số thứ tự"], transform: (v) => (v ? Number(v) : null) },
    {
      key: "ma_the",
      label: "Mã thẻ",
      aliases: ["Mã thẻ mượn", "Thẻ mượn"],
      transform: cleanExcelOptionalText,
    },
    {
      key: "ho_ten",
      label: "Họ tên người mượn",
      aliases: [
        "Họ tên",
        "Họ và tên",
        "Họ và tên người mượn",
        "Họ tên người mượn sách",
        "Người mượn",
        "Tên người mượn",
        "Họ tên độc giả",
        "Độc giả",
        "Cán bộ mượn",
        "Họ tên CBCS",
      ],
      required: true,
      transform: (v) => (v !== undefined && v !== null ? String(v).trim() : ""),
    },
    {
      key: "ma_so_sach",
      label: "Mã sách",
      aliases: ["Mã số sách"],
      transform: cleanExcelOptionalText,
    },
    {
      key: "ten_sach",
      label: "Tên sách",
      aliases: ["Sách", "Tên đầu sách", "Tên sách & Mã sách", "Tên tài liệu"],
      required: true,
      transform: (v) => (v !== undefined && v !== null ? String(v).trim() : ""),
    },
    {
      key: "thoi_gian_muon",
      label: "Ngày mượn",
      aliases: ["Thời gian mượn"],
      transform: (v) => parseExcelDate(v) || format(new Date(), "yyyy-MM-dd"),
    },
    {
      key: "thoi_gian_tra",
      label: "Ngày trả",
      aliases: ["Thời gian trả"],
      transform: (v) => parseExcelDate(v),
    },
    { key: "ghi_chu", label: "Ghi chú", aliases: ["Ghi chú"], transform: cleanExcelOptionalText },
  ];

  async function handleImportMuonTra(importedRows: Record<string, unknown>[]) {
    const currentMaxStt = rows.reduce((max, r) => Math.max(max, r.stt || 0), 0);
    const toInsert = importedRows.map((r, idx) => {
      const rowStt = r.stt ? Number(r.stt) : currentMaxStt + idx + 1;
      const tenSach = String(r.ten_sach || "").trim();
      const rawMaSoSach = cleanExcelOptionalText(r.ma_so_sach);
      const matchedBook =
        (rawMaSoSach &&
          registeredBooks.find(
            (b) => (b.ma_so_sach || "").trim().toLowerCase() === rawMaSoSach.toLowerCase(),
          )) ||
        registeredBooks.find((b) => b.ten_sach.trim().toLowerCase() === tenSach.toLowerCase());

      return {
        stt: rowStt,
        ma_the: cleanExcelOptionalText(r.ma_the) || generateMaThe(rowStt),
        ho_ten: String(r.ho_ten || "").trim(),
        ten_sach: tenSach || matchedBook?.ten_sach || "",
        ma_so_sach: rawMaSoSach || matchedBook?.ma_so_sach || null,
        thoi_gian_muon: r.thoi_gian_muon || format(new Date(), "yyyy-MM-dd"),
        thoi_gian_tra: r.thoi_gian_tra || null,
        ghi_chu: cleanExcelOptionalText(r.ghi_chu),
      };
    });

    const { error } = await db.from("muon_tra").insert(toInsert);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["muon_tra"] });
  }

  function handleMobileQuickScans(rawValues: string[]) {
    const found: BookLookupItem[] = [];
    const missing: string[] = [];

    rawValues.forEach((rawValue) => {
      const { book, extractedCode } = findBookByScannedValue(registeredBooks, rawValue);
      if (book) {
        found.push(book);
      } else if (extractedCode) {
        missing.push(extractedCode);
      }
    });

    if (missing.length > 0) {
      toast.error(`Không tìm thấy sách có mã: ${missing.join(", ")}`);
    }
    if (found.length === 0) return;

    setPendingScannedBooks(found);
    setOpenExcelDialog(true);
    toast.success(
      found.length === 1
        ? `Đã quét sách: ${found[0].ten_sach}`
        : `Đã quét ${found.length} cuốn sách`,
    );
  }

  async function markReturned(r: M) {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const { error } = await db.from("muon_tra").update({ thoi_gian_tra: todayStr }).eq("id", r.id);
    if (error) return toast.error(error.message);
    toast.success(`Đã xác nhận trả sách "${r.ten_sach}"`);
    qc.invalidateQueries({ queryKey: ["muon_tra"] });
  }

  function handleEditDialogScan(rawValue: string) {
    const { book, extractedCode } = findBookByScannedValue(registeredBooks, rawValue);
    if (!book) {
      toast.error(`Không tìm thấy sách có mã "${extractedCode}" trong danh mục.`);
      return;
    }
    setEditing((prev) => ({
      ...prev,
      ten_sach: book.ten_sach,
      ma_so_sach: book.ma_so_sach || null,
    }));
    toast.success(`Đã chọn sách: ${book.ten_sach}`);
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight">Sổ mượn - trả sách</h2>
            <Badge
              variant="outline"
              className="bg-primary/10 text-primary border-primary/20 font-semibold"
            >
              Phòng Hồ Chí Minh
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Theo dõi danh sách độc giả mượn và hoàn trả sách báo chí
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <ExcelImportDialog
            title="Nhập danh sách Mượn trả Sách từ file Excel"
            sampleFileName="mau-nhap-muon-tra-sach"
            sampleData={sampleMuonTraData}
            columns={muonTraImportColumns}
            onImport={handleImportMuonTra}
          />
          <Button variant="outline" onClick={doExport} className="shadow-sm">
            <FileDown className="mr-2 h-4 w-4 text-emerald-600" />
            Xuất Excel
          </Button>
          {isMobile && (
            <Button
              variant="outline"
              onClick={() => setMobileScannerOpen(true)}
              className="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 shadow-sm"
            >
              <QrCode className="mr-2 h-4 w-4" />
              Quét QR
            </Button>
          )}
          <Button
            onClick={() => setOpenExcelDialog(true)}
            className="shadow-md bg-primary text-primary-foreground"
          >
            <Plus className="mr-2 h-4 w-4" />
            Tạo phiếu mượn
          </Button>

          <ExcelMuonTraDialog
            open={openExcelDialog}
            onOpenChange={setOpenExcelDialog}
            registeredBooks={registeredBooks}
            onSuccess={() => qc.invalidateQueries({ queryKey: ["muon_tra"] })}
            existingRows={rows}
            initialScannedBooks={pendingScannedBooks}
            onConsumeInitialScannedBooks={() => setPendingScannedBooks([])}
          />

          <BookQrScannerDialog
            open={mobileScannerOpen}
            onOpenChange={setMobileScannerOpen}
            allowBatchToggle
            onScanned={(code) => handleMobileQuickScans([code])}
            onBatchScanned={handleMobileQuickScans}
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

          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (!v) setEditing(null);
            }}
          >
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <BookOpen className="h-5 w-5 text-primary" />
                  {editing?.id ? "Sửa phiếu mượn" : "Tạo phiếu mượn mới"}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <div className="space-y-1">
                  <Label className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-medium">
                      <CreditCard className="h-4 w-4 text-primary" />
                      Mã thẻ mượn
                    </span>
                    <span className="text-[11px] text-muted-foreground font-normal">
                      Để trống sẽ tự động cấp (TM-xxx)
                    </span>
                  </Label>
                  <Input
                    placeholder="Nhập mã thẻ hoặc để trống để tự động cấp..."
                    value={editing?.ma_the ?? ""}
                    onChange={(e) => setEditing({ ...editing, ma_the: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <Label>Họ tên người mượn *</Label>
                  <Input
                    placeholder="Nhập đầy đủ cấp bậc, họ tên người mượn"
                    value={editing?.ho_ten ?? ""}
                    onChange={(e) => setEditing({ ...editing, ho_ten: e.target.value })}
                    className="h-10 text-sm"
                  />
                </div>

                {/* Searchable Combobox Dropdown for Book Selection */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="flex items-center justify-between flex-1">
                      <span>Tên sách *</span>
                      <span className="text-[11px] text-muted-foreground font-normal">
                        Chọn từ danh mục sách
                      </span>
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs border-primary/40 text-primary"
                      onClick={() => setEditDialogScannerOpen(true)}
                    >
                      <ScanLine className="mr-1 h-3.5 w-3.5" />
                      Quét QR
                    </Button>
                  </div>

                  <Popover open={bookPopoverOpen} onOpenChange={setBookPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={bookPopoverOpen}
                        className="w-full justify-between bg-background font-normal text-left h-10 px-3"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <BookOpen className="h-4 w-4 text-primary shrink-0" />
                          <span className="truncate">
                            {editing?.ten_sach
                              ? editing.ten_sach
                              : "Chọn hoặc tìm kiếm tên sách..."}
                          </span>
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[min(380px,calc(100vw-3rem))] p-0" align="start">
                      <Command>
                        <CommandInput placeholder="Gõ Mã số sách để tìm (vd: MS-001, MS-002)..." />
                        <CommandList className="max-h-[260px] overflow-y-auto">
                          <CommandEmpty className="p-3 text-xs text-muted-foreground text-center">
                            Không thấy mã sách phù hợp. Bạn có thể tự nhập tên sách ở ô bên dưới.
                          </CommandEmpty>
                          <CommandGroup heading="Tìm theo Mã số sách đăng ký">
                            {registeredBooks.map((b) => (
                              <CommandItem
                                key={b.id}
                                value={`${b.ma_so_sach || ""} ${b.ten_sach} ${b.barcode || ""}`.trim()}
                                onSelect={() => {
                                  setEditing({
                                    ...editing,
                                    ten_sach: b.ten_sach,
                                    ma_so_sach: b.ma_so_sach || null,
                                  });
                                  setBookPopoverOpen(false);
                                }}
                                className="flex items-center justify-between py-2 cursor-pointer"
                              >
                                <div className="flex flex-col min-w-0 pr-2 space-y-0.5">
                                  <div className="flex items-center gap-1.5 truncate">
                                    <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                                      {b.ma_so_sach || "Chưa có mã"}
                                    </span>
                                    <span className="font-semibold text-sm truncate">
                                      {b.ten_sach}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground truncate">
                                    {b.tac_gia && <span>Tác giả: {b.tac_gia}</span>}
                                    {b.vi_tri && (
                                      <span className="text-primary font-medium">
                                        📍 {b.vi_tri}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <Check
                                  className={`h-4 w-4 shrink-0 text-primary ${
                                    editing?.ma_so_sach === b.ma_so_sach
                                      ? "opacity-100"
                                      : "opacity-0"
                                  }`}
                                />
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>

                  {/* Secondary/Direct Input */}
                  <Input
                    className="mt-1.5 text-xs placeholder:text-muted-foreground/70"
                    placeholder="Hoặc tự nhập tên sách nếu không có trong danh mục..."
                    value={editing?.ten_sach ?? ""}
                    onChange={(e) => setEditing({ ...editing, ten_sach: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Ngày mượn</Label>
                    <Input
                      type="date"
                      value={editing?.thoi_gian_muon ?? ""}
                      onChange={(e) =>
                        setEditing({ ...editing, thoi_gian_muon: e.target.value || null })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Ngày trả</Label>
                    <Input
                      type="date"
                      value={editing?.thoi_gian_tra ?? ""}
                      onChange={(e) =>
                        setEditing({ ...editing, thoi_gian_tra: e.target.value || null })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Ghi chú</Label>
                  <Textarea
                    rows={3}
                    placeholder="Tình trạng mượn/trả, mục đích mượn..."
                    value={editing?.ghi_chu ?? ""}
                    onChange={(e) => setEditing({ ...editing, ghi_chu: e.target.value })}
                    className="min-h-[76px] text-sm leading-relaxed"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Huỷ
                </Button>
                <Button onClick={save}>Lưu phiếu</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <BookQrScannerDialog
            open={editDialogScannerOpen}
            onOpenChange={setEditDialogScannerOpen}
            onScanned={handleEditDialogScan}
          />
        </div>
      </div>

      {/* Main Feature Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-1 sm:inline-flex w-full sm:w-auto h-auto gap-1 p-1">
          <TabsTrigger
            value="list"
            className="text-xs sm:text-sm py-2 px-3 justify-start sm:justify-center"
          >
            <BookOpen className="mr-1.5 h-4 w-4 shrink-0" />
            Sổ mượn - trả ({rows.length})
          </TabsTrigger>
          <TabsTrigger
            value="multi-borrow"
            className="text-xs sm:text-sm py-2 px-3 justify-start sm:justify-center"
          >
            <Users className="mr-1.5 h-4 w-4 shrink-0" />1 người mượn nhiều cuốn
          </TabsTrigger>
          <TabsTrigger
            value="batch-scan"
            className="text-xs sm:text-sm py-2 px-3 justify-start sm:justify-center"
          >
            <Layers className="mr-1.5 h-4 w-4 shrink-0" />
            Quét hàng loạt Mượn / Trả
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="space-y-6 mt-0">
          {/* Dynamic Summary Metrics */}
          <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3">
            <Card className="bg-gradient-to-br from-primary/10 via-background to-background border-primary/20 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Tổng lượt mượn
                </CardTitle>
                <BookOpen className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-extrabold text-foreground">{metrics.totalCount}</div>
                <p className="text-xs text-muted-foreground mt-1">Lượt mượn trả đã chọn</p>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-amber-500/10 via-background to-background border-amber-500/20 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Đang mượn
                </CardTitle>
                <Clock className="h-5 w-5 text-amber-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-extrabold text-amber-700">
                  {metrics.borrowingCount} cuốn
                </div>
                <p className="text-xs text-muted-foreground mt-1">Chưa hoàn trả lại thư viện</p>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-emerald-500/10 via-background to-background border-emerald-500/20 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Đã trả
                </CardTitle>
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-extrabold text-emerald-700">
                  {metrics.returnedCount} cuốn
                </div>
                <p className="text-xs text-muted-foreground mt-1">Đã trả về kệ sách</p>
              </CardContent>
            </Card>
          </div>

          {/* Filter and View Switcher Bar */}
          <Card className="p-3 sm:p-4 bg-card border shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2.5 items-center flex-1 min-w-0">
                {/* Quick Time Filter Buttons with High Contrast Active State */}
                <div className="flex flex-wrap items-center rounded-lg border bg-muted/60 p-1 gap-1 w-full sm:w-auto">
                  <Button
                    variant={timeFilter === "all" ? "default" : "ghost"}
                    size="sm"
                    className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                    onClick={() => setTimeFilter("all")}
                  >
                    Tất cả
                  </Button>
                  <Button
                    variant={timeFilter === "day" ? "default" : "ghost"}
                    size="sm"
                    className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                    onClick={() => setTimeFilter("day")}
                  >
                    Hôm nay
                  </Button>
                  <Button
                    variant={timeFilter === "week" ? "default" : "ghost"}
                    size="sm"
                    className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                    onClick={() => setTimeFilter("week")}
                  >
                    Tuần này
                  </Button>
                  <Button
                    variant={timeFilter === "month" ? "default" : "ghost"}
                    size="sm"
                    className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                    onClick={() => setTimeFilter("month")}
                  >
                    Tháng này
                  </Button>
                </div>

                <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px]">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Tìm mã thẻ, người mượn, mã sách, tên sách..."
                    className="pl-9 pr-8 bg-background h-9 text-xs"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button
                      onClick={() => setSearch("")}
                      className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="w-full sm:w-[140px]">
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="bg-background h-9 text-xs">
                      <SelectValue placeholder="Trạng thái" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả trạng thái</SelectItem>
                      <SelectItem value="borrowing">Đang mượn</SelectItem>
                      <SelectItem value="returned">Đã trả</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 text-xs text-muted-foreground w-full sm:w-auto">
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0">Từ:</span>
                    <Input
                      type="date"
                      className="w-full sm:w-[135px] h-9 bg-background text-xs"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0">Đến:</span>
                    <Input
                      type="date"
                      className="w-full sm:w-[135px] h-9 bg-background text-xs"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                  </div>
                </div>

                {hasFilter && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetFilters}
                    className="text-muted-foreground hover:text-foreground h-9 text-xs"
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Đặt lại
                  </Button>
                )}
              </div>

              <div className="flex items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 flex-wrap">
                <div className="text-xs text-muted-foreground font-medium">
                  Hiển thị <span className="text-foreground font-bold">{sortedRows.length}</span> /{" "}
                  {rows.length} lượt mượn
                </div>

                <SortSelectControl
                  options={MUON_TRA_SORT_OPTIONS}
                  sort={sort}
                  onChangeSort={setSort}
                />

                {/* View Mode Switcher with High Contrast Active State */}
                <div className="flex items-center rounded-lg border bg-muted p-1 gap-1">
                  <Button
                    variant={viewMode === "table" ? "default" : "ghost"}
                    size="sm"
                    className="h-7 px-2.5 text-xs font-medium"
                    onClick={() => {
                      hasManuallyChangedViewRef.current = true;
                      setViewMode("table");
                    }}
                  >
                    <List className="mr-1 h-3.5 w-3.5" />
                    Bảng
                  </Button>
                  <Button
                    variant={viewMode === "cards" ? "default" : "ghost"}
                    size="sm"
                    className="h-7 px-2.5 text-xs font-medium"
                    onClick={() => {
                      hasManuallyChangedViewRef.current = true;
                      setViewMode("cards");
                    }}
                  >
                    <LayoutGrid className="mr-1 h-3.5 w-3.5" />
                    Thẻ sinh động
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          {/* Content View Modes */}
          {viewMode === "cards" ? (
            /* Card Grid View */
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {sortedRows.length === 0 && (
                <Card className="col-span-full py-12 text-center text-muted-foreground">
                  {hasFilter
                    ? "Không tìm thấy dữ liệu mượn trả phù hợp với bộ lọc"
                    : "Chưa có lượt mượn trả nào"}
                </Card>
              )}
              {sortedRows.map((r) => (
                <Card
                  key={r.id}
                  className="group overflow-hidden border transition-all duration-200 hover:border-primary/50 hover:shadow-md flex flex-col justify-between"
                >
                  <CardHeader className="pb-3 bg-gradient-to-r from-primary/5 via-muted/20 to-transparent">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="secondary" className="font-bold bg-primary/10 text-primary">
                          #{r.stt}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="font-mono text-xs font-semibold bg-background text-primary border-primary/20 gap-1"
                        >
                          <CreditCard className="h-3 w-3 shrink-0" />
                          {r.ma_the || generateMaThe(r.stt)}
                        </Badge>
                        {r.thoi_gian_tra ? (
                          <Badge
                            variant="secondary"
                            className="bg-emerald-500/10 text-emerald-700 font-semibold border-emerald-200 text-[11px]"
                          >
                            Đã trả
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="bg-amber-500/10 text-amber-700 font-semibold border-amber-200 text-[11px]"
                          >
                            Đang mượn
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-primary"
                          onClick={() => {
                            setEditing(r);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Xoá phiếu mượn này?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Không thể hoàn tác hành động này.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Huỷ</AlertDialogCancel>
                              <AlertDialogAction onClick={() => remove(r.id)}>
                                Xoá
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-start gap-2">
                        <BookOpen className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-bold text-base text-foreground leading-snug">
                              {r.ten_sach}
                            </h4>
                            {r.ma_so_sach && (
                              <Badge
                                variant="secondary"
                                className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border"
                              >
                                Mã: {r.ma_so_sach}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                            <UserCheck className="h-3.5 w-3.5 text-muted-foreground" />
                            Người mượn:{" "}
                            <span className="font-semibold text-foreground">{r.ho_ten}</span>
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        <div className="p-2 rounded bg-muted/40 border">
                          <span className="text-muted-foreground block text-[10px] uppercase font-semibold">
                            Ngày mượn
                          </span>
                          <span className="font-medium text-foreground">
                            {formatDateVN(r.thoi_gian_muon)}
                          </span>
                        </div>
                        <div className="p-2 rounded bg-muted/40 border">
                          <span className="text-muted-foreground block text-[10px] uppercase font-semibold">
                            Ngày trả
                          </span>
                          <span className="font-medium text-foreground">
                            {formatDateVN(r.thoi_gian_tra)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {r.ghi_chu && (
                      <p className="text-xs text-muted-foreground italic border-t pt-2 mt-2">
                        Ghi chú: {r.ghi_chu}
                      </p>
                    )}

                    {!r.thoi_gian_tra && (
                      <div className="pt-2 border-t">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-full h-8 text-xs border-emerald-600/30 text-emerald-700 hover:bg-emerald-500/10"
                          onClick={() => markReturned(r)}
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          Đánh dấu đã trả hôm nay
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            /* Table View */
            <Card className="overflow-hidden border shadow-sm">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <SortableTableHead
                        label="STT"
                        sortKey="stt"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                        align="center"
                        className="w-16"
                      />
                      <SortableTableHead
                        label="Mã thẻ mượn"
                        sortKey="ma_the"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                        className="w-32"
                      />
                      <SortableTableHead
                        label="Họ tên người mượn"
                        sortKey="ho_ten"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                        className="min-w-[160px]"
                      />
                      <SortableTableHead
                        label="Tên sách & Mã sách"
                        sortKey="ten_sach"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                        className="min-w-[220px]"
                      />
                      <SortableTableHead
                        label="Ngày mượn"
                        sortKey="thoi_gian_muon"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                        className="w-28"
                      />
                      <SortableTableHead
                        label="Ngày trả"
                        sortKey="thoi_gian_tra"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                        className="w-28"
                      />
                      <SortableTableHead
                        label="Trạng thái"
                        sortKey="trang_thai"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                        className="w-28"
                      />
                      <SortableTableHead
                        label="Ghi chú"
                        sortKey="ghi_chu"
                        sort={sort}
                        onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                      />
                      <TableHead className="w-28 text-right font-bold">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedRows.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={9} className="py-12 text-center text-muted-foreground">
                          {hasFilter
                            ? "Không tìm thấy dữ liệu mượn trả phù hợp"
                            : "Chưa có dữ liệu"}
                        </TableCell>
                      </TableRow>
                    )}
                    {sortedRows.map((r) => (
                      <TableRow key={r.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell className="text-center font-bold text-muted-foreground">
                          {r.stt}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="font-mono text-xs font-semibold bg-primary/10 text-primary border-primary/20 gap-1.5 py-0.5"
                          >
                            <CreditCard className="h-3 w-3 shrink-0" />
                            {r.ma_the || generateMaThe(r.stt)}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-semibold text-foreground">{r.ho_ten}</TableCell>
                        <TableCell className="font-semibold text-foreground">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <BookOpen className="h-4 w-4 text-primary shrink-0" />
                            <span>{r.ten_sach}</span>
                            {r.ma_so_sach && (
                              <Badge
                                variant="secondary"
                                className="font-mono text-[10px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border"
                              >
                                {r.ma_so_sach}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {formatDateVN(r.thoi_gian_muon)}
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {formatDateVN(r.thoi_gian_tra)}
                        </TableCell>
                        <TableCell>
                          {r.thoi_gian_tra ? (
                            <Badge
                              variant="secondary"
                              className="bg-emerald-500/10 text-emerald-700 font-semibold border-emerald-200"
                            >
                              Đã trả
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="bg-amber-500/10 text-amber-700 font-semibold border-amber-200"
                            >
                              Đang mượn
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {r.ghi_chu || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {!r.thoi_gian_tra && (
                              <Button
                                size="icon"
                                variant="ghost"
                                title="Đánh dấu đã trả hôm nay"
                                className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10"
                                onClick={() => markReturned(r)}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-primary"
                              onClick={() => {
                                setEditing(r);
                                setOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Xoá phiếu mượn?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Không thể hoàn tác hành động này.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Huỷ</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => remove(r.id)}>
                                    Xoá
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="multi-borrow" className="mt-0">
          <MuonNhieuSachTab
            registeredBooks={registeredBooks}
            existingRows={rows}
            onSuccess={() => {
              qc.invalidateQueries({ queryKey: ["muon_tra"] });
              setActiveTab("list");
            }}
          />
        </TabsContent>

        <TabsContent value="batch-scan" className="mt-0">
          <QuetHangLoatMuonTraTab
            registeredBooks={registeredBooks}
            existingRows={rows}
            onSuccess={() => {
              qc.invalidateQueries({ queryKey: ["muon_tra"] });
              setActiveTab("list");
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
