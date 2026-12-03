import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  FileDown,
  Search,
  X,
  RotateCcw,
  BookOpen,
  Book,
  Building2,
  Banknote,
  LayoutGrid,
  List,
  Calendar,
  Sparkles,
  User,
  Info,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  MapPin,
  Barcode,
  QrCode,
  Printer,
} from "lucide-react";
import { exportToExcel, parseExcelDate } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { BookQrScannerDialog } from "@/components/book-qr-scanner-dialog";
import { extractBookCodeFromScan } from "@/lib/book-qr";
import { ViTriSelect } from "@/components/vi-tri-select";
import { generateUniqueEan13Barcode } from "@/lib/barcode";
import { BookBarcodeSvg } from "@/components/book-barcode-svg";
import { BookBarcodePrintDialog, PrintableBookItem } from "@/components/book-barcode-print-dialog";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/sach")({ component: SachPage });

type Book = {
  id: string;
  ngay_vao_so: string;
  stt: number;
  ma_so_sach: string | null;
  barcode?: string | null;
  tac_gia: string;
  ten_sach: string;
  xuat_ban_noi: string | null;
  xuat_ban_nam: number | null;
  so_luong_kho: string | null;
  so_luong_trang: number | null;
  tien: number | null;
  vi_tri: string | null;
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

function formatVndDots(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "";
  const raw =
    typeof val === "number" ? (Number.isFinite(val) ? String(Math.round(val)) : "") : String(val);
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function parseVndNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? Math.round(val) : null;
  const digits = String(val).replace(/\D/g, "");
  return digits ? Number(digits) : null;
}

function emptyForm(): Partial<Book> {
  return {
    ngay_vao_so: format(new Date(), "yyyy-MM-dd"),
    ma_so_sach: "",
    barcode: "",
    tac_gia: "",
    ten_sach: "",
    vi_tri: null,
  };
}

type BookSortKey =
  | "stt"
  | "ma_so_sach"
  | "barcode"
  | "ngay_vao_so"
  | "ten_sach"
  | "vi_tri"
  | "trang_thai"
  | "xuat_ban"
  | "so_luong_trang"
  | "tien"
  | "ghi_chu";

const BOOK_SORT_OPTIONS: SortOption<BookSortKey>[] = [
  { key: "stt", label: "STT" },
  { key: "ma_so_sach", label: "Mã số sách" },
  { key: "barcode", label: "Mã barcode" },
  { key: "ngay_vao_so", label: "Ngày vào sổ" },
  { key: "ten_sach", label: "Tên sách" },
  { key: "vi_tri", label: "Vị trí" },
  { key: "trang_thai", label: "Trạng thái" },
  { key: "xuat_ban", label: "Năm xuất bản" },
  { key: "so_luong_trang", label: "Số trang" },
  { key: "tien", label: "Giá tiền" },
  { key: "ghi_chu", label: "Ghi chú" },
];

function SachPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Book> | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [showNotes, setShowNotes] = useState(true);
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>([]);
  const [printDialogOpen, setPrintDialogOpen] = useState(false);
  const [printTargetBooks, setPrintTargetBooks] = useState<PrintableBookItem[]>([]);

  // Filter states
  const [search, setSearch] = useState("");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedViTri, setSelectedViTri] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "on_shelf" | "borrowed">("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sort, setSort] = useState<SortConfig<BookSortKey> | null>(null);

  const { data: books = [] } = useQuery({
    queryKey: ["books"],
    queryFn: async () => {
      const { data, error } = await db.from("books").select("*").order("stt");
      if (error) throw error;
      return (data as Book[]) || [];
    },
  });

  // Query locations for filter
  const { data: viTriList = [] } = useQuery({
    queryKey: ["vi_tri"],
    queryFn: async () => {
      const { data } = await db.from("vi_tri").select("*").order("ten");
      return (data as { id: string; ten: string }[]) || [];
    },
  });

  // Query active borrowings to check book status
  const { data: muonTraList = [] } = useQuery({
    queryKey: ["muon_tra_status_check"],
    queryFn: async () => {
      const { data } = await db.from("muon_tra").select("ma_so_sach, ten_sach, thoi_gian_tra");
      return data || [];
    },
  });

  const currentlyBorrowedMap = useMemo(() => {
    const codeSet = new Set<string>();
    const titleSet = new Set<string>();
    muonTraList.forEach((m: any) => {
      if (!m.thoi_gian_tra || String(m.thoi_gian_tra).trim() === "") {
        if (m.ma_so_sach) codeSet.add(m.ma_so_sach.trim().toLowerCase());
        if (m.ten_sach) titleSet.add(m.ten_sach.trim().toLowerCase());
      }
    });
    return { codeSet, titleSet };
  }, [muonTraList]);

  const isBookBorrowed = (b: Book): boolean => {
    if (b.ma_so_sach && currentlyBorrowedMap.codeSet.has(b.ma_so_sach.trim().toLowerCase()))
      return true;
    if (
      !b.ma_so_sach &&
      b.ten_sach &&
      currentlyBorrowedMap.titleSet.has(b.ten_sach.trim().toLowerCase())
    )
      return true;
    return false;
  };

  // Unique publish years for filter
  const availableYears = useMemo(() => {
    const set = new Set<number>();
    books.forEach((b) => {
      if (b.xuat_ban_nam) set.add(b.xuat_ban_nam);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [books]);

  // Filtered books
  const filteredBooks = useMemo(() => {
    return books.filter((b) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchTitle = b.ten_sach.toLowerCase().includes(q);
        const matchCode = (b.ma_so_sach || "").toLowerCase().includes(q);
        const matchBarcode = (b.barcode || "").toLowerCase().includes(q);
        const matchAuthor = (b.tac_gia || "").toLowerCase().includes(q);
        const matchPublisher = (b.xuat_ban_noi || "").toLowerCase().includes(q);
        const matchNotes = (b.ghi_chu || "").toLowerCase().includes(q);
        const matchViTri = (b.vi_tri || "").toLowerCase().includes(q);
        const matchStt = String(b.stt).includes(q);
        if (
          !matchTitle &&
          !matchCode &&
          !matchBarcode &&
          !matchAuthor &&
          !matchPublisher &&
          !matchNotes &&
          !matchViTri &&
          !matchStt
        )
          return false;
      }
      if (selectedYear !== "all") {
        if (String(b.xuat_ban_nam) !== selectedYear) return false;
      }
      if (selectedViTri !== "all") {
        if (selectedViTri === "unassigned") {
          if (b.vi_tri) return false;
        } else if (b.vi_tri !== selectedViTri) {
          return false;
        }
      }
      if (statusFilter === "on_shelf" && isBookBorrowed(b)) return false;
      if (statusFilter === "borrowed" && !isBookBorrowed(b)) return false;

      if (startDate && b.ngay_vao_so < startDate) return false;
      if (endDate && b.ngay_vao_so > endDate) return false;

      return true;
    });
  }, [
    books,
    search,
    selectedYear,
    selectedViTri,
    statusFilter,
    startDate,
    endDate,
    currentlyBorrowedMap,
  ]);

  const sortedBooks = useMemo(
    () =>
      sortItems(filteredBooks, sort, {
        stt: (b) => b.stt,
        ma_so_sach: (b) => b.ma_so_sach,
        barcode: (b) => b.barcode,
        ngay_vao_so: (b) => b.ngay_vao_so,
        ten_sach: (b) => b.ten_sach,
        vi_tri: (b) => b.vi_tri,
        trang_thai: (b) => {
          if (b.ma_so_sach && currentlyBorrowedMap.codeSet.has(b.ma_so_sach.trim().toLowerCase())) {
            return 1;
          }
          if (
            !b.ma_so_sach &&
            b.ten_sach &&
            currentlyBorrowedMap.titleSet.has(b.ten_sach.trim().toLowerCase())
          ) {
            return 1;
          }
          return 0;
        },
        xuat_ban: (b) => b.xuat_ban_nam ?? b.xuat_ban_noi,
        so_luong_trang: (b) => b.so_luong_trang,
        tien: (b) => b.tien,
        ghi_chu: (b) => b.ghi_chu,
      }),
    [filteredBooks, sort, currentlyBorrowedMap],
  );

  // Summary Metrics
  const metrics = useMemo(() => {
    const totalCount = books.length;
    const totalVal = books.reduce((acc, b) => acc + (b.tien || 0), 0);
    const totalPages = books.reduce((acc, b) => acc + (b.so_luong_trang || 0), 0);
    const publishers = new Set(books.map((b) => b.xuat_ban_noi).filter(Boolean)).size;
    const borrowedCount = books.filter((b) => isBookBorrowed(b)).length;
    const onShelfCount = totalCount - borrowedCount;
    return { totalCount, totalVal, totalPages, publishers, borrowedCount, onShelfCount };
  }, [books, currentlyBorrowedMap]);

  const selectedIdSet = useMemo(() => new Set(selectedBookIds), [selectedBookIds]);

  const allFilteredSelected =
    sortedBooks.length > 0 && sortedBooks.every((b) => selectedIdSet.has(b.id));

  function toggleSelectBook(id: string) {
    setSelectedBookIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleSelectAllFiltered() {
    const filteredIds = sortedBooks.map((b) => b.id);
    if (filteredIds.length === 0) return;
    setSelectedBookIds((prev) => {
      const next = new Set(prev);
      const everySelected = filteredIds.every((id) => next.has(id));
      if (everySelected) {
        filteredIds.forEach((id) => next.delete(id));
      } else {
        filteredIds.forEach((id) => next.add(id));
      }
      return Array.from(next);
    });
  }

  function handleGenerateBarcodeForEditing() {
    const existingBarcodes = books
      .filter((b) => b.id !== editing?.id)
      .map((b) => b.barcode || "")
      .filter(Boolean);
    const nextBarcode = generateUniqueEan13Barcode(existingBarcodes);
    setEditing((prev) => ({ ...(prev ?? emptyForm()), barcode: nextBarcode }));
    toast.success(`Đã tự sinh mã barcode: ${nextBarcode}`);
  }

  function openPrintForBooks(targetBooks: Book[]) {
    if (targetBooks.length === 0) {
      return toast.error("Không có sách nào để in barcode");
    }
    setPrintTargetBooks(
      targetBooks.map((b) => ({
        id: b.id,
        ten_sach: b.ten_sach,
        ma_so_sach: b.ma_so_sach,
        barcode: b.barcode,
      })),
    );
    setPrintDialogOpen(true);
  }

  async function handleAssignBookBarcodes(updates: Array<{ id: string; barcode: string }>) {
    const persistedUpdates = updates.filter((u) => u.id !== "__draft__");
    for (const u of persistedUpdates) {
      const { error } = await db.from("books").update({ barcode: u.barcode }).eq("id", u.id);
      if (error) throw error;
    }
    setPrintTargetBooks((prev) =>
      prev.map((item) => {
        const hit = updates.find((u) => u.id === item.id);
        return hit ? { ...item, barcode: hit.barcode } : item;
      }),
    );
    if (persistedUpdates.length > 0) {
      qc.invalidateQueries({ queryKey: ["books"] });
    }
  }

  const hasFilter =
    search !== "" ||
    selectedYear !== "all" ||
    selectedViTri !== "all" ||
    statusFilter !== "all" ||
    startDate !== "" ||
    endDate !== "";

  function resetFilters() {
    setSearch("");
    setSelectedYear("all");
    setSelectedViTri("all");
    setStatusFilter("all");
    setStartDate("");
    setEndDate("");
  }

  function handleBookFormQrScanned(rawValue: string) {
    const trimmed = rawValue.trim();
    if (!trimmed) return;

    const { code, titleHint } = extractBookCodeFromScan(trimmed);
    let parsedJson: Record<string, unknown> | null = null;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        parsedJson = obj as Record<string, unknown>;
      }
    } catch {
      // Plain text or URL QR payload
    }

    const scannedMaSo = parsedJson?.ma_so_sach
      ? String(parsedJson.ma_so_sach).trim()
      : parsedJson?.ma_sach
        ? String(parsedJson.ma_sach).trim()
        : "";
    const scannedBarcode = parsedJson?.barcode ? String(parsedJson.barcode).trim() : "";
    const scannedTitle = parsedJson?.ten_sach
      ? String(parsedJson.ten_sach).trim()
      : parsedJson?.title
        ? String(parsedJson.title).trim()
        : titleHint || "";
    const scannedAuthor = parsedJson?.tac_gia ? String(parsedJson.tac_gia).trim() : "";
    const scannedPublisher = parsedJson?.xuat_ban_noi ? String(parsedJson.xuat_ban_noi).trim() : "";
    const scannedYear =
      parsedJson?.xuat_ban_nam && Number.isFinite(Number(parsedJson.xuat_ban_nam))
        ? Number(parsedJson.xuat_ban_nam)
        : null;
    const scannedSize = parsedJson?.so_luong_kho ? String(parsedJson.so_luong_kho).trim() : "";
    const scannedPages =
      parsedJson?.so_luong_trang && Number.isFinite(Number(parsedJson.so_luong_trang))
        ? Number(parsedJson.so_luong_trang)
        : null;
    const scannedPrice =
      parsedJson?.tien !== undefined &&
      parsedJson.tien !== null &&
      String(parsedJson.tien).trim() !== "" &&
      Number.isFinite(Number(parsedJson.tien))
        ? Number(parsedJson.tien)
        : null;
    const scannedViTri = parsedJson?.vi_tri ? String(parsedJson.vi_tri).trim() : null;
    const scannedNotes = parsedJson?.ghi_chu ? String(parsedJson.ghi_chu).trim() : "";

    const primaryValue = scannedBarcode || code || trimmed;

    setEditing((prev) => {
      const base = prev ?? emptyForm();
      const next: Partial<Book> = { ...base };

      next.barcode = primaryValue;
      if (scannedMaSo && !next.ma_so_sach?.trim()) next.ma_so_sach = scannedMaSo;

      if (scannedTitle && !next.ten_sach?.trim()) next.ten_sach = scannedTitle;
      if (scannedAuthor && !next.tac_gia?.trim()) next.tac_gia = scannedAuthor;
      if (scannedPublisher && !next.xuat_ban_noi?.trim()) next.xuat_ban_noi = scannedPublisher;
      if (scannedYear && !next.xuat_ban_nam) next.xuat_ban_nam = scannedYear;
      if (scannedSize && !next.so_luong_kho?.trim()) next.so_luong_kho = scannedSize;
      if (scannedPages && !next.so_luong_trang) next.so_luong_trang = scannedPages;
      if (scannedPrice !== null && (next.tien === undefined || next.tien === null)) {
        next.tien = scannedPrice;
      }
      if (scannedViTri && !next.vi_tri) next.vi_tri = scannedViTri;
      if (scannedNotes && !next.ghi_chu?.trim()) next.ghi_chu = scannedNotes;

      return next;
    });

    const normalizedPrimary = primaryValue.trim().toLowerCase();
    const existingMatch = books.find((b) => {
      if (b.id === editing?.id) return false;
      return (b.barcode || "").trim().toLowerCase() === normalizedPrimary;
    });

    if (existingMatch) {
      toast.warning(
        `Đã điền mã "${primaryValue}", lưu ý mã này trùng với sách "${existingMatch.ten_sach}" đã có trong sổ`,
      );
    } else {
      toast.success(`Đã quét mã barcode: ${primaryValue}`);
    }
  }

  async function save() {
    const ma_so_sach = editing?.ma_so_sach?.trim() || "";
    const ten_sach = editing?.ten_sach?.trim() || "";
    const tac_gia = editing?.tac_gia?.trim() || "";
    const barcode = editing?.barcode?.trim() || null;

    if (!ma_so_sach) return toast.error("Vui lòng nhập mã số sách");
    if (!ten_sach) return toast.error("Vui lòng nhập tên sách");
    if (!tac_gia) return toast.error("Vui lòng nhập tác giả");

    const isDuplicateCode = books.some(
      (b) =>
        b.id !== editing?.id &&
        (b.ma_so_sach || "").trim().toLowerCase() === ma_so_sach.toLowerCase(),
    );
    if (isDuplicateCode) {
      return toast.error(`Mã số sách "${ma_so_sach}" đã tồn tại trong sổ`);
    }

    const stt = editing?.stt || (books.reduce((m, b) => Math.max(m, b.stt), 0) || 0) + 1;

    const payload = {
      ...editing,
      stt,
      ma_so_sach,
      barcode,
      ten_sach,
      tac_gia,
    };

    if (editing?.id) {
      const { error } = await db.from("books").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success(`Đã cập nhật sách (Mã: ${ma_so_sach})`);
    } else {
      const { error } = await db.from("books").insert(payload);
      if (error) return toast.error(error.message);
      toast.success(`Đã thêm sách mới (Mã: ${ma_so_sach})`);
    }
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["books"] });
  }

  async function remove(id: string) {
    const { error } = await db.from("books").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá sách");
    qc.invalidateQueries({ queryKey: ["books"] });
  }

  function doExport() {
    const seenCodes = new Set<string>();
    let skippedDuplicates = 0;
    const uniqueExportBooks = filteredBooks.filter((b) => {
      const code = (b.ma_so_sach || "").trim().toLowerCase();
      if (!code) return true;
      if (seenCodes.has(code)) {
        skippedDuplicates++;
        return false;
      }
      seenCodes.add(code);
      return true;
    });

    exportToExcel(
      uniqueExportBooks.map((b) => ({
        "Ngày vào sổ": formatDateVN(b.ngay_vao_so),
        STT: b.stt,
        "Mã số sách": b.ma_so_sach || "",
        "Mã barcode": b.barcode || "",
        "Tác giả": b.tac_gia,
        "Tên sách": b.ten_sach,
        "Vị trí lưu trữ": b.vi_tri || "Chưa xếp",
        "Trạng thái": isBookBorrowed(b) ? "Đã mượn" : "Hiện có",
        "Nơi xuất bản": b.xuat_ban_noi,
        "Năm xuất bản": b.xuat_ban_nam,
        Khổ: b.so_luong_kho,
        "Số trang": b.so_luong_trang,
        "Tiền (VNĐ)": b.tien,
        "Ghi chú": b.ghi_chu,
      })),
      "so-dang-ky-sach",
    );

    if (skippedDuplicates > 0) {
      toast.info(`Đã bỏ qua ${skippedDuplicates} sách trùng mã số sách khi xuất Excel`);
    }
  }

  const sampleBookData = [
    {
      STT: 1,
      "Mã số sách": "MS-001",
      "Mã barcode": "8934974178901",
      "Tên sách": "Nhật ký trong tù",
      "Tác giả": "Hồ Chí Minh",
      "Vị trí": "Tủ 1 - Tầng 1",
      "Nơi xuất bản": "NXB Chính trị Quốc gia Sự thật",
      "Năm xuất bản": 2020,
      Khổ: "14.5 x 20.5 cm",
      "Số trang": 250,
      "Tiền (VNĐ)": 150000,
      "Ngày vào sổ": format(new Date(), "yyyy-MM-dd"),
      "Ghi chú": "Sách lưu trữ quý",
    },
    {
      STT: 2,
      "Mã số sách": "MS-002",
      "Mã barcode": "",
      "Tên sách": "Đường Kách Mệnh",
      "Tác giả": "Hồ Chí Minh",
      "Vị trí": "Kệ Bác Hồ",
      "Nơi xuất bản": "NXB Trẻ",
      "Năm xuất bản": 2021,
      Khổ: "13 x 19 cm",
      "Số trang": 180,
      "Tiền (VNĐ)": 120000,
      "Ngày vào sổ": format(new Date(), "yyyy-MM-dd"),
      "Ghi chú": "",
    },
  ];

  const bookImportColumns: ColumnDef[] = [
    { key: "stt", label: "STT", aliases: ["Số thứ tự"], transform: (v) => (v ? Number(v) : null) },
    {
      key: "ma_so_sach",
      label: "Mã số sách",
      aliases: ["Mã sách", "Mã số", "Mã ĐK"],
      required: true,
      transform: (v) => {
        const s = v !== undefined && v !== null ? String(v).trim() : "";
        return s === "—" ? "" : s;
      },
    },
    {
      key: "barcode",
      label: "Mã barcode",
      aliases: ["Barcode", "Mã vạch", "Ma barcode"],
      transform: (v) => {
        const s = v !== undefined && v !== null ? String(v).trim() : "";
        return !s || s === "—" ? null : s;
      },
    },
    { key: "ten_sach", label: "Tên sách", aliases: ["Sách", "Tên tác phẩm"], required: true },
    { key: "tac_gia", label: "Tác giả", aliases: ["Tác giả"], required: true },
    { key: "vi_tri", label: "Vị trí", aliases: ["Vị trí lưu trữ", "Kệ", "Tủ"] },
    { key: "xuat_ban_noi", label: "Nơi xuất bản", aliases: ["Nơi XB"] },
    {
      key: "xuat_ban_nam",
      label: "Năm xuất bản",
      aliases: ["Năm XB"],
      transform: (v) => (v ? Number(v) : null),
    },
    { key: "so_luong_kho", label: "Khổ", aliases: ["Khổ sách"] },
    {
      key: "so_luong_trang",
      label: "Số trang",
      aliases: ["Trang"],
      transform: (v) => (v ? Number(v) : null),
    },
    {
      key: "tien",
      label: "Tiền (VNĐ)",
      aliases: ["Giá tiền", "Tiền"],
      transform: (v) => parseVndNumber(v),
    },
    {
      key: "ngay_vao_so",
      label: "Ngày vào sổ",
      aliases: ["Ngày nhập"],
      transform: (v) => parseExcelDate(v) || format(new Date(), "yyyy-MM-dd"),
    },
    { key: "ghi_chu", label: "Ghi chú", aliases: ["Ghi chú"] },
  ];

  async function handleImportBooks(rows: Record<string, unknown>[]) {
    const existingCodes = new Set(
      books.map((b) => (b.ma_so_sach || "").trim().toLowerCase()).filter(Boolean),
    );
    const seenCodes = new Set<string>();
    const uniqueRows: Record<string, unknown>[] = [];
    let skippedCount = 0;

    for (const r of rows) {
      const code = String(r.ma_so_sach || "").trim();
      const normCode = code.toLowerCase();
      if (!normCode || existingCodes.has(normCode) || seenCodes.has(normCode)) {
        skippedCount++;
        continue;
      }
      seenCodes.add(normCode);
      uniqueRows.push(r);
    }

    if (uniqueRows.length === 0) {
      return { importedCount: 0, skippedCount };
    }

    const currentMaxStt = books.reduce((max, b) => Math.max(max, b.stt || 0), 0);
    const toInsert = uniqueRows.map((r, idx) => ({
      stt: r.stt ? Number(r.stt) : currentMaxStt + idx + 1,
      ma_so_sach: String(r.ma_so_sach || "").trim(),
      barcode: r.barcode ? String(r.barcode).trim() : null,
      ten_sach: String(r.ten_sach || "").trim(),
      tac_gia: String(r.tac_gia || "").trim(),
      vi_tri: r.vi_tri ? String(r.vi_tri).trim() : null,
      xuat_ban_noi: r.xuat_ban_noi ? String(r.xuat_ban_noi).trim() : null,
      xuat_ban_nam: r.xuat_ban_nam ? Number(r.xuat_ban_nam) : null,
      so_luong_kho: r.so_luong_kho ? String(r.so_luong_kho).trim() : null,
      so_luong_trang: r.so_luong_trang ? Number(r.so_luong_trang) : null,
      tien: r.tien ? Number(r.tien) : null,
      ngay_vao_so: r.ngay_vao_so || format(new Date(), "yyyy-MM-dd"),
      ghi_chu: r.ghi_chu ? String(r.ghi_chu).trim() : null,
    }));

    const { error } = await db.from("books").insert(toInsert);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["books"] });
    return { importedCount: toInsert.length, skippedCount };
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight">Đăng ký sách</h2>
            <Badge
              variant="outline"
              className="bg-primary/10 text-primary border-primary/20 font-semibold"
            >
              Sổ tổng quát
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Quản lý và theo dõi danh mục sách lưu trữ tại Phòng Hồ Chí Minh
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <ExcelImportDialog
            title="Nhập danh sách Sách từ file Excel"
            sampleFileName="mau-nhap-danh-sach-sach"
            sampleData={sampleBookData}
            columns={bookImportColumns}
            onImport={handleImportBooks}
            duplicateCheck={{
              key: "ma_so_sach",
              existingValues: books.map((b) => b.ma_so_sach || "").filter(Boolean),
              label: "Trùng mã số sách",
            }}
          />
          <Button variant="outline" onClick={doExport} className="shadow-sm">
            <FileDown className="mr-2 h-4 w-4 text-emerald-600" />
            Xuất Excel
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              const chosen =
                selectedBookIds.length > 0
                  ? books.filter((b) => selectedIdSet.has(b.id))
                  : sortedBooks;
              openPrintForBooks(chosen);
            }}
            className="shadow-sm"
            title={
              selectedBookIds.length > 0
                ? `In tem barcode cho ${selectedBookIds.length} sách đã chọn`
                : "In tem barcode cho danh sách sách đang hiển thị"
            }
          >
            <Printer className="mr-2 h-4 w-4 text-primary" />
            {selectedBookIds.length > 0 ? `In barcode (${selectedBookIds.length})` : "In barcode"}
          </Button>
          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (!v) setEditing(null);
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(emptyForm())} className="shadow-md">
                <Plus className="mr-2 h-4 w-4" />
                Thêm sách mới
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <BookOpen className="h-5 w-5 text-primary" />
                  {editing?.id ? "Sửa thông tin sách" : "Thêm sách mới vào sổ"}
                </DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
                <div className="space-y-1.5">
                  <Label>
                    Mã số sách <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    placeholder="vd: MS-001, SHCM-01..."
                    value={editing?.ma_so_sach ?? ""}
                    onChange={(e) => setEditing({ ...editing, ma_so_sach: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Mã số đăng ký / mã quản lý sách (bắt buộc, không trùng).
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5">
                    <Barcode className="h-3.5 w-3.5 text-muted-foreground" />
                    Mã barcode
                  </Label>
                  <div className="flex gap-1.5">
                    <Input
                      placeholder="Quét hoặc nhập mã vạch (tùy chọn)..."
                      value={editing?.barcode ?? ""}
                      onChange={(e) => setEditing({ ...editing, barcode: e.target.value })}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0 gap-1.5 px-2.5"
                      title="Mở camera quét mã QR / Barcode"
                      onClick={() => setQrScannerOpen(true)}
                    >
                      <QrCode className="h-4 w-4 text-primary" />
                      <span className="text-xs font-medium">Quét QR</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="shrink-0 gap-1 px-2.5"
                      title="Tự sinh mã barcode EAN-13 duy nhất nếu sách chưa có mã"
                      onClick={handleGenerateBarcodeForEditing}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      <span className="text-xs font-medium">Tự sinh</span>
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Quét bằng camera / máy quét mã vạch hoặc bấm <strong>Tự sinh</strong> nếu sách
                    chưa có barcode.
                  </p>
                  {editing?.barcode?.trim() && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-md border bg-white px-3 py-2">
                      <div className="h-14 w-48 shrink-0">
                        <BookBarcodeSvg value={editing.barcode} />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 px-2 text-xs text-foreground"
                        onClick={() => {
                          setPrintTargetBooks([
                            {
                              id: editing.id || "__draft__",
                              ten_sach: editing.ten_sach?.trim() || "Sách mới",
                              ma_so_sach: editing.ma_so_sach?.trim() || null,
                              barcode: editing.barcode?.trim() || null,
                            },
                          ]);
                          setPrintDialogOpen(true);
                        }}
                      >
                        <Printer className="h-3.5 w-3.5 text-primary" />
                        In tem
                      </Button>
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label>
                    Ngày vào sổ <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="date"
                    value={editing?.ngay_vao_so ?? ""}
                    onChange={(e) => setEditing({ ...editing, ngay_vao_so: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>
                    Tác giả <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    placeholder="Tên tác giả / Ký hiệu"
                    value={editing?.tac_gia ?? ""}
                    onChange={(e) => setEditing({ ...editing, tac_gia: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Tác phẩm Mác, Ăng-ghen, Lê-nin ghi <strong>3K1, 3K2</strong>. Văn học ghi{" "}
                    <strong>V</strong>.
                  </p>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>
                    Tên sách <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    placeholder="Nhập tên đầu sách"
                    value={editing?.ten_sach ?? ""}
                    onChange={(e) => setEditing({ ...editing, ten_sach: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Viết đúng tên trang tên sách. Bản sau dùng dấu <strong>"</strong>. Tạp chí ghi
                    cả năm và số.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Nơi xuất bản</Label>
                  <Input
                    placeholder="Nhà xuất bản..."
                    value={editing?.xuat_ban_noi ?? ""}
                    onChange={(e) => setEditing({ ...editing, xuat_ban_noi: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Năm xuất bản</Label>
                  <Input
                    type="number"
                    placeholder="vd: 2024"
                    value={editing?.xuat_ban_nam ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        xuat_ban_nam: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Ghi đầy đủ cả 4 chữ số (ví dụ: 2024).
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Khổ sách</Label>
                  <Input
                    placeholder="vd: 14.5x20.5 cm"
                    value={editing?.so_luong_kho ?? ""}
                    onChange={(e) => setEditing({ ...editing, so_luong_kho: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Ghi chiều đứng trước, chiều ngang sau cách bởi dấu x.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Số trang</Label>
                  <Input
                    type="number"
                    placeholder="350"
                    value={editing?.so_luong_trang ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        so_luong_trang: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Tổng số trang phần chính văn + phần phụ bản.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Tiền sách (VNĐ)</Label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    placeholder="150.000"
                    value={formatVndDots(editing?.tien)}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        tien: parseVndNumber(e.target.value),
                      })
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Ghi giá chứng từ. Sách không giá/ấn phẩm quý ghi giá trong [ ].
                  </p>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="flex items-center gap-1.5 font-medium">
                    <MapPin className="h-4 w-4 text-primary" />
                    Vị trí lưu trữ (Kệ/Tủ)
                  </Label>
                  <ViTriSelect
                    value={editing?.vi_tri ?? ""}
                    onChange={(val) => setEditing({ ...editing, vi_tri: val })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Có thể chọn hoặc Thêm / Sửa / Xoá các vị trí trực tiếp trong menu dropdown này.
                  </p>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Ghi chú</Label>
                  <Textarea
                    rows={2}
                    placeholder="Tình trạng, lưu ý đặc biệt..."
                    value={editing?.ghi_chu ?? ""}
                    onChange={(e) => setEditing({ ...editing, ghi_chu: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Huỷ
                </Button>
                <Button onClick={save}>Lưu thông tin</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <BookQrScannerDialog
            open={qrScannerOpen}
            onOpenChange={setQrScannerOpen}
            onScanned={handleBookFormQrScanned}
            defaultBatchMode={false}
            allowBatchToggle={false}
            title="Quét mã QR / Barcode sách"
            description="Đưa mã QR hoặc mã vạch trên sách vào khung camera (hoặc chọn ảnh) để tự động điền vào ô Mã barcode."
          />

          <BookBarcodePrintDialog
            open={printDialogOpen}
            onOpenChange={setPrintDialogOpen}
            books={printTargetBooks}
            allExistingBarcodes={books.map((b) => b.barcode || "").filter(Boolean)}
            onAssignBarcodes={handleAssignBookBarcodes}
          />
        </div>
      </div>

      {/* Guidance & Rules Banner */}
      <Card className="border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20 shadow-xs">
        <CardHeader
          className="pb-3 cursor-pointer select-none"
          onClick={() => setShowNotes(!showNotes)}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-400">
                <Info className="h-4 w-4" />
              </div>
              <CardTitle className="text-sm font-bold text-amber-900 dark:text-amber-300">
                Hướng dẫn & Quy định nghiệp vụ ghi Sổ Đăng ký Sách
              </CardTitle>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-amber-700 dark:text-amber-400"
            >
              {showNotes ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          </div>
        </CardHeader>
        {showNotes && (
          <CardContent className="pt-0 text-xs space-y-2 text-foreground/90 leading-relaxed border-t border-amber-500/20 mt-1">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 pt-3">
              <div className="p-2.5 rounded-md bg-background border border-amber-500/20 space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />
                  1. Tên sách & Tạp chí
                </div>
                <p className="text-muted-foreground">
                  Viết đúng tên ở trang tên sách (tên dài lược bớt). Sách nhiều bản: bản sau dùng
                  dấu{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">
                    "
                  </code>
                  . Tạp chí phải ghi cả <strong>năm và số</strong>.
                </p>
              </div>

              <div className="p-2.5 rounded-md bg-background border border-amber-500/20 space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />
                  2. Tác giả & Ký hiệu
                </div>
                <p className="text-muted-foreground">
                  Tác phẩm Mác, Ăng-ghen, Lê-nin ghi ký hiệu{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">
                    3K1
                  </code>
                  ,{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">
                    3K2
                  </code>
                  . Tác phẩm văn học ghi chữ{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">
                    V
                  </code>
                  .
                </p>
              </div>

              <div className="p-2.5 rounded-md bg-background border border-amber-500/20 space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />
                  3. Năm XB, Khổ & Trang
                </div>
                <p className="text-muted-foreground">
                  Năm XB ghi đủ <strong>4 số</strong> (vd: 2024). Khổ ghi{" "}
                  <strong>chiều đứng trước, chiều ngang sau</strong> cách bằng dấu{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">
                    x
                  </code>{" "}
                  (vd: 14.5x20.5 cm). Số trang ghi tổng trang chính văn + phụ bản.
                </p>
              </div>

              <div className="p-2.5 rounded-md bg-background border border-amber-500/20 space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />
                  4. Quy định Giá tiền
                </div>
                <p className="text-muted-foreground">
                  Ghi giá chứng từ. Sách không giá: tính giá 1 trang in theo thời giá. Ấn phẩm quý
                  ghi giá ước tính trong hai dấu móc vuông{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">
                    [ ]
                  </code>{" "}
                  (hỏi giá thư viện tỉnh, cửa hàng cũ).
                </p>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Summary Statistics Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-gradient-to-br from-primary/10 via-background to-background border-primary/20 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Tổng số sách
            </CardTitle>
            <BookOpen className="h-5 w-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-foreground">{metrics.totalCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Đầu sách trong sổ</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-500/10 via-background to-background border-emerald-500/20 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Hiện có
            </CardTitle>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-emerald-700">{metrics.onShelfCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Sẵn sàng phục vụ đọc</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-500/10 via-background to-background border-orange-500/20 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Đã mượn
            </CardTitle>
            <Book className="h-5 w-5 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-orange-700">{metrics.borrowedCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Đang phục vụ mượn</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-500/10 via-background to-background border-purple-500/20 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Tổng giá trị
            </CardTitle>
            <Banknote className="h-5 w-5 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-purple-700">
              {metrics.totalVal > 0 ? `${metrics.totalVal.toLocaleString("vi-VN")} đ` : "0 đ"}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Tổng giá trị sách</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and View Switcher Bar */}
      <Card className="p-3 sm:p-4 bg-card border shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2.5 items-center flex-1 min-w-0">
            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm theo mã số, barcode, tên sách, tác giả, nơi xuất bản, vị trí..."
                className="pl-9 pr-8 bg-background"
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

            <div className="w-[calc(50%-0.3125rem)] sm:w-[160px]">
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  <SelectItem value="on_shelf">🟢 Hiện có</SelectItem>
                  <SelectItem value="borrowed">🟠 Đã mượn</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-[calc(50%-0.3125rem)] sm:w-[160px]">
              <Select value={selectedViTri} onValueChange={setSelectedViTri}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Vị trí lưu trữ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả vị trí</SelectItem>
                  <SelectItem value="unassigned">📍 Chưa xếp vị trí</SelectItem>
                  {viTriList.map((vt) => (
                    <SelectItem key={vt.id} value={vt.ten}>
                      📍 {vt.ten}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-[140px]">
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Năm xuất bản" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả năm XB</SelectItem>
                  {availableYears.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      Năm {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 text-xs text-muted-foreground w-full sm:w-auto">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0">Từ:</span>
                <Input
                  type="date"
                  className="w-full sm:w-[140px] h-9 bg-background text-xs"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="shrink-0">Đến:</span>
                <Input
                  type="date"
                  className="w-full sm:w-[140px] h-9 bg-background text-xs"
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
                className="text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Đặt lại
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 flex-wrap">
            <div className="text-xs text-muted-foreground font-medium flex items-center gap-2 flex-wrap">
              <span>
                Hiển thị <span className="text-foreground font-bold">{sortedBooks.length}</span> /{" "}
                {books.length} sách
              </span>
              {selectedBookIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedBookIds([])}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors"
                >
                  Đã chọn {selectedBookIds.length} · Bỏ chọn
                </button>
              )}
            </div>

            <SortSelectControl options={BOOK_SORT_OPTIONS} sort={sort} onChangeSort={setSort} />

            {/* View Mode Toggle */}
            <div className="flex items-center rounded-lg border bg-muted p-1">
              <Button
                variant={viewMode === "table" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs font-medium"
                onClick={() => setViewMode("table")}
              >
                <List className="mr-1 h-3.5 w-3.5" />
                Bảng
              </Button>
              <Button
                variant={viewMode === "grid" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs font-medium"
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid className="mr-1 h-3.5 w-3.5" />
                Thẻ sách
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Content View Modes */}
      {viewMode === "table" ? (
        <Card className="overflow-hidden shadow-sm border">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-10 text-center">
                    <Checkbox
                      checked={allFilteredSelected}
                      onCheckedChange={toggleSelectAllFiltered}
                      aria-label="Chọn tất cả sách đang hiển thị"
                    />
                  </TableHead>
                  <SortableTableHead
                    label="STT"
                    sortKey="stt"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    align="center"
                    className="w-16"
                  />
                  <SortableTableHead
                    label="Mã số sách"
                    sortKey="ma_so_sach"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="w-28"
                  />
                  <SortableTableHead
                    label="Mã barcode"
                    sortKey="barcode"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="w-32"
                  />
                  <SortableTableHead
                    label="Ngày vào sổ"
                    sortKey="ngay_vao_so"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="w-32"
                  />
                  <SortableTableHead
                    label="Tác giả & Tên sách"
                    sortKey="ten_sach"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="min-w-[240px]"
                  />
                  <SortableTableHead
                    label="Vị trí lưu trữ"
                    sortKey="vi_tri"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="w-36"
                  />
                  <SortableTableHead
                    label="Trạng thái"
                    sortKey="trang_thai"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="w-32"
                  />
                  <SortableTableHead
                    label="Xuất bản"
                    sortKey="xuat_ban"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  />
                  <SortableTableHead
                    label="Thông số"
                    sortKey="so_luong_trang"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  />
                  <SortableTableHead
                    label="Giá tiền"
                    sortKey="tien"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="w-32"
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
                {sortedBooks.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={13} className="py-12 text-center text-muted-foreground">
                      {hasFilter
                        ? "Không tìm thấy sách phù hợp với bộ lọc"
                        : "Chưa có sách nào trong danh mục"}
                    </TableCell>
                  </TableRow>
                )}
                {sortedBooks.map((b) => (
                  <TableRow key={b.id} className="hover:bg-muted/40 transition-colors">
                    <TableCell className="text-center">
                      <Checkbox
                        checked={selectedIdSet.has(b.id)}
                        onCheckedChange={() => toggleSelectBook(b.id)}
                        aria-label={`Chọn sách ${b.ten_sach}`}
                      />
                    </TableCell>
                    <TableCell className="text-center font-bold text-muted-foreground">
                      {b.stt}
                    </TableCell>
                    <TableCell>
                      {b.ma_so_sach ? (
                        <Badge
                          variant="secondary"
                          className="font-mono text-xs font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border"
                        >
                          {b.ma_so_sach}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {b.barcode ? (
                        <Badge
                          variant="outline"
                          className="font-mono text-[11px] font-medium gap-1 bg-muted/40"
                        >
                          <Barcode className="h-3 w-3 shrink-0 text-muted-foreground" />
                          {b.barcode}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">—</span>
                      )}
                    </TableCell>
                    <TableCell className="font-medium text-foreground text-sm">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        {formatDateVN(b.ngay_vao_so)}
                      </div>
                    </TableCell>
                    <TableCell className="min-w-[240px]">
                      <div className="font-bold text-foreground text-base leading-tight">
                        {b.ten_sach}
                      </div>
                      <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                        <User className="h-3 w-3 text-primary" />
                        <span>{b.tac_gia || "Khuyết danh"}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {b.vi_tri ? (
                        <Badge
                          variant="outline"
                          className="bg-primary/10 text-primary border-primary/20 text-[11px] font-semibold gap-1 py-0.5 whitespace-nowrap"
                        >
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[120px]">{b.vi_tri}</span>
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {isBookBorrowed(b) ? (
                        <Badge
                          variant="outline"
                          className="bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/30 text-[11px] font-semibold gap-1.5 py-0.5 whitespace-nowrap"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
                          Đã mượn
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[11px] font-semibold gap-1.5 py-0.5 whitespace-nowrap"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Hiện có
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{b.xuat_ban_noi || "—"}</div>
                      {b.xuat_ban_nam && (
                        <Badge
                          variant="outline"
                          className="mt-1 text-[11px] font-semibold text-muted-foreground"
                        >
                          Năm {b.xuat_ban_nam}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs space-y-0.5 text-muted-foreground">
                        {b.so_luong_kho && (
                          <div>
                            Khổ:{" "}
                            <span className="font-medium text-foreground">{b.so_luong_kho}</span>
                          </div>
                        )}
                        {b.so_luong_trang && (
                          <div>
                            Trang:{" "}
                            <span className="font-medium text-foreground">
                              {b.so_luong_trang} trang
                            </span>
                          </div>
                        )}
                        {!b.so_luong_kho && !b.so_luong_trang && "—"}
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold text-emerald-700">
                      {b.tien ? `${formatVndDots(b.tien)} đ` : "—"}
                    </TableCell>
                    <TableCell className="max-w-xs text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                      {b.ghi_chu || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          title="In tem barcode"
                          onClick={() => openPrintForBooks([b])}
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          onClick={() => {
                            setEditing(b);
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
                              <AlertDialogTitle>Xoá đầu sách này?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Hành động xoá "{b.ten_sach}" không thể hoàn tác.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Huỷ</AlertDialogCancel>
                              <AlertDialogAction onClick={() => remove(b.id)}>
                                Xoá sách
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
      ) : (
        /* Grid Card View */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sortedBooks.length === 0 && (
            <Card className="col-span-full py-12 text-center text-muted-foreground">
              {hasFilter
                ? "Không tìm thấy sách phù hợp với bộ lọc"
                : "Chưa có sách nào trong danh mục"}
            </Card>
          )}
          {sortedBooks.map((b) => (
            <Card
              key={b.id}
              className="group overflow-hidden border transition-all duration-200 hover:border-primary/50 hover:shadow-md flex flex-col justify-between"
            >
              <CardHeader className="pb-3 bg-gradient-to-r from-muted/60 via-muted/20 to-transparent">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Checkbox
                      checked={selectedIdSet.has(b.id)}
                      onCheckedChange={() => toggleSelectBook(b.id)}
                      aria-label={`Chọn sách ${b.ten_sach}`}
                    />
                    <Badge
                      variant="secondary"
                      className="font-bold bg-primary/10 text-primary hover:bg-primary/20"
                    >
                      STT {b.stt}
                    </Badge>
                    {b.ma_so_sach && (
                      <Badge variant="outline" className="font-mono text-[11px] font-semibold">
                        {b.ma_so_sach}
                      </Badge>
                    )}
                    {b.barcode && (
                      <Badge
                        variant="outline"
                        className="font-mono text-[11px] gap-1 text-muted-foreground"
                      >
                        <Barcode className="h-3 w-3 shrink-0" />
                        {b.barcode}
                      </Badge>
                    )}
                    {isBookBorrowed(b) ? (
                      <Badge
                        variant="outline"
                        className="bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/30 text-[11px] font-semibold gap-1 py-0.5"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
                        Đã mượn
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[11px] font-semibold gap-1 py-0.5"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Hiện có
                      </Badge>
                    )}
                    {b.vi_tri && (
                      <Badge
                        variant="outline"
                        className="bg-primary/10 text-primary border-primary/20 text-[11px] font-semibold gap-1 py-0.5"
                      >
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate max-w-[110px]">{b.vi_tri}</span>
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-primary"
                      title="In tem barcode"
                      onClick={() => openPrintForBooks([b])}
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-primary"
                      onClick={() => {
                        setEditing(b);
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
                          <AlertDialogTitle>Xoá sách?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Hành động xoá "{b.ten_sach}" không thể hoàn tác.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Huỷ</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(b.id)}>Xoá</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
                <CardTitle className="text-lg font-bold line-clamp-2 mt-2 group-hover:text-primary transition-colors">
                  {b.ten_sach}
                </CardTitle>
                <CardDescription className="flex items-center gap-1 text-xs mt-1">
                  <User className="h-3 w-3 text-primary shrink-0" />
                  <span className="truncate">{b.tac_gia || "Khuyết danh"}</span>
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3 pt-3 text-xs text-muted-foreground flex-1">
                <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/40 p-2.5">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Xuất bản:</span>
                    <span className="font-semibold text-foreground truncate block">
                      {b.xuat_ban_noi || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Năm XB:</span>
                    <span className="font-semibold text-foreground block">
                      {b.xuat_ban_nam ? `Năm ${b.xuat_ban_nam}` : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Số trang:</span>
                    <span className="font-semibold text-foreground block">
                      {b.so_luong_trang ? `${b.so_luong_trang} trang` : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Khổ sách:</span>
                    <span className="font-semibold text-foreground block">
                      {b.so_luong_kho || "—"}
                    </span>
                  </div>
                </div>

                {b.ghi_chu && (
                  <p className="text-xs text-muted-foreground line-clamp-2 italic bg-muted/20 p-2 rounded">
                    "{b.ghi_chu}"
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t text-xs">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    Vào sổ: {formatDateVN(b.ngay_vao_so)}
                  </span>
                  <span className="font-bold text-sm text-emerald-700">
                    {b.tien ? `${formatVndDots(b.tien)} đ` : "—"}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
