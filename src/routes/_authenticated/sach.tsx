import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, FileDown } from "lucide-react";
import { exportToExcel } from "@/lib/excel";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/sach")({ component: SachPage });

type Book = {
  id: string; ngay_vao_so: string; stt: number; tac_gia: string; ten_sach: string;
  xuat_ban_noi: string | null; xuat_ban_nam: number | null;
  so_luong_kho: string | null; so_luong_trang: number | null;
  tien: number | null; ghi_chu: string | null;
};

function emptyForm(): Partial<Book> {
  return { ngay_vao_so: format(new Date(), "yyyy-MM-dd"), tac_gia: "", ten_sach: "" };
}

function SachPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Book> | null>(null);

  const { data: books = [] } = useQuery({
    queryKey: ["books"],
    queryFn: async () => {
      const { data, error } = await supabase.from("books").select("*").order("stt");
      if (error) throw error;
      return data as Book[];
    },
  });

  async function save() {
    if (!editing?.ten_sach) return toast.error("Vui lòng nhập tên sách");
    const payload = { ...editing, tac_gia: editing.tac_gia || "" };
    if (editing.id) {
      const { error } = await supabase.from("books").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Đã cập nhật");
    } else {
      const stt = (books.reduce((m, b) => Math.max(m, b.stt), 0) || 0) + 1;
      const { error } = await supabase.from("books").insert({ ...payload, stt } as never);
      if (error) return toast.error(error.message);
      toast.success("Đã thêm");
    }
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["books"] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("books").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["books"] });
  }

  function doExport() {
    exportToExcel(
      books.map((b) => ({
        "Ngày vào sổ": b.ngay_vao_so, STT: b.stt,
        "Tác giả": b.tac_gia, "Tên sách": b.ten_sach,
        "Nơi xuất bản": b.xuat_ban_noi, "Năm xuất bản": b.xuat_ban_nam,
        "Khổ": b.so_luong_kho, "Số trang": b.so_luong_trang,
        "Tiền": b.tien, "Ghi chú": b.ghi_chu,
      })),
      "so-dang-ky-sach",
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Đăng ký sách</h2>
          <p className="text-sm text-muted-foreground">Sổ đăng ký tổng quát sách Phòng Hồ Chí Minh</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={doExport}><FileDown className="mr-2 h-4 w-4" />Xuất Excel</Button>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(emptyForm())}><Plus className="mr-2 h-4 w-4" />Thêm sách</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader><DialogTitle>{editing?.id ? "Sửa sách" : "Thêm sách mới"}</DialogTitle></DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Ngày vào sổ</Label>
                  <Input type="date" value={editing?.ngay_vao_so ?? ""} onChange={(e) => setEditing({ ...editing, ngay_vao_so: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Tác giả</Label>
                  <Input value={editing?.tac_gia ?? ""} onChange={(e) => setEditing({ ...editing, tac_gia: e.target.value })} />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Tên sách *</Label>
                  <Input value={editing?.ten_sach ?? ""} onChange={(e) => setEditing({ ...editing, ten_sach: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Nơi xuất bản</Label>
                  <Input value={editing?.xuat_ban_noi ?? ""} onChange={(e) => setEditing({ ...editing, xuat_ban_noi: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Năm xuất bản</Label>
                  <Input type="number" value={editing?.xuat_ban_nam ?? ""} onChange={(e) => setEditing({ ...editing, xuat_ban_nam: e.target.value ? Number(e.target.value) : null })} />
                </div>
                <div className="space-y-1">
                  <Label>Khổ</Label>
                  <Input value={editing?.so_luong_kho ?? ""} onChange={(e) => setEditing({ ...editing, so_luong_kho: e.target.value })} placeholder="vd: 14.5x20.5" />
                </div>
                <div className="space-y-1">
                  <Label>Số trang</Label>
                  <Input type="number" value={editing?.so_luong_trang ?? ""} onChange={(e) => setEditing({ ...editing, so_luong_trang: e.target.value ? Number(e.target.value) : null })} />
                </div>
                <div className="space-y-1">
                  <Label>Tiền (VNĐ)</Label>
                  <Input type="number" value={editing?.tien ?? ""} onChange={(e) => setEditing({ ...editing, tien: e.target.value ? Number(e.target.value) : null })} />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Ghi chú</Label>
                  <Textarea rows={2} value={editing?.ghi_chu ?? ""} onChange={(e) => setEditing({ ...editing, ghi_chu: e.target.value })} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>Huỷ</Button>
                <Button onClick={save}>Lưu</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-28">Ngày vào sổ</TableHead>
                <TableHead className="w-16">STT</TableHead>
                <TableHead>Tác giả / Tên sách</TableHead>
                <TableHead>Xuất bản</TableHead>
                <TableHead>Số lượng</TableHead>
                <TableHead className="w-28">Tiền</TableHead>
                <TableHead>Ghi chú</TableHead>
                <TableHead className="w-24 text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {books.length === 0 && (
                <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">Chưa có dữ liệu</TableCell></TableRow>
              )}
              {books.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>{b.ngay_vao_so}</TableCell>
                  <TableCell>{b.stt}</TableCell>
                  <TableCell className="min-w-[220px]">
                    <div className="font-medium">{b.tac_gia || <span className="text-muted-foreground italic">— (khuyết danh)</span>}</div>
                    <div className="my-1 h-px bg-border" />
                    <div className="text-sm">{b.ten_sach}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{b.xuat_ban_noi ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{b.xuat_ban_nam ?? ""}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-xs">Khổ: {b.so_luong_kho ?? "—"}</div>
                    <div className="text-xs">Trang: {b.so_luong_trang ?? "—"}</div>
                  </TableCell>
                  <TableCell>{b.tien ? b.tien.toLocaleString("vi-VN") : "—"}</TableCell>
                  <TableCell className="max-w-xs whitespace-pre-wrap text-xs">{b.ghi_chu}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => { setEditing(b); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="icon" variant="ghost"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Xoá sách?</AlertDialogTitle>
                          <AlertDialogDescription>Hành động này không thể hoàn tác.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Huỷ</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(b.id)}>Xoá</AlertDialogAction>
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
