import { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db, type DonVi, INITIAL_DON_VI_DATA } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  FileDown,
  Search,
  X,
  RotateCcw,
  Calendar,
  List,
  LayoutGrid,
  Newspaper,
  Send,
  Building2,
  FileSpreadsheet,
} from "lucide-react";
import { exportToExcel, parseExcelDate } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { UnitTreeSelect } from "@/components/unit-tree-select";
import { ExcelCapPhatDialog } from "@/components/excel-cap-phat-dialog";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";
import { createFileRoute, useSearch } from "@tanstack/react-router";
import { format, startOfWeek, endOfWeek, isWithinInterval, parseISO } from "date-fns";

export const Route = createFileRoute("/_authenticated/cap-phat-bao")({ component: CapPhatBaoPage });

type CPB = {
  id: string;
  ten_bao: string;
  don_vi: string;
  ngay_dang_ky: string;
  bao_id: string | null;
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

function formatMonthVN(monthStr: string): string {
  try {
    const [y, m] = monthStr.split("-");
    if (y && m) return `Tháng ${m}/${y}`;
    return monthStr;
  } catch {
    return monthStr;
  }
}

type CapPhatSortKey = "ten_bao" | "don_vi" | "ngay_dang_ky";

const CAP_PHAT_SORT_OPTIONS: SortOption<CapPhatSortKey>[] = [
  { key: "ten_bao", label: "Tên báo" },
  { key: "don_vi", label: "Đơn vị nhận" },
  { key: "ngay_dang_ky", label: "Ngày đăng ký" },
];

function CapPhatBaoPage() {
  const qc = useQueryClient();
  const routeSearch = useSearch({ strict: false }) as { time?: string };
  const [open, setOpen] = useState(false);
  const [openExcelDialog, setOpenExcelDialog] = useState(false);
  const [editing, setEditing] = useState<Partial<CPB> | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  // Filter states
  const [search, setSearch] = useState("");
  const [selectedBao, setSelectedBao] = useState<string>("all");
  const [timeFilter, setTimeFilter] = useState<"all" | "day" | "week" | "month">(() =>
    routeSearch?.time === "day" || routeSearch?.time === "week" || routeSearch?.time === "month"
      ? routeSearch.time
      : "all",
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sort, setSort] = useState<SortConfig<CapPhatSortKey> | null>(null);

  useEffect(() => {
    if (
      routeSearch?.time === "day" ||
      routeSearch?.time === "week" ||
      routeSearch?.time === "month"
    ) {
      setTimeFilter(routeSearch.time);
    }
  }, [routeSearch?.time]);

  const { data: rows = [] } = useQuery({
    queryKey: ["cap_phat_bao"],
    queryFn: async () => {
      const { data, error } = await db
        .from("cap_phat_bao")
        .select("*")
        .order("ngay_dang_ky", { ascending: false });
      if (error) throw error;
      return (data as CPB[]) || [];
    },
  });

  const { data: baos = [] } = useQuery({
    queryKey: ["bao-list"],
    queryFn: async () => {
      const { data } = await db.from("bao").select("id, ten_bao").order("ten_bao");
      return (data ?? []) as { id: string; ten_bao: string }[];
    },
  });

  const { data: units = [] } = useQuery({
    queryKey: ["don_vi"],
    queryFn: async () => {
      const { data } = await db.from("don_vi").select("*");
      const list = (data as DonVi[]) || [];
      if (list.length === 0) {
        await db.from("don_vi").upsert(INITIAL_DON_VI_DATA, { onConflict: "ten" });
        const refetched = await db.from("don_vi").select("*");
        return (refetched.data as DonVi[]) || INITIAL_DON_VI_DATA;
      }
      return list;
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
        const matchTitle = r.ten_bao.toLowerCase().includes(q);
        const matchUnit = r.don_vi.toLowerCase().includes(q);
        if (!matchTitle && !matchUnit) return false;
      }
      if (selectedBao !== "all") {
        if (r.bao_id) {
          if (r.bao_id !== selectedBao) return false;
        } else {
          const targetBao = baos.find((b) => b.id === selectedBao);
          if (targetBao && r.ten_bao.toLowerCase() !== targetBao.ten_bao.toLowerCase())
            return false;
        }
      }
      if (startDate && r.ngay_dang_ky < startDate) return false;
      if (endDate && r.ngay_dang_ky > endDate) return false;

      // Quick time filter
      if (!startDate && !endDate && timeFilter !== "all") {
        const rDateStr = r.ngay_dang_ky ? r.ngay_dang_ky.slice(0, 10) : "";
        if (!rDateStr) return false;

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
  }, [rows, search, selectedBao, startDate, endDate, timeFilter, baos]);

  const sortedRows = useMemo(
    () =>
      sortItems(filteredRows, sort, {
        ten_bao: (r) => r.ten_bao,
        don_vi: (r) => r.don_vi,
        ngay_dang_ky: (r) => r.ngay_dang_ky,
      }),
    [filteredRows, sort],
  );

  const hasFilter =
    search !== "" ||
    selectedBao !== "all" ||
    startDate !== "" ||
    endDate !== "" ||
    timeFilter !== "all";

  function resetFilters() {
    setSearch("");
    setSelectedBao("all");
    setTimeFilter("all");
    setStartDate("");
    setEndDate("");
  }

  async function save() {
    if (!editing?.ten_bao || !editing?.don_vi) return toast.error("Nhập tên báo và đơn vị");
    if (editing.id) {
      const { error } = await db
        .from("cap_phat_bao")
        .update({
          ten_bao: editing.ten_bao,
          don_vi: editing.don_vi,
          ngay_dang_ky: editing.ngay_dang_ky,
          bao_id: editing.bao_id,
        })
        .eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await db.from("cap_phat_bao").insert({
        ten_bao: editing.ten_bao,
        don_vi: editing.don_vi,
        ngay_dang_ky: editing.ngay_dang_ky || format(new Date(), "yyyy-MM-dd"),
        bao_id: editing.bao_id ?? null,
      });
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu");
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["cap_phat_bao"] });
  }

  async function remove(id: string) {
    const { error } = await db.from("cap_phat_bao").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["cap_phat_bao"] });
  }

  // Summary statistics for display
  const summaryStats = useMemo(() => {
    const totalCount = filteredRows.length;
    const uniqueBaoCount = new Set(filteredRows.map((r) => r.ten_bao.trim().toLowerCase())).size;
    const uniqueUnitCount = new Set(filteredRows.map((r) => r.don_vi.trim().toLowerCase())).size;
    return { totalCount, uniqueBaoCount, uniqueUnitCount };
  }, [filteredRows]);

  const byDay = useMemo(() => {
    const dayGroups: Record<string, CPB[]> = {};
    for (const r of filteredRows) {
      (dayGroups[r.ngay_dang_ky] ??= []).push(r);
    }
    return Object.entries(dayGroups)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([day, list]) => {
        const uniqueBao = new Set(list.map((r) => r.ten_bao.trim().toLowerCase())).size;
        return { day, list, uniqueBao };
      });
  }, [filteredRows]);

  const byMonth = useMemo(() => {
    const monthGroups: Record<string, CPB[]> = {};
    for (const r of filteredRows) {
      const k = r.ngay_dang_ky.slice(0, 7); // yyyy-MM
      (monthGroups[k] ??= []).push(r);
    }
    return Object.entries(monthGroups)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([month, list]) => {
        const uniqueBao = new Set(list.map((r) => r.ten_bao.trim().toLowerCase())).size;
        return { month, list, uniqueBao };
      });
  }, [filteredRows]);

  const sampleCapPhatBaoData = [
    {
      "Tên báo": "Báo Quân đội Nhân dân",
      "Đơn vị nhận": "Đại đội 1",
      "Ngày đăng ký": format(new Date(), "yyyy-MM-dd"),
    },
    {
      "Tên báo": "Báo Nhân Dân",
      "Đơn vị nhận": "Đại đội 2",
      "Ngày đăng ký": format(new Date(), "yyyy-MM-dd"),
    },
  ];

  const capPhatBaoImportColumns: ColumnDef[] = [
    { key: "ten_bao", label: "Tên báo", aliases: ["Báo"], required: true },
    { key: "don_vi", label: "Đơn vị nhận", aliases: ["Đơn vị", "Nơi nhận"], required: true },
    {
      key: "ngay_dang_ky",
      label: "Ngày đăng ký",
      aliases: ["Ngày cấp", "Thời gian"],
      required: true,
      transform: (v) => parseExcelDate(v) || format(new Date(), "yyyy-MM-dd"),
    },
  ];

  async function handleImportCapPhatBao(importedRows: Record<string, any>[]) {
    const toInsert = importedRows.map((r) => {
      const matchedBao = baos.find(
        (b) =>
          b.ten_bao.trim().toLowerCase() ===
          String(r.ten_bao || "")
            .trim()
            .toLowerCase(),
      );
      return {
        ten_bao: String(r.ten_bao || "").trim(),
        don_vi: String(r.don_vi || "").trim(),
        ngay_dang_ky: r.ngay_dang_ky || format(new Date(), "yyyy-MM-dd"),
        bao_id: matchedBao ? matchedBao.id : null,
      };
    });

    const { error } = await db.from("cap_phat_bao").insert(toInsert);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["cap_phat_bao"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold">Quản lý cấp phát báo</h2>
          <p className="text-sm text-muted-foreground">
            Theo dõi và phân phối báo chí cho các đơn vị
          </p>
        </div>
        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          <ExcelImportDialog
            title="Nhập Cấp phát Báo từ file Excel"
            sampleFileName="mau-nhap-cap-phat-bao"
            sampleData={sampleCapPhatBaoData}
            columns={capPhatBaoImportColumns}
            onImport={handleImportCapPhatBao}
          />
          <Button
            variant="outline"
            onClick={() =>
              exportToExcel(
                filteredRows.map((r) => ({
                  "Tên báo": r.ten_bao,
                  "Đơn vị": r.don_vi,
                  "Ngày đăng ký": formatDateVN(r.ngay_dang_ky),
                })),
                "cap-phat-bao",
              )
            }
          >
            <FileDown className="mr-2 h-4 w-4" />
            Xuất Excel
          </Button>
          <Button onClick={() => setOpenExcelDialog(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Thêm cấp phát báo
          </Button>
          <ExcelCapPhatDialog
            open={openExcelDialog}
            onOpenChange={setOpenExcelDialog}
            baos={baos}
            units={units}
            onSuccess={() => qc.invalidateQueries({ queryKey: ["cap_phat_bao"] })}
          />
          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (!v) setEditing(null);
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing?.id ? "Sửa" : "Thêm"} đăng ký báo</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Tên báo *</Label>
                  {baos.length > 0 && (
                    <Select
                      value={editing?.bao_id ?? "custom"}
                      onValueChange={(v) => {
                        if (v === "custom") {
                          setEditing({ ...editing, bao_id: null });
                        } else {
                          const b = baos.find((x) => x.id === v);
                          setEditing({
                            ...editing,
                            bao_id: v,
                            ten_bao: b?.ten_bao ?? editing?.ten_bao ?? "",
                          });
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Chọn từ danh mục báo hoặc nhập tự do" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="custom">-- Tự nhập tên báo --</SelectItem>
                        {baos.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.ten_bao}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Input
                    className="mt-2"
                    placeholder="Nhập tên báo tự do..."
                    value={editing?.ten_bao ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = baos.find(
                        (b) => b.ten_bao.toLowerCase() === val.trim().toLowerCase(),
                      );
                      setEditing({
                        ...editing,
                        ten_bao: val,
                        bao_id: matched ? matched.id : null,
                      });
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Đơn vị đăng ký *</Label>
                  <UnitTreeSelect
                    units={units}
                    value={editing?.don_vi ? editing.don_vi.split(", ") : []}
                    onChange={(selected) => setEditing({ ...editing, don_vi: selected.join(", ") })}
                    placeholder="Chọn đơn vị được cấp phát..."
                  />
                </div>
                <div className="space-y-1">
                  <Label>Ngày đăng ký</Label>
                  <Input
                    type="date"
                    value={editing?.ngay_dang_ky ?? ""}
                    onChange={(e) => setEditing({ ...editing, ngay_dang_ky: e.target.value })}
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

      {/* Summary KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="bg-gradient-to-br from-primary/10 via-background to-background border-primary/20 p-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Tổng số đầu báo cấp phát
            </span>
            <Newspaper className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-extrabold text-foreground mt-1">
            {summaryStats.uniqueBaoCount}{" "}
            <span className="text-xs font-normal text-muted-foreground">đầu báo</span>
          </div>
        </Card>

        <Card className="bg-gradient-to-br from-blue-500/10 via-background to-background border-blue-500/20 p-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Tổng lượt cấp phát
            </span>
            <Send className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-blue-700 mt-1">
            {summaryStats.totalCount}{" "}
            <span className="text-xs font-normal text-muted-foreground">lượt</span>
          </div>
        </Card>

        <Card className="bg-gradient-to-br from-purple-500/10 via-background to-background border-purple-500/20 p-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Đơn vị nhận báo
            </span>
            <Building2 className="h-4 w-4 text-purple-600" />
          </div>
          <div className="text-2xl font-extrabold text-purple-700 mt-1">
            {summaryStats.uniqueUnitCount}{" "}
            <span className="text-xs font-normal text-muted-foreground">đơn vị</span>
          </div>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="p-3 sm:p-4 bg-card border shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2.5 items-center flex-1 min-w-0">
            {/* Quick Time Filter Buttons */}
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
                placeholder="Tìm tên báo, đơn vị..."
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

            {baos.length > 0 && (
              <div className="w-full sm:w-[160px]">
                <Select value={selectedBao} onValueChange={setSelectedBao}>
                  <SelectTrigger className="bg-background h-9 text-xs">
                    <SelectValue placeholder="Lọc theo tên báo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả các báo</SelectItem>
                    {baos.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.ten_bao}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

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
              {rows.length} cấp phát
            </div>

            <SortSelectControl options={CAP_PHAT_SORT_OPTIONS} sort={sort} onChangeSort={setSort} />

            {/* View Mode Switcher */}
            <div className="flex items-center rounded-lg border bg-muted p-1 gap-1">
              <Button
                variant={viewMode === "table" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs font-medium"
                onClick={() => setViewMode("table")}
              >
                <List className="mr-1 h-3.5 w-3.5" />
                Bảng dọc
              </Button>
              <Button
                variant={viewMode === "grid" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs font-medium"
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid className="mr-1 h-3.5 w-3.5" />
                Dạng lưới
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Content View Modes */}
      {viewMode === "table" ? (
        <Card className="overflow-hidden border shadow-sm">
          <Table className="table-fixed w-full">
            <TableHeader className="bg-muted/50">
              <TableRow>
                <SortableTableHead
                  label="Tên báo"
                  sortKey="ten_bao"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[45%]"
                />
                <SortableTableHead
                  label="Đơn vị nhận"
                  sortKey="don_vi"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[35%]"
                />
                <SortableTableHead
                  label="Ngày đăng ký"
                  sortKey="ngay_dang_ky"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[120px]"
                />
                <TableHead className="w-[80px] text-right font-bold">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-12 text-center text-muted-foreground">
                    {hasFilter
                      ? "Không tìm thấy kết quả cấp phát báo phù hợp"
                      : "Chưa có dữ liệu cấp phát báo"}
                  </TableCell>
                </TableRow>
              )}
              {sortedRows.map((r) => (
                <TableRow key={r.id} className="hover:bg-muted/30 transition-colors">
                  <TableCell className="w-[45%] font-semibold truncate">{r.ten_bao}</TableCell>
                  <TableCell className="w-[35%] text-foreground truncate font-medium">
                    {r.don_vi}
                  </TableCell>
                  <TableCell className="w-[120px] font-mono text-xs text-muted-foreground">
                    {formatDateVN(r.ngay_dang_ky)}
                  </TableCell>
                  <TableCell className="w-[80px] text-right">
                    <div className="flex items-center justify-end gap-1">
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
                            <AlertDialogTitle>Xoá đăng ký cấp phát?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Không thể hoàn tác hành động này.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Huỷ</AlertDialogCancel>
                            <AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {sortedRows.length === 0 && (
            <Card className="col-span-full py-12 text-center text-muted-foreground">
              {hasFilter
                ? "Không tìm thấy kết quả cấp phát báo phù hợp"
                : "Chưa có dữ liệu cấp phát báo"}
            </Card>
          )}
          {sortedRows.map((r) => (
            <Card
              key={r.id}
              className="group overflow-hidden border hover:border-primary/50 transition-all shadow-xs flex flex-col justify-between"
            >
              <CardHeader className="pb-2 bg-gradient-to-r from-primary/5 via-muted/20 to-transparent">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <Newspaper className="h-4 w-4 text-primary shrink-0" />
                    <span className="font-bold text-sm text-foreground truncate">{r.ten_bao}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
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
                          <AlertDialogTitle>Xoá đăng ký?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Không thể hoàn tác hành động này.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Huỷ</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Đơn vị nhận:</span>
                  <Badge variant="secondary" className="font-semibold bg-primary/10 text-primary">
                    {r.don_vi}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Ngày đăng ký:</span>
                  <span className="font-mono font-medium">{formatDateVN(r.ngay_dang_ky)}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
