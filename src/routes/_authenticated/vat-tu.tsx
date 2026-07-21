import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, FileDown, Search, X, RotateCcw } from "lucide-react";
import { exportToExcel } from "@/lib/excel";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/vat-tu")({ component: VatTuPage });

type V = { id: string; stt: number; ten_vat_tu: string; tinh_trang: number; so_luong: number; nam_nhan: number | null; nien_han: number | null; ghi_chu: string | null };

const TT_LABEL: Record<number, string> = { 1: "Cấp 1 - Rất tốt", 2: "Cấp 2 - Tốt", 3: "Cấp 3 - Khá", 4: "Cấp 4 - Trung bình", 5: "Cấp 5 - Kém" };
const TT_COLOR: Record<number, string> = { 1: "bg-green-500/10 text-green-700", 2: "bg-emerald-500/10 text-emerald-700", 3: "bg-yellow-500/10 text-yellow-700", 4: "bg-orange-500/10 text-orange-700", 5: "bg-red-500/10 text-red-700" };

function VatTuPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<V> | null>(null);

  // Filter states
  const [search, setSearch] = useState("");
  const [filterTinhTrang, setFilterTinhTrang] = useState<string>("all");
  const [filterNamNhan, setFilterNamNhan] = useState<string>("all");

  const { data: rows = [] } = useQuery({
    queryKey: ["vat_tu"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vat_tu").select("*").order("stt");
      if (error) throw error;
      return data as V[];
    },
  });

  // Extract unique nam_nhan for filter
  const availableYears = useMemo(() => {
    const set = new Set<number>();
    rows.forEach((r) => {
      if (r.nam_nhan) set.add(r.nam_nhan);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [rows]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchName = r.ten_vat_tu.toLowerCase().includes(q);
        const matchNotes = (r.ghi_chu || "").toLowerCase().includes(q);
        const matchStt = String(r.stt).includes(q);
        if (!matchName && !matchNotes && !matchStt) return false;
      }
      if (filterTinhTrang !== "all") {
        if (String(r.tinh_trang) !== filterTinhTrang) return false;
      }
      if (filterNamNhan !== "all") {
        if (String(r.nam_nhan) !== filterNamNhan) return false;
      }
      return true;
    });
  }, [rows, search, filterTinhTrang, filterNamNhan]);

  const hasFilter = search !== "" || filterTinhTrang !== "all" || filterNamNhan !== "all";

  function resetFilters() {
    setSearch("");
    setFilterTinhTrang("all");
    setFilterNamNhan("all");
  }

  async function save() {
    if (!editing?.ten_vat_tu) return toast.error("Nhập tên vật tư");
    if (editing.id) {
      const { error } = await supabase.from("vat_tu").update(editing).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const stt = (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
      const { error } = await supabase.from("vat_tu").insert({ ...editing, stt, tinh_trang: editing.tinh_trang ?? 1, so_luong: editing.so_luong ?? 0 } as never);
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu");
    setOpen(false); setEditing(null);
    qc.invalidateQueries({ queryKey: ["vat_tu"] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("vat_tu").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["vat_tu"] });
  }

  function doExport() {
    exportToExcel(filteredRows.map((r) => ({ STT: r.stt, "Tên vật tư": r.ten_vat_tu, "Tình trạng": TT_LABEL[r.tinh_trang], "Số lượng": r.so_luong, "Năm nhận": r.nam_nhan, "Niên hạn": r.nien_han, "Ghi chú": r.ghi_chu })), "so-vat-tu");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold">Quản lý vật tư</h2>
          <p className="text-sm text-muted-foreground">Theo dõi vật tư của Phòng Hồ Chí Minh</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={doExport}><FileDown className="mr-2 h-4 w-4" />Xuất Excel</Button>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild><Button onClick={() => setEditing({ tinh_trang: 1, so_luong: 1 })}><Plus className="mr-2 h-4 w-4" />Thêm vật tư</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing?.id ? "Sửa" : "Thêm"} vật tư</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1"><Label>Tên vật tư *</Label><Input value={editing?.ten_vat_tu ?? ""} onChange={(e) => setEditing({ ...editing, ten_vat_tu: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Tình trạng</Label>
                    <Select value={String(editing?.tinh_trang ?? 1)} onValueChange={(v) => setEditing({ ...editing, tinh_trang: Number(v) })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>{TT_LABEL[n]}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1"><Label>Số lượng</Label><Input type="number" value={editing?.so_luong ?? 0} onChange={(e) => setEditing({ ...editing, so_luong: Number(e.target.value) })} /></div>
                  <div className="space-y-1"><Label>Năm nhận</Label><Input type="number" value={editing?.nam_nhan ?? ""} onChange={(e) => setEditing({ ...editing, nam_nhan: e.target.value ? Number(e.target.value) : null })} /></div>
                  <div className="space-y-1"><Label>Niên hạn (năm)</Label><Input type="number" value={editing?.nien_han ?? ""} onChange={(e) => setEditing({ ...editing, nien_han: e.target.value ? Number(e.target.value) : null })} /></div>
                </div>
                <div className="space-y-1"><Label>Ghi chú</Label><Textarea rows={2} value={editing?.ghi_chu ?? ""} onChange={(e) => setEditing({ ...editing, ghi_chu: e.target.value })} /></div>
              </div>
              <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Huỷ</Button><Button onClick={save}>Lưu</Button></DialogFooter>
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
                placeholder="Tìm tên vật tư, ghi chú..."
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

            <div className="w-[180px]">
              <Select value={filterTinhTrang} onValueChange={setFilterTinhTrang}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Tình trạng" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả tình trạng</SelectItem>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {TT_LABEL[n]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-[150px]">
              <Select value={filterNamNhan} onValueChange={setFilterNamNhan}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Năm nhận" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả năm nhận</SelectItem>
                  {availableYears.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      Năm {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {hasFilter && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="text-muted-foreground hover:text-foreground">
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Đặt lại
              </Button>
            )}
          </div>

          <div className="text-xs text-muted-foreground font-medium">
            Hiển thị <span className="text-foreground font-bold">{filteredRows.length}</span> / {rows.length} vật tư
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">STT</TableHead>
                <TableHead>Tên vật tư</TableHead>
                <TableHead>Tình trạng</TableHead>
                <TableHead>Số lượng</TableHead>
                <TableHead>Năm nhận</TableHead>
                <TableHead>Niên hạn</TableHead>
                <TableHead>Ghi chú</TableHead>
                <TableHead className="w-24 text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.length === 0 && (
                <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                  {hasFilter ? "Không tìm thấy vật tư phù hợp với bộ lọc" : "Chưa có dữ liệu"}
                </TableCell></TableRow>
              )}
              {filteredRows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.stt}</TableCell>
                  <TableCell className="font-medium">{r.ten_vat_tu}</TableCell>
                  <TableCell><Badge className={TT_COLOR[r.tinh_trang]} variant="secondary">{TT_LABEL[r.tinh_trang]}</Badge></TableCell>
                  <TableCell>{r.so_luong}</TableCell>
                  <TableCell>{r.nam_nhan ?? "—"}</TableCell>
                  <TableCell>{r.nien_han ? `${r.nien_han} năm` : "—"}</TableCell>
                  <TableCell className="max-w-xs text-xs">{r.ghi_chu}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => { setEditing(r); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button size="icon" variant="ghost"><Trash2 className="h-4 w-4 text-destructive" /></Button></AlertDialogTrigger>
                      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Xoá vật tư?</AlertDialogTitle><AlertDialogDescription>Không thể hoàn tác.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Huỷ</AlertDialogCancel><AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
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
