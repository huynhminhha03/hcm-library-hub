import { useState } from "react";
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
import { Plus, Pencil, Trash2, FileDown } from "lucide-react";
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

  const { data: rows = [] } = useQuery({
    queryKey: ["vat_tu"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vat_tu").select("*").order("stt");
      if (error) throw error;
      return data as V[];
    },
  });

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
    exportToExcel(rows.map((r) => ({ STT: r.stt, "Tên vật tư": r.ten_vat_tu, "Tình trạng": TT_LABEL[r.tinh_trang], "Số lượng": r.so_luong, "Năm nhận": r.nam_nhan, "Niên hạn": r.nien_han, "Ghi chú": r.ghi_chu })), "so-vat-tu");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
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

      <Card>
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
            {rows.length === 0 && <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">Chưa có dữ liệu</TableCell></TableRow>}
            {rows.map((r) => (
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
      </Card>
    </div>
  );
}
