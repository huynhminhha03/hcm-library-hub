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
import { toast } from "sonner";
import { Plus, Pencil, Trash2, FileDown } from "lucide-react";
import { exportToExcel } from "@/lib/excel";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/hoat-dong")({ component: HDPage });

type H = { id: string; stt: number; thoi_gian: string; noi_dung: string; quan_so: number | null; ket_qua: string | null };

function HDPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<H> | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ["hoat_dong"],
    queryFn: async () => {
      const { data, error } = await supabase.from("hoat_dong").select("*").order("stt");
      if (error) throw error;
      return data as H[];
    },
  });

  async function save() {
    if (!editing?.noi_dung) return toast.error("Nhập nội dung");
    if (editing.id) {
      const { error } = await supabase.from("hoat_dong").update(editing).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const stt = (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
      const { error } = await supabase.from("hoat_dong").insert({ ...editing, stt, thoi_gian: editing.thoi_gian || format(new Date(), "yyyy-MM-dd") } as never);
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu");
    setOpen(false); setEditing(null);
    qc.invalidateQueries({ queryKey: ["hoat_dong"] });
  }
  async function remove(id: string) {
    const { error } = await supabase.from("hoat_dong").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["hoat_dong"] });
  }
  function doExport() {
    exportToExcel(rows.map((r) => ({ STT: r.stt, "Thời gian": r.thoi_gian, "Nội dung hoạt động": r.noi_dung, "Quân số": r.quan_so, "Kết quả": r.ket_qua })), "so-hoat-dong-phong-hcm");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Theo dõi hoạt động phòng</h2>
          <p className="text-sm text-muted-foreground">Nhật ký các hoạt động của Phòng Hồ Chí Minh</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={doExport}><FileDown className="mr-2 h-4 w-4" />Xuất Excel</Button>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild><Button onClick={() => setEditing({ thoi_gian: format(new Date(), "yyyy-MM-dd") })}><Plus className="mr-2 h-4 w-4" />Thêm</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing?.id ? "Sửa" : "Thêm"} hoạt động</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1"><Label>Thời gian</Label><Input type="date" value={editing?.thoi_gian ?? ""} onChange={(e) => setEditing({ ...editing, thoi_gian: e.target.value })} /></div>
                <div className="space-y-1"><Label>Nội dung hoạt động *</Label><Textarea rows={3} value={editing?.noi_dung ?? ""} onChange={(e) => setEditing({ ...editing, noi_dung: e.target.value })} /></div>
                <div className="space-y-1"><Label>Quân số tham gia</Label><Input type="number" value={editing?.quan_so ?? ""} onChange={(e) => setEditing({ ...editing, quan_so: e.target.value ? Number(e.target.value) : null })} /></div>
                <div className="space-y-1"><Label>Kết quả</Label><Textarea rows={3} value={editing?.ket_qua ?? ""} onChange={(e) => setEditing({ ...editing, ket_qua: e.target.value })} /></div>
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
              <TableHead className="w-28">Thời gian</TableHead>
              <TableHead>Nội dung</TableHead>
              <TableHead className="w-24">Quân số</TableHead>
              <TableHead>Kết quả</TableHead>
              <TableHead className="w-24 text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Chưa có dữ liệu</TableCell></TableRow>}
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r.stt}</TableCell>
                <TableCell>{r.thoi_gian}</TableCell>
                <TableCell className="whitespace-pre-wrap">{r.noi_dung}</TableCell>
                <TableCell>{r.quan_so ?? "—"}</TableCell>
                <TableCell className="whitespace-pre-wrap text-sm">{r.ket_qua}</TableCell>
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
