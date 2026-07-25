import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
} from "lucide-react";
import { exportToExcel, parseExcelDate } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/sach")({ component: SachPage });

type Book = {
  id: string;
  ngay_vao_so: string;
  stt: number;
  tac_gia: string;
  ten_sach: string;
  xuat_ban_noi: string | null;
  xuat_ban_nam: number | null;
  so_luong_kho: string | null;
  so_luong_trang: number | null;
  tien: number | null;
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

function emptyForm(): Partial<Book> {
  return { ngay_vao_so: format(new Date(), "yyyy-MM-dd"), tac_gia: "", ten_sach: "" };
}

function SachPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Book> | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [showNotes, setShowNotes] = useState(true);

  // Filter states
  const [search, setSearch] = useState("");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "on_shelf" | "borrowed">("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const { data: books = [] } = useQuery({
    queryKey: ["books"],
    queryFn: async () => {
      const { data, error } = await db.from("books").select("*").order("stt");
      if (error) throw error;
      return (data as Book[]) || [];
    },
  });

  // Query active borrowings to check book status
  const { data: muonTraList = [] } = useQuery({
    queryKey: ["muon_tra_status_check"],
    queryFn: async () => {
      const { data } = await db.from("muon_tra").select("ten_sach, thoi_gian_tra");
      return data || [];
    },
  });

  const currentlyBorrowedTitles = useMemo(() => {
    const set = new Set<string>();
    muonTraList.forEach((m: any) => {
      if (!m.thoi_gian_tra || String(m.thoi_gian_tra).trim() === "") {
        if (m.ten_sach) set.add(m.ten_sach.trim().toLowerCase());
      }
    });
    return set;
  }, [muonTraList]);

  const isBookBorrowed = (tenSach: string): boolean => {
    if (!tenSach) return false;
    return currentlyBorrowedTitles.has(tenSach.trim().toLowerCase());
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
        const matchAuthor = (b.tac_gia || "").toLowerCase().includes(q);
        const matchPublisher = (b.xuat_ban_noi || "").toLowerCase().includes(q);
        const matchNotes = (b.ghi_chu || "").toLowerCase().includes(q);
        const matchStt = String(b.stt).includes(q);
        if (!matchTitle && !matchAuthor && !matchPublisher && !matchNotes && !matchStt)
          return false;
      }
      if (selectedYear !== "all") {
        if (String(b.xuat_ban_nam) !== selectedYear) return false;
      }
      if (statusFilter === "on_shelf" && isBookBorrowed(b.ten_sach)) return false;
      if (statusFilter === "borrowed" && !isBookBorrowed(b.ten_sach)) return false;

      if (startDate && b.ngay_vao_so < startDate) return false;
      if (endDate && b.ngay_vao_so > endDate) return false;

      return true;
    });
  }, [books, search, selectedYear, statusFilter, startDate, endDate, currentlyBorrowedTitles]);

  // Summary Metrics
  const metrics = useMemo(() => {
    const totalCount = books.length;
    const totalVal = books.reduce((acc, b) => acc + (b.tien || 0), 0);
    const totalPages = books.reduce((acc, b) => acc + (b.so_luong_trang || 0), 0);
    const publishers = new Set(books.map((b) => b.xuat_ban_noi).filter(Boolean)).size;
    const borrowedCount = books.filter((b) => isBookBorrowed(b.ten_sach)).length;
    const onShelfCount = totalCount - borrowedCount;
    return { totalCount, totalVal, totalPages, publishers, borrowedCount, onShelfCount };
  }, [books, currentlyBorrowedTitles]);

  const hasFilter =
    search !== "" ||
    selectedYear !== "all" ||
    statusFilter !== "all" ||
    startDate !== "" ||
    endDate !== "";

  function resetFilters() {
    setSearch("");
    setSelectedYear("all");
    setStatusFilter("all");
    setStartDate("");
    setEndDate("");
  }

  async function save() {
    if (!editing?.ten_sach) return toast.error("Vui lòng nhập tên sách");
    const payload = { ...editing, tac_gia: editing.tac_gia || "" };
    if (editing.id) {
      const { error } = await db.from("books").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Đã cập nhật sách");
    } else {
      const stt = (books.reduce((m, b) => Math.max(m, b.stt), 0) || 0) + 1;
      const { error } = await db.from("books").insert({ ...payload, stt });
      if (error) return toast.error(error.message);
      toast.success("Đã thêm sách mới");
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
    exportToExcel(
      filteredBooks.map((b) => ({
        "Ngày vào sổ": formatDateVN(b.ngay_vao_so),
        STT: b.stt,
        "Tác giả": b.tac_gia,
        "Tên sách": b.ten_sach,
        "Trạng thái": isBookBorrowed(b.ten_sach) ? "Đã mượn" : "Hiện có",
        "Nơi xuất bản": b.xuat_ban_noi,
        "Năm xuất bản": b.xuat_ban_nam,
        Khổ: b.so_luong_kho,
        "Số trang": b.so_luong_trang,
        "Tiền (VNĐ)": b.tien,
        "Ghi chú": b.ghi_chu,
      })),
      "so-dang-ky-sach",
    );
  }

  const sampleBookData = [
    {
      "STT": 1,
      "Tên sách": "Nhật ký trong tù",
      "Tác giả": "Hồ Chí Minh",
      "Nơi xuất bản": "NXB Chính trị Quốc gia Sự thật",
      "Năm xuất bản": 2020,
      "Khổ": "14.5 x 20.5 cm",
      "Số trang": 250,
      "Tiền (VNĐ)": 150000,
      "Ngày vào sổ": format(new Date(), "yyyy-MM-dd"),
      "Ghi chú": "Sách lưu trữ quý",
    },
    {
      "STT": 2,
      "Tên sách": "Đường Kách Mệnh",
      "Tác giả": "Hồ Chí Minh",
      "Nơi xuất bản": "NXB Trẻ",
      "Năm xuất bản": 2021,
      "Khổ": "13 x 19 cm",
      "Số trang": 180,
      "Tiền (VNĐ)": 120000,
      "Ngày vào sổ": format(new Date(), "yyyy-MM-dd"),
      "Ghi chú": "",
    },
  ];

  const bookImportColumns: ColumnDef[] = [
    { key: "stt", label: "STT", aliases: ["Số thứ tự"], transform: (v) => (v ? Number(v) : null) },
    { key: "ten_sach", label: "Tên sách", aliases: ["Sách", "Tên tác phẩm"], required: true },
    { key: "tac_gia", label: "Tác giả", aliases: ["Tác giả"] },
    { key: "xuat_ban_noi", label: "Nơi xuất bản", aliases: ["Nơi XB"] },
    { key: "xuat_ban_nam", label: "Năm xuất bản", aliases: ["Năm XB"], transform: (v) => (v ? Number(v) : null) },
    { key: "so_luong_kho", label: "Khổ", aliases: ["Khổ sách"] },
    { key: "so_luong_trang", label: "Số trang", aliases: ["Trang"], transform: (v) => (v ? Number(v) : null) },
    { key: "tien", label: "Tiền (VNĐ)", aliases: ["Giá tiền", "Tiền"], transform: (v) => (v ? Number(v) : null) },
    { key: "ngay_vao_so", label: "Ngày vào sổ", aliases: ["Ngày nhập"], transform: (v) => parseExcelDate(v) || format(new Date(), "yyyy-MM-dd") },
    { key: "ghi_chu", label: "Ghi chú", aliases: ["Ghi chú"] },
  ];

  async function handleImportBooks(rows: Record<string, any>[]) {
    const currentMaxStt = books.reduce((max, b) => Math.max(max, b.stt || 0), 0);
    const toInsert = rows.map((r, idx) => ({
      stt: r.stt ? Number(r.stt) : currentMaxStt + idx + 1,
      ten_sach: String(r.ten_sach || "").trim(),
      tac_gia: String(r.tac_gia || "").trim(),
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
          />
          <Button variant="outline" onClick={doExport} className="shadow-sm">
            <FileDown className="mr-2 h-4 w-4 text-emerald-600" />
            Xuất Excel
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
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <BookOpen className="h-5 w-5 text-primary" />
                  {editing?.id ? "Sửa thông tin sách" : "Thêm sách mới vào sổ"}
                </DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3 py-2">
                <div className="space-y-1.5">
                  <Label>Ngày vào sổ *</Label>
                  <Input
                    type="date"
                    value={editing?.ngay_vao_so ?? ""}
                    onChange={(e) => setEditing({ ...editing, ngay_vao_so: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Tác giả</Label>
                  <Input
                    placeholder="Tên tác giả / Ký hiệu"
                    value={editing?.tac_gia ?? ""}
                    onChange={(e) => setEditing({ ...editing, tac_gia: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Tác phẩm Mác, Ăng-ghen, Lê-nin ghi <strong>3K1, 3K2</strong>. Văn học ghi <strong>V</strong>.
                  </p>
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label>Tên sách *</Label>
                  <Input
                    placeholder="Nhập tên đầu sách"
                    value={editing?.ten_sach ?? ""}
                    onChange={(e) => setEditing({ ...editing, ten_sach: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Viết đúng tên trang tên sách. Bản sau dùng dấu <strong>"</strong>. Tạp chí ghi cả năm và số.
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
                  <p className="text-[11px] text-muted-foreground">Ghi đầy đủ cả 4 chữ số (ví dụ: 2024).</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Khổ sách</Label>
                  <Input
                    placeholder="vd: 14.5x20.5 cm"
                    value={editing?.so_luong_kho ?? ""}
                    onChange={(e) => setEditing({ ...editing, so_luong_kho: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">Ghi chiều đứng trước, chiều ngang sau cách bởi dấu x.</p>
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
                  <p className="text-[11px] text-muted-foreground">Tổng số trang phần chính văn + phần phụ bản.</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Tiền sách (VNĐ)</Label>
                  <Input
                    type="number"
                    placeholder="150000"
                    value={editing?.tien ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        tien: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">Ghi giá chứng từ. Sách không giá/ấn phẩm quý ghi giá trong [ ].</p>
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label>Ghi chú</Label>
                  <Textarea
                    rows={2}
                    placeholder="Tình trạng, vị trí lưu trữ..."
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
        </div>
      </div>

      {/* Guidance & Rules Banner */}
      <Card className="border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20 shadow-xs">
        <CardHeader className="pb-3 cursor-pointer select-none" onClick={() => setShowNotes(!showNotes)}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-400">
                <Info className="h-4 w-4" />
              </div>
              <CardTitle className="text-sm font-bold text-amber-900 dark:text-amber-300">
                Hướng dẫn & Quy định nghiệp vụ ghi Sổ Đăng ký Sách
              </CardTitle>
            </div>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-amber-700 dark:text-amber-400">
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
                  Viết đúng tên ở trang tên sách (tên dài lược bớt). Sách nhiều bản: bản sau dùng dấu <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">"</code>. Tạp chí phải ghi cả <strong>năm và số</strong>.
                </p>
              </div>

              <div className="p-2.5 rounded-md bg-background border border-amber-500/20 space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />
                  2. Tác giả & Ký hiệu
                </div>
                <p className="text-muted-foreground">
                  Tác phẩm Mác, Ăng-ghen, Lê-nin ghi ký hiệu <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">3K1</code>, <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">3K2</code>. Tác phẩm văn học ghi chữ <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">V</code>.
                </p>
              </div>

              <div className="p-2.5 rounded-md bg-background border border-amber-500/20 space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />
                  3. Năm XB, Khổ & Trang
                </div>
                <p className="text-muted-foreground">
                  Năm XB ghi đủ <strong>4 số</strong> (vd: 2024). Khổ ghi <strong>chiều đứng trước, chiều ngang sau</strong> cách bằng dấu <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">x</code> (vd: 14.5x20.5 cm). Số trang ghi tổng trang chính văn + phụ bản.
                </p>
              </div>

              <div className="p-2.5 rounded-md bg-background border border-amber-500/20 space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />
                  4. Quy định Giá tiền
                </div>
                <p className="text-muted-foreground">
                  Ghi giá chứng từ. Sách không giá: tính giá 1 trang in theo thời giá. Ấn phẩm quý ghi giá ước tính trong hai dấu móc vuông <code className="bg-muted px-1 py-0.5 rounded text-foreground font-mono font-bold">[ ]</code> (hỏi giá thư viện tỉnh, cửa hàng cũ).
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
      <Card className="p-4 bg-card border shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2.5 items-center flex-1">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm theo tên sách, tác giả, nơi xuất bản, ghi chú..."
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

            <div className="w-[160px]">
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

            <div className="w-[140px]">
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

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Từ:</span>
              <Input
                type="date"
                className="w-[140px] h-9 bg-background text-xs"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span>Đến:</span>
              <Input
                type="date"
                className="w-[140px] h-9 bg-background text-xs"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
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

          <div className="flex items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0">
            <div className="text-xs text-muted-foreground font-medium">
              Hiển thị <span className="text-foreground font-bold">{filteredBooks.length}</span> /{" "}
              {books.length} sách
            </div>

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
                  <TableHead className="w-16 text-center font-bold">STT</TableHead>
                  <TableHead className="w-32 font-bold">Ngày vào sổ</TableHead>
                  <TableHead className="min-w-[240px] font-bold">Tác giả & Tên sách</TableHead>
                  <TableHead className="w-32 font-bold">Trạng thái</TableHead>
                  <TableHead className="font-bold">Xuất bản</TableHead>
                  <TableHead className="font-bold">Thông số</TableHead>
                  <TableHead className="w-32 font-bold">Giá tiền</TableHead>
                  <TableHead className="font-bold">Ghi chú</TableHead>
                  <TableHead className="w-24 text-right font-bold">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBooks.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="py-12 text-center text-muted-foreground">
                      {hasFilter
                        ? "Không tìm thấy sách phù hợp với bộ lọc"
                        : "Chưa có sách nào trong danh mục"}
                    </TableCell>
                  </TableRow>
                )}
                {filteredBooks.map((b) => (
                  <TableRow key={b.id} className="hover:bg-muted/40 transition-colors">
                    <TableCell className="text-center font-bold text-muted-foreground">
                      {b.stt}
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
                      {isBookBorrowed(b.ten_sach) ? (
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
                      {b.tien ? `${b.tien.toLocaleString("vi-VN")} đ` : "—"}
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
          {filteredBooks.length === 0 && (
            <Card className="col-span-full py-12 text-center text-muted-foreground">
              {hasFilter
                ? "Không tìm thấy sách phù hợp với bộ lọc"
                : "Chưa có sách nào trong danh mục"}
            </Card>
          )}
          {filteredBooks.map((b) => (
            <Card
              key={b.id}
              className="group overflow-hidden border transition-all duration-200 hover:border-primary/50 hover:shadow-md flex flex-col justify-between"
            >
              <CardHeader className="pb-3 bg-gradient-to-r from-muted/60 via-muted/20 to-transparent">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge
                      variant="secondary"
                      className="font-bold bg-primary/10 text-primary hover:bg-primary/20"
                    >
                      STT {b.stt}
                    </Badge>
                    {isBookBorrowed(b.ten_sach) ? (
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
                  </div>
                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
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
                    {b.tien ? `${b.tien.toLocaleString("vi-VN")} đ` : "—"}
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
