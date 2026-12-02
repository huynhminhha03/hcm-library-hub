import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db, type DonVi } from "@/lib/db";
import { generateUUID } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import { Building2, Plus, Pencil, Trash2, Search, List, LayoutGrid } from "lucide-react";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";

export const Route = createFileRoute("/_authenticated/don-vi")({
  component: DonViPage,
});

type DonViSortKey = "stt" | "ten";

const DON_VI_SORT_OPTIONS: SortOption<DonViSortKey>[] = [
  { key: "stt", label: "STT" },
  { key: "ten", label: "Tên đơn vị" },
];

function DonViPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [sort, setSort] = useState<SortConfig<DonViSortKey> | null>(null);

  // Dialog states
  const [openAddDialog, setOpenAddDialog] = useState(false);
  const [openEditDialog, setOpenEditDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DonVi | null>(null);

  // Form states
  const [unitName, setUnitName] = useState("");
  const [editUnit, setEditUnit] = useState<DonVi | null>(null);
  const [editName, setEditName] = useState("");

  // Fetch unit list from IndexedDB
  const { data: units = [], isLoading } = useQuery({
    queryKey: ["don_vi"],
    queryFn: async () => {
      const { data } = await db.from("don_vi").select("*");
      return (data as DonVi[]) || [];
    },
  });

  // Filtered units based on search query
  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return units;
    return units.filter((u) => u.ten.toLowerCase().includes(q));
  }, [units, search]);

  const sortedUnits = useMemo(() => {
    const indexed = filteredUnits.map((u, idx) => ({ ...u, _idx: idx + 1 }));
    return sortItems(indexed, sort, {
      stt: (u) => u._idx,
      ten: (u) => u.ten,
    });
  }, [filteredUnits, sort]);

  // Helpers
  const cleanUnitName = (name: string) => name.trim().replace(/\s+/g, " ");
  const normalizeUnitName = (name: string) => cleanUnitName(name).toLowerCase();
  const findDuplicateUnit = (name: string, excludeId?: string) => {
    const norm = normalizeUnitName(name);
    if (!norm) return null;
    return units.find((u) => u.id !== excludeId && normalizeUnitName(u.ten) === norm) ?? null;
  };

  const addDuplicateMatch = findDuplicateUnit(unitName);
  const editDuplicateMatch = editUnit ? findDuplicateUnit(editName, editUnit.id) : null;

  const isDuplicateDbError = (err: { message?: string; code?: string }) => {
    const msg = (err.message || "").toLowerCase();
    return err.code === "23505" || msg.includes("duplicate") || msg.includes("unique");
  };

  // Create Unit
  const handleCreateUnit = async () => {
    const cleaned = cleanUnitName(unitName);
    if (!cleaned) {
      toast.error("Vui lòng nhập tên đơn vị (Ví dụ: Đại đội 1, Tiểu đoàn 1, Ban Tham mưu...)");
      return;
    }
    const existing = findDuplicateUnit(cleaned);
    if (existing) {
      toast.error(`Đơn vị "${existing.ten}" đã tồn tại trong danh sách`);
      return;
    }
    try {
      const newUnit: DonVi = {
        id: generateUUID(),
        ten: cleaned,
      };
      const { error } = await db.from("don_vi").insert(newUnit);
      if (error) {
        if (isDuplicateDbError(error)) {
          toast.error(`Đơn vị "${cleaned}" đã tồn tại trong hệ thống`);
          return;
        }
        throw error;
      }
      toast.success(`Đã thêm đơn vị "${cleaned}"`);
      setUnitName("");
      setOpenAddDialog(false);
      qc.invalidateQueries({ queryKey: ["don_vi"] });
    } catch (err: unknown) {
      toast.error("Lỗi khi thêm đơn vị: " + (err as Error).message);
    }
  };

  // Edit Unit
  const handleSaveEdit = async () => {
    if (!editUnit) return;
    const cleaned = cleanUnitName(editName);
    if (!cleaned) {
      toast.error("Vui lòng nhập tên đơn vị");
      return;
    }
    const existing = findDuplicateUnit(cleaned, editUnit.id);
    if (existing) {
      toast.error(`Đơn vị "${existing.ten}" đã tồn tại trong danh sách`);
      return;
    }
    try {
      const { error } = await db.from("don_vi").update({ ten: cleaned }).eq("id", editUnit.id);
      if (error) {
        if (isDuplicateDbError(error)) {
          toast.error(`Đơn vị "${cleaned}" đã tồn tại trong hệ thống`);
          return;
        }
        throw error;
      }
      toast.success("Đã cập nhật tên đơn vị thành công");
      setOpenEditDialog(false);
      setEditUnit(null);
      qc.invalidateQueries({ queryKey: ["don_vi"] });
    } catch (err: unknown) {
      toast.error("Lỗi khi cập nhật đơn vị: " + (err as Error).message);
    }
  };

  // Delete Unit
  const handleDeleteUnit = async () => {
    if (!deleteTarget) return;
    try {
      const { error } = await db.from("don_vi").delete().eq("id", deleteTarget.id);
      if (error) throw error;
      toast.success(`Đã xóa đơn vị "${deleteTarget.ten}"`);
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["don_vi"] });
    } catch (err: unknown) {
      toast.error("Lỗi khi xóa đơn vị: " + (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            Quản lý Đơn vị
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Theo dõi và quản lý danh sách các đơn vị trong hệ thống
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setOpenAddDialog(true)} className="gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" />
            Thêm đơn vị
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar with View Mode Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 flex-1 max-w-sm">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Tìm kiếm đơn vị..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="text-xs text-muted-foreground font-medium">
            Hiển thị <span className="text-foreground font-bold">{sortedUnits.length}</span> /{" "}
            {units.length} đơn vị
          </div>
          <SortSelectControl options={DON_VI_SORT_OPTIONS} sort={sort} onChangeSort={setSort} />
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
              Thẻ đơn vị
            </Button>
          </div>
        </div>
      </div>

      {/* Units Render View */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground text-sm">
          Đang tải danh sách đơn vị...
        </div>
      ) : filteredUnits.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground space-y-3">
          <Building2 className="h-10 w-10 mx-auto text-muted-foreground/50" />
          <p className="text-sm font-medium">
            {search.trim()
              ? "Không tìm thấy đơn vị phù hợp."
              : "Chưa có đơn vị nào trong hệ thống."}
          </p>
          {search.trim() ? (
            <Button size="sm" variant="outline" onClick={() => setSearch("")}>
              Xoá bộ lọc tìm kiếm
            </Button>
          ) : (
            <Button size="sm" onClick={() => setOpenAddDialog(true)} className="gap-1.5">
              <Plus className="h-4 w-4" /> Thêm đơn vị
            </Button>
          )}
        </Card>
      ) : viewMode === "table" ? (
        /* Table View Mode */
        <Card className="overflow-hidden border shadow-sm">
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
                  label="Tên đơn vị"
                  sortKey="ten"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <TableHead className="w-[120px] text-right font-bold">Thao Tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedUnits.map((u) => (
                <TableRow key={u.id} className="hover:bg-muted/30">
                  <TableCell className="text-center font-medium text-xs text-muted-foreground">
                    {u._idx}
                  </TableCell>
                  <TableCell className="font-bold text-sm text-foreground">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-md bg-primary/10 text-primary shrink-0">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <span>{u.ten}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        title="Sửa tên đơn vị"
                        onClick={() => {
                          setEditUnit(u);
                          setEditName(u.ten);
                          setOpenEditDialog(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                        title="Xóa đơn vị"
                        onClick={() => setDeleteTarget(u)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : (
        /* Card Grid View Mode */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {sortedUnits.map((u) => (
            <Card
              key={u.id}
              className="p-4 hover:shadow-md transition-shadow relative flex flex-col justify-between border bg-card"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-xs font-mono font-semibold bg-muted/50">
                    #{u._idx}
                  </Badge>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setEditUnit(u);
                        setEditName(u.ten);
                        setOpenEditDialog(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:bg-destructive/10"
                      onClick={() => setDeleteTarget(u)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 pt-1">
                  <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold text-sm leading-snug text-foreground">{u.ten}</h3>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Dialog Add Unit */}
      <Dialog
        open={openAddDialog}
        onOpenChange={(v) => {
          setOpenAddDialog(v);
          if (!v) setUnitName("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Thêm Đơn vị Mới</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Tên Đơn vị *</Label>
              <Input
                placeholder="Nhập tên ví dụ: Đại đội 1, Ban Tham mưu, Tiểu đoàn 1..."
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
              />
              {addDuplicateMatch && (
                <p className="text-[11px] font-medium text-destructive">
                  Đơn vị &ldquo;{addDuplicateMatch.ten}&rdquo; đã tồn tại!
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenAddDialog(false)}>
              Hủy
            </Button>
            <Button onClick={handleCreateUnit} disabled={Boolean(addDuplicateMatch)}>
              Thêm Đơn vị
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit Unit */}
      <Dialog open={openEditDialog} onOpenChange={setOpenEditDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Sửa Tên Đơn vị</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Tên Đơn vị</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
              {editDuplicateMatch && (
                <p className="text-[11px] font-medium text-destructive">
                  Đơn vị &ldquo;{editDuplicateMatch.ten}&rdquo; đã tồn tại!
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenEditDialog(false)}>
              Hủy
            </Button>
            <Button onClick={handleSaveEdit} disabled={Boolean(editDuplicateMatch)}>
              Lưu Thay Đổi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận xóa đơn vị?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn xóa đơn vị <strong>"{deleteTarget?.ten}"</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUnit}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Xóa Đơn Vị
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
