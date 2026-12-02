import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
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
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  FileDown,
  Search,
  X,
  RotateCcw,
  List,
  LayoutGrid,
  Newspaper,
} from "lucide-react";
import { exportToExcel } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/bao")({ component: BaoPage });
type B = { id: string; stt: number; ten_bao: string };
type BaoSortKey = "stt" | "ten_bao";

const BAO_SORT_OPTIONS: SortOption<BaoSortKey>[] = [
  { key: "stt", label: "STT" },
  { key: "ten_bao", label: "Tên báo" },
];

function BaoPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<B> | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [sort, setSort] = useState<SortConfig<BaoSortKey> | null>(null);

  // Filter state
  const [search, setSearch] = useState("");

  const { data: rows = [] } = useQuery({
    queryKey: ["bao"],
    queryFn: async () => {
      const { data, error } = await db.from("bao").select("*").order("stt");
      if (error) throw error;
      return (data as B[]) || [];
    },
  });

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return r.ten_bao.toLowerCase().includes(q) || String(r.stt).includes(q);
    });
  }, [rows, search]);

  const sortedRows = useMemo(
    () =>
      sortItems(filteredRows, sort, {
        stt: (r) => r.stt,
        ten_bao: (r) => r.ten_bao,
      }),
    [filteredRows, sort],
  );

  async function save() {
    const tenBao = editing?.ten_bao?.trim() || "";
    if (!tenBao) return toast.error("Nhập tên báo");

    const isDuplicate = rows.some(
      (r) => r.id !== editing?.id && r.ten_bao.trim().toLowerCase() === tenBao.toLowerCase(),
    );
    if (isDuplicate) {
      return toast.error(`Báo "${tenBao}" đã tồn tại trong hệ thống`);
    }

    if (editing?.id) {
      const { error } = await db.from("bao").update({ ten_bao: tenBao }).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const stt = (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
      const { error } = await db.from("bao").insert({ ten_bao: tenBao, stt });
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu");
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["bao"] });
  }

  async function remove(id: string) {
    const { error } = await db.from("bao").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["bao"] });
  }

  const sampleBaoData = [
    { STT: 1, "Tên báo": "Báo Quân đội Nhân dân" },
    { STT: 2, "Tên báo": "Báo Nhân Dân" },
    { STT: 3, "Tên báo": "Tạp chí Quốc phòng toàn dân" },
  ];

  const baoImportColumns: ColumnDef[] = [
    { key: "stt", label: "STT", aliases: ["Số thứ tự"], transform: (v) => (v ? Number(v) : null) },
    { key: "ten_bao", label: "Tên báo", aliases: ["Báo", "Tên ấn phẩm"], required: true },
  ];

  async function handleImportBao(importedRows: Record<string, unknown>[]) {
    const existingNames = new Set(rows.map((r) => r.ten_bao.trim().toLowerCase()).filter(Boolean));
    const seenNames = new Set<string>();
    const uniqueRows: Record<string, unknown>[] = [];
    let skippedCount = 0;

    for (const r of importedRows) {
      const name = String(r.ten_bao || "").trim();
      const normName = name.toLowerCase();
      if (!normName || existingNames.has(normName) || seenNames.has(normName)) {
        skippedCount++;
        continue;
      }
      seenNames.add(normName);
      uniqueRows.push(r);
    }

    if (uniqueRows.length === 0) {
      return { importedCount: 0, skippedCount };
    }

    const currentMaxStt = rows.reduce((max, r) => Math.max(max, r.stt || 0), 0);
    const toInsert = uniqueRows.map((r, idx) => ({
      stt: r.stt ? Number(r.stt) : currentMaxStt + idx + 1,
      ten_bao: String(r.ten_bao || "").trim(),
    }));

    const { error } = await db.from("bao").insert(toInsert);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["bao"] });
    return { importedCount: toInsert.length, skippedCount };
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold">Quản lý tên báo</h2>
          <p className="text-sm text-muted-foreground">Danh mục các đầu báo được phòng theo dõi</p>
        </div>
        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          <ExcelImportDialog
            title="Nhập Danh mục Tên báo từ file Excel"
            sampleFileName="mau-nhap-danh-muc-ten-bao"
            sampleData={sampleBaoData}
            columns={baoImportColumns}
            onImport={handleImportBao}
            duplicateCheck={{
              key: "ten_bao",
              existingValues: rows.map((r) => r.ten_bao || "").filter(Boolean),
              label: "Đã tồn tại",
            }}
          />
          <Button
            variant="outline"
            onClick={() =>
              exportToExcel(
                filteredRows.map((r) => ({ STT: r.stt, "Tên báo": r.ten_bao })),
                "danh-muc-bao",
              )
            }
          >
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
                Thêm báo
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing?.id ? "Sửa" : "Thêm"} tên báo</DialogTitle>
              </DialogHeader>
              <div className="space-y-1">
                <Label>Tên báo *</Label>
                <Input
                  value={editing?.ten_bao ?? ""}
                  onChange={(e) => setEditing({ ...editing, ten_bao: e.target.value })}
                />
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
      <Card className="p-3 sm:p-4 space-y-3 bg-muted/40">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-2 items-center flex-1 min-w-0">
            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm kiếm tên báo..."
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

            {search && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSearch("")}
                className="text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Đặt lại
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="text-xs text-muted-foreground font-medium">
              Hiển thị <span className="text-foreground font-bold">{sortedRows.length}</span> /{" "}
              {rows.length} đầu báo
            </div>

            <SortSelectControl options={BAO_SORT_OPTIONS} sort={sort} onChangeSort={setSort} />

            {/* View Mode Toggle */}
            <div className="flex items-center rounded-lg border bg-background p-1">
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
                Thẻ báo
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {viewMode === "table" ? (
        <Card className="overflow-hidden border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  label="STT"
                  sortKey="stt"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-20"
                />
                <SortableTableHead
                  label="Tên báo"
                  sortKey="ten_bao"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <TableHead className="w-24 text-right font-bold">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                    {search ? "Không tìm thấy báo phù hợp" : "Chưa có dữ liệu"}
                  </TableCell>
                </TableRow>
              )}
              {sortedRows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.stt}</TableCell>
                  <TableCell className="font-medium">{r.ten_bao}</TableCell>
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
        </Card>
      ) : (
        /* Card Grid View */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {sortedRows.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground col-span-full">
              {search ? "Không tìm thấy báo phù hợp" : "Chưa có dữ liệu"}
            </Card>
          ) : (
            sortedRows.map((r) => (
              <Card
                key={r.id}
                className="p-4 hover:shadow-md transition-shadow relative flex flex-col justify-between border bg-card"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge
                      variant="outline"
                      className="text-xs font-mono font-semibold bg-muted/50"
                    >
                      STT {r.stt}
                    </Badge>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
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
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 pt-1">
                    <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                      <Newspaper className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-sm leading-snug text-foreground">{r.ten_bao}</h3>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
