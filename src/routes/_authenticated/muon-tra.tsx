import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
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
} from "lucide-react";
import { exportToExcel, parseExcelDate } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/muon-tra")({ component: MuonTraPage });

type M = {
  id: string;
  stt: number;
  ho_ten: string;
  ten_sach: string;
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

function MuonTraPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<M> | null>(null);
  const [bookPopoverOpen, setBookPopoverOpen] = useState(false);

  // Filter states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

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
        .select("id, ten_sach, tac_gia")
        .order("ten_sach");
      if (error) return [];
      return (data as { id: string; ten_sach: string; tac_gia: string }[]) || [];
    },
  });

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchName = r.ho_ten.toLowerCase().includes(q);
        const matchBook = r.ten_sach.toLowerCase().includes(q);
        const matchNotes = (r.ghi_chu || "").toLowerCase().includes(q);
        const matchStt = String(r.stt).includes(q);
        if (!matchName && !matchBook && !matchNotes && !matchStt) return false;
      }
      if (statusFilter === "borrowing" && r.thoi_gian_tra) return false;
      if (statusFilter === "returned" && !r.thoi_gian_tra) return false;

      if (startDate) {
        const dateToCompare = r.thoi_gian_muon || r.thoi_gian_tra;
        if (!dateToCompare || dateToCompare < startDate) return false;
      }
      if (endDate) {
        const dateToCompare = r.thoi_gian_muon || r.thoi_gian_tra;
        if (!dateToCompare || dateToCompare > endDate) return false;
      }

      return true;
    });
  }, [rows, search, statusFilter, startDate, endDate]);

  const hasFilter = search !== "" || statusFilter !== "all" || startDate !== "" || endDate !== "";

  function resetFilters() {
    setSearch("");
    setStatusFilter("all");
    setStartDate("");
    setEndDate("");
  }

  async function save() {
    if (!editing?.ho_ten || !editing?.ten_sach)
      return toast.error("Nhập họ tên và chọn/nhập tên sách");
    if (editing.id) {
      const { error } = await db.from("muon_tra").update(editing).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const stt = (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
      const { error } = await db.from("muon_tra").insert({ ...editing, stt });
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu");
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
        "Họ tên": r.ho_ten,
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
      "STT": 1,
      "Họ tên": "Nguyễn Văn A",
      "Tên sách": "Nhật ký trong tù",
      "Ngày mượn": format(new Date(), "yyyy-MM-dd"),
      "Ngày trả": "",
      "Ghi chú": "Mượn phục vụ sinh hoạt",
    },
    {
      "STT": 2,
      "Họ tên": "Trần Văn B",
      "Tên sách": "Đường Kách Mệnh",
      "Ngày mượn": "2026-07-01",
      "Ngày trả": "2026-07-10",
      "Ghi chú": "Đã trả đầy đủ",
    },
  ];

  const muonTraImportColumns: ColumnDef[] = [
    { key: "stt", label: "STT", aliases: ["Số thứ tự"], transform: (v) => (v ? Number(v) : null) },
    { key: "ho_ten", label: "Họ tên", aliases: ["Họ và tên", "Người mượn"], required: true },
    { key: "ten_sach", label: "Tên sách", aliases: ["Sách"], required: true },
    { key: "thoi_gian_muon", label: "Ngày mượn", aliases: ["Thời gian mượn"], transform: (v) => parseExcelDate(v) || format(new Date(), "yyyy-MM-dd") },
    { key: "thoi_gian_tra", label: "Ngày trả", aliases: ["Thời gian trả"], transform: (v) => parseExcelDate(v) },
    { key: "ghi_chu", label: "Ghi chú", aliases: ["Ghi chú"] },
  ];

  async function handleImportMuonTra(importedRows: Record<string, any>[]) {
    const currentMaxStt = rows.reduce((max, r) => Math.max(max, r.stt || 0), 0);
    const toInsert = importedRows.map((r, idx) => ({
      stt: r.stt ? Number(r.stt) : currentMaxStt + idx + 1,
      ho_ten: String(r.ho_ten || "").trim(),
      ten_sach: String(r.ten_sach || "").trim(),
      thoi_gian_muon: r.thoi_gian_muon || format(new Date(), "yyyy-MM-dd"),
      thoi_gian_tra: r.thoi_gian_tra || null,
      ghi_chu: r.ghi_chu ? String(r.ghi_chu).trim() : null,
    }));

    const { error } = await db.from("muon_tra").insert(toInsert);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["muon_tra"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold">Mượn trả sách</h2>
          <p className="text-sm text-muted-foreground">Theo dõi mượn - trả sách</p>
        </div>
        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          <ExcelImportDialog
            title="Nhập danh sách Mượn trả Sách từ file Excel"
            sampleFileName="mau-nhap-muon-tra-sach"
            sampleData={sampleMuonTraData}
            columns={muonTraImportColumns}
            onImport={handleImportMuonTra}
          />
          <Button variant="outline" onClick={doExport}>
            <FileDown className="mr-2 h-4 w-4" />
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
              <Button onClick={() => setEditing({})}>
                <Plus className="mr-2 h-4 w-4" />
                Thêm
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editing?.id ? "Sửa" : "Thêm"} phiếu mượn</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Họ tên người mượn *</Label>
                  <Input
                    placeholder="Nhập họ tên người mượn"
                    value={editing?.ho_ten ?? ""}
                    onChange={(e) => setEditing({ ...editing, ho_ten: e.target.value })}
                  />
                </div>

                {/* Searchable Combobox Dropdown for Book Selection */}
                <div className="space-y-1">
                  <Label className="flex items-center justify-between">
                    <span>Tên sách *</span>
                    <span className="text-[11px] text-muted-foreground font-normal">
                      Chọn từ danh mục sách
                    </span>
                  </Label>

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
                    <PopoverContent className="w-[380px] p-0" align="start">
                      <Command>
                        <CommandInput placeholder="Gõ để tìm tên sách hoặc tác giả..." />
                        <CommandList className="max-h-[260px] overflow-y-auto">
                          <CommandEmpty className="p-3 text-xs text-muted-foreground text-center">
                            Không thấy sách phù hợp. Bạn có thể tự nhập tên sách ở ô bên dưới.
                          </CommandEmpty>
                          <CommandGroup heading="Sách có sẵn trong sổ đăng ký">
                            {registeredBooks.map((b) => (
                              <CommandItem
                                key={b.id}
                                value={`${b.ten_sach} ${b.tac_gia}`}
                                onSelect={() => {
                                  setEditing({ ...editing, ten_sach: b.ten_sach });
                                  setBookPopoverOpen(false);
                                }}
                                className="flex items-center justify-between py-2 cursor-pointer"
                              >
                                <div className="flex flex-col min-w-0 pr-2">
                                  <span className="font-semibold text-sm truncate">
                                    {b.ten_sach}
                                  </span>
                                  {b.tac_gia && (
                                    <span className="text-xs text-muted-foreground truncate">
                                      Tác giả: {b.tac_gia}
                                    </span>
                                  )}
                                </div>
                                <Check
                                  className={`h-4 w-4 shrink-0 text-primary ${
                                    editing?.ten_sach === b.ten_sach ? "opacity-100" : "opacity-0"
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
                    rows={2}
                    placeholder="Tình trạng mượn/trả..."
                    value={editing?.ghi_chu ?? ""}
                    onChange={(e) => setEditing({ ...editing, ghi_chu: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Huỷ
                </Button>
                <Button onClick={save}>Lưu</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 space-y-3 bg-muted/40">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-2 items-center flex-1 min-w-[280px]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm họ tên, tên sách, ghi chú..."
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
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  <SelectItem value="borrowing">Đang mượn</SelectItem>
                  <SelectItem value="returned">Đã trả</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Từ ngày:</span>
              <Input
                type="date"
                className="w-[145px] h-9 bg-background text-xs"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span>Đến:</span>
              <Input
                type="date"
                className="w-[145px] h-9 bg-background text-xs"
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

          <div className="text-xs text-muted-foreground font-medium">
            Hiển thị <span className="text-foreground font-bold">{filteredRows.length}</span> /{" "}
            {rows.length} lượt mượn
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">STT</TableHead>
                <TableHead>Họ tên</TableHead>
                <TableHead>Tên sách</TableHead>
                <TableHead>Mượn</TableHead>
                <TableHead>Trả</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Ghi chú</TableHead>
                <TableHead className="w-24 text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    {hasFilter ? "Không tìm thấy dữ liệu mượn trả phù hợp" : "Chưa có dữ liệu"}
                  </TableCell>
                </TableRow>
              )}
              {filteredRows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.stt}</TableCell>
                  <TableCell className="font-medium">{r.ho_ten}</TableCell>
                  <TableCell className="font-medium text-foreground">{r.ten_sach}</TableCell>
                  <TableCell>{formatDateVN(r.thoi_gian_muon)}</TableCell>
                  <TableCell>{formatDateVN(r.thoi_gian_tra)}</TableCell>
                  <TableCell>
                    {r.thoi_gian_tra ? (
                      <Badge variant="secondary" className="bg-green-500/10 text-green-700">
                        Đã trả
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-orange-500/10 text-orange-700">
                        Đang mượn
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{r.ghi_chu}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setEditing(r);
                        setOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="icon" variant="ghost">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Xoá?</AlertDialogTitle>
                          <AlertDialogDescription>Không thể hoàn tác.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Huỷ</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
