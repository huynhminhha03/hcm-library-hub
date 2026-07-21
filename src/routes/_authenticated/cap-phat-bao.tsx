import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, FileDown } from "lucide-react";
import { exportToExcel } from "@/lib/excel";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/cap-phat-bao")({ component: CapPhatBaoPage });

type CPB = { id: string; ten_bao: string; don_vi: string; ngay_dang_ky: string; bao_id: string | null };

function CapPhatBaoPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<CPB> | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ["cap_phat_bao"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cap_phat_bao").select("*").order("ngay_dang_ky", { ascending: false });
      if (error) throw error;
      return data as CPB[];
    },
  });

  const { data: baos = [] } = useQuery({
    queryKey: ["bao-list"],
    queryFn: async () => {
      const { data } = await supabase.from("bao").select("id, ten_bao").order("ten_bao");
      return (data ?? []) as { id: string; ten_bao: string }[];
    },
  });

  async function save() {
    if (!editing?.ten_bao || !editing?.don_vi) return toast.error("Nhập tên báo và đơn vị");
    if (editing.id) {
      const { error } = await supabase.from("cap_phat_bao").update({ ten_bao: editing.ten_bao, don_vi: editing.don_vi, ngay_dang_ky: editing.ngay_dang_ky, bao_id: editing.bao_id }).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("cap_phat_bao").insert({ ten_bao: editing.ten_bao, don_vi: editing.don_vi, ngay_dang_ky: editing.ngay_dang_ky || format(new Date(), "yyyy-MM-dd"), bao_id: editing.bao_id ?? null } as never);
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu");
    setOpen(false); setEditing(null);
    qc.invalidateQueries({ queryKey: ["cap_phat_bao"] });
  }
  async function remove(id: string) {
    const { error } = await supabase.from("cap_phat_bao").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["cap_phat_bao"] });
  }

  const byDay = useMemo(() => {
    const g: Record<string, CPB[]> = {};
    for (const r of rows) (g[r.ngay_dang_ky] ??= []).push(r);
    return Object.entries(g).sort(([a], [b]) => b.localeCompare(a));
  }, [rows]);

  const byMonth = useMemo(() => {
    const g: Record<string, CPB[]> = {};
    for (const r of rows) {
      const k = r.ngay_dang_ky.slice(0, 7); // yyyy-MM
      (g[k] ??= []).push(r);
    }
    return Object.entries(g).sort(([a], [b]) => b.localeCompare(a));
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Quản lý cấp phát báo</h2>
          <p className="text-sm text-muted-foreground">Đăng ký cấp phát báo cho các đơn vị</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportToExcel(rows.map((r) => ({ "Tên báo": r.ten_bao, "Đơn vị": r.don_vi, "Ngày đăng ký": r.ngay_dang_ky })), "cap-phat-bao")}><FileDown className="mr-2 h-4 w-4" />Xuất Excel</Button>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild><Button onClick={() => setEditing({ ngay_dang_ky: format(new Date(), "yyyy-MM-dd") })}><Plus className="mr-2 h-4 w-4" />Thêm đăng ký</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing?.id ? "Sửa" : "Thêm"} đăng ký báo</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Tên báo *</Label>
                  {baos.length > 0 ? (
                    <Select value={editing?.bao_id ?? ""} onValueChange={(v) => { const b = baos.find((x) => x.id === v); setEditing({ ...editing, bao_id: v, ten_bao: b?.ten_bao ?? editing?.ten_bao }); }}>
                      <SelectTrigger><SelectValue placeholder="Chọn báo từ danh mục" /></SelectTrigger>
                      <SelectContent>{baos.map((b) => <SelectItem key={b.id} value={b.id}>{b.ten_bao}</SelectItem>)}</SelectContent>
                    </Select>
                  ) : null}
                  <Input className="mt-2" placeholder="Hoặc nhập tên báo tự do" value={editing?.ten_bao ?? ""} onChange={(e) => setEditing({ ...editing, ten_bao: e.target.value })} />
                </div>
                <div className="space-y-1"><Label>Đơn vị đăng ký *</Label><Input value={editing?.don_vi ?? ""} onChange={(e) => setEditing({ ...editing, don_vi: e.target.value })} /></div>
                <div className="space-y-1"><Label>Ngày đăng ký</Label><Input type="date" value={editing?.ngay_dang_ky ?? ""} onChange={(e) => setEditing({ ...editing, ngay_dang_ky: e.target.value })} /></div>
              </div>
              <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Huỷ</Button><Button onClick={save}>Lưu</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">Tất cả</TabsTrigger>
          <TabsTrigger value="day">Theo ngày</TabsTrigger>
          <TabsTrigger value="month">Theo tháng</TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          <Card>
            <Table>
              <TableHeader><TableRow><TableHead>Tên báo</TableHead><TableHead>Đơn vị</TableHead><TableHead className="w-32">Ngày đăng ký</TableHead><TableHead className="w-24 text-right">Thao tác</TableHead></TableRow></TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Chưa có dữ liệu</TableCell></TableRow>}
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.ten_bao}</TableCell>
                    <TableCell>{r.don_vi}</TableCell>
                    <TableCell>{r.ngay_dang_ky}</TableCell>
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
        </TabsContent>

        <TabsContent value="day" className="space-y-3">
          {byDay.length === 0 && <p className="text-center text-muted-foreground py-8">Chưa có dữ liệu</p>}
          {byDay.map(([day, list]) => (
            <Card key={day}>
              <CardHeader><CardTitle className="text-base">Ngày {day} <span className="text-sm font-normal text-muted-foreground">({list.length} đăng ký)</span></CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Tên báo</TableHead><TableHead>Đơn vị</TableHead></TableRow></TableHeader>
                  <TableBody>{list.map((r) => <TableRow key={r.id}><TableCell>{r.ten_bao}</TableCell><TableCell>{r.don_vi}</TableCell></TableRow>)}</TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="month" className="space-y-3">
          {byMonth.length === 0 && <p className="text-center text-muted-foreground py-8">Chưa có dữ liệu</p>}
          {byMonth.map(([month, list]) => (
            <Card key={month}>
              <CardHeader><CardTitle className="text-base">Tháng {month.slice(5)}/{month.slice(0, 4)} <span className="text-sm font-normal text-muted-foreground">({list.length} đăng ký)</span></CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Ngày</TableHead><TableHead>Tên báo</TableHead><TableHead>Đơn vị</TableHead></TableRow></TableHeader>
                  <TableBody>{list.map((r) => <TableRow key={r.id}><TableCell>{r.ngay_dang_ky}</TableCell><TableCell>{r.ten_bao}</TableCell><TableCell>{r.don_vi}</TableCell></TableRow>)}</TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
