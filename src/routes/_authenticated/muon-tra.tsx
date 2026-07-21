import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, FileDown } from "lucide-react";
import { exportToExcel } from "@/lib/excel";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/muon-tra")({ component: MuonTraPage });

type M = { id: string; stt: number; ho_ten: string; ten_sach: string; thoi_gian_muon: string | null; thoi_gian_tra: string | null; ky_ten: string | null; ghi_chu: string | null };

function MuonTraPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<M> | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ["muon_tra"],
    queryFn: async () => {
      const { data, error } = await supabase.from("muon_tra").select("*").order("stt");
      if (error) throw error;
      return data as M[];
    },
  });

  async function save() {
    if (!editing?.ho_ten || !editing?.ten_sach) return toast.error("Nhập họ tên và tên sách");
    if (editing.id) {
      const { error } = await supabase.from("muon_tra").update(editing).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const stt = (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
      const { error } = await supabase.from("muon_tra").insert({ ...editing, stt } as never);
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu");
    setOpen(false); setEditing(null);
    qc.invalidateQueries({ queryKey: ["muon_tra"] });
  }
  async function remove(id: string) {
    const { error } = await supabase.from("muon_tra").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["muon_tra"] });
  }
  function doExport() {
    exportToExcel(rows.map((r) => ({ STT: r.stt, "Họ tên": r.ho_ten, "Tên sách": r.ten_sach, "Ngày mượn": r.thoi_gian_muon, "Ngày trả": r.thoi_gian_tra, "Ký tên": r.ky_ten, "Ghi chú": r.ghi_chu })), "so-muon-tra-sach");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Mượn trả sách</h2>
          <p className="text-sm text-muted-foreground">Theo dõi mượn - trả sách</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={doExport}><FileDown className="mr-2 h-4 w-4" />Xuất Excel</Button>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild><Button onClick={() => setEditing({})}><Plus className="mr-2 h-4 w-4" />Thêm</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing?.id ? "Sửa" : "Thêm"} phiếu mượn</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1"><Label>Họ tên người mượn *</Label><Input value={editing?.ho_ten ?? ""} onChange={(e) => setEditing({ ...editing, ho_ten: e.target.value })} /></div>
                <div className="space-y-1"><Label>Tên sách *</Label><Input value={editing?.ten_sach ?? ""} onChange={(e) => setEditing({ ...editing, ten_sach: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1"><Label>Ngày mượn</Label><Input type="date" value={editing?.thoi_gian_muon ?? ""} onChange={(e) => setEditing({ ...editing, thoi_gian_muon: e.target.value || null })} /></div>
                  <div className="space-y-1"><Label>Ngày trả</Label><Input type="date" value={editing?.thoi_gian_tra ?? ""} onChange={(e) => setEditing({ ...editing, thoi_gian_tra: e.target.value || null })} /></div>
                </div>
                <div className="space-y-1"><Label>Ký tên</Label><Input value={editing?.ky_ten ?? ""} onChange={(e) => setEditing({ ...editing, ky_ten: e.target.value })} /></div>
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
              <TableHead>Họ tên</TableHead>
              <TableHead>Tên sách</TableHead>
              <TableHead>Mượn</TableHead>
              <TableHead>Trả</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Ký tên</TableHead>
              <TableHead>Ghi chú</TableHead>
              <TableHead className="w-24 text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={9} className="py-8 text-center text-muted-foreground">Chưa có dữ liệu</TableCell></TableRow>}
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r.stt}</TableCell>
                <TableCell className="font-medium">{r.ho_ten}</TableCell>
                <TableCell>{r.ten_sach}</TableCell>
                <TableCell>{r.thoi_gian_muon ?? "—"}</TableCell>
                <TableCell>{r.thoi_gian_tra ?? "—"}</TableCell>
                <TableCell>{r.thoi_gian_tra ? <Badge variant="secondary" className="bg-green-500/10 text-green-700">Đã trả</Badge> : <Badge variant="secondary" className="bg-orange-500/10 text-orange-700">Đang mượn</Badge>}</TableCell>
                <TableCell>{r.ky_ten ?? "—"}</TableCell>
                <TableCell className="text-xs">{r.ghi_chu}</TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" onClick={() => { setEditing(r); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild><Button size="icon" variant="ghost"><Trash2 className="h-4 w-4 text-destructive" /></Button></AlertDialogTrigger>
                    <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Xoá?</AlertDialogTitle><AlertDialogDescription>Không thể hoàn tác.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Huỷ</AlertDialogCancel><AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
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
