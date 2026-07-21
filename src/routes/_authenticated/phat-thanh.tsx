import { useState, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Plus, Trash2, Settings, Upload, Loader2 } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { getCloudinaryConfig, setCloudinaryConfig, uploadAudioToCloudinary } from "@/lib/cloudinary";

export const Route = createFileRoute("/_authenticated/phat-thanh")({ component: PhatThanhPage });

type PT = { id: string; tieu_de: string; tuan: number; thang: number; nam: number; file_url: string; file_name: string | null; cloudinary_public_id: string | null; ghi_chu: string | null; created_at: string };

const now = new Date();

function PhatThanhPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tieu_de, setTieuDe] = useState("");
  const [tuan, setTuan] = useState(1);
  const [thang, setThang] = useState(now.getMonth() + 1);
  const [nam, setNam] = useState(now.getFullYear());
  const [ghi_chu, setGhiChu] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const cfg = getCloudinaryConfig();
  const [cloudName, setCloudName] = useState(cfg.cloudName);
  const [preset, setPreset] = useState(cfg.uploadPreset);

  const [filterThang, setFilterThang] = useState<number>(now.getMonth() + 1);
  const [filterNam, setFilterNam] = useState<number>(now.getFullYear());

  const { data: rows = [] } = useQuery({
    queryKey: ["phat_thanh", filterThang, filterNam],
    queryFn: async () => {
      const { data, error } = await supabase.from("phat_thanh")
        .select("*")
        .eq("thang", filterThang).eq("nam", filterNam)
        .order("tuan").order("created_at");
      if (error) throw error;
      return data as PT[];
    },
  });

  const grouped = useMemo(() => {
    const g: Record<number, PT[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    for (const r of rows) (g[r.tuan] ??= []).push(r);
    return g;
  }, [rows]);

  function reset() {
    setTieuDe(""); setGhiChu(""); setTuan(1);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) return toast.error("Chọn file audio");
    if (!tieu_de) return toast.error("Nhập tiêu đề");
    setUploading(true);
    try {
      const up = await uploadAudioToCloudinary(file);
      const { error } = await supabase.from("phat_thanh").insert({
        tieu_de, tuan, thang, nam, ghi_chu: ghi_chu || null,
        file_url: up.secure_url, file_name: up.original_filename || file.name,
        cloudinary_public_id: up.public_id,
      } as never);
      if (error) throw error;
      toast.success("Đã tải lên");
      setOpen(false); reset();
      qc.invalidateQueries({ queryKey: ["phat_thanh"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lỗi upload");
    } finally { setUploading(false); }
  }

  async function remove(id: string) {
    const { error } = await supabase.from("phat_thanh").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["phat_thanh"] });
  }

  function saveCfg() {
    setCloudinaryConfig(cloudName.trim(), preset.trim());
    toast.success("Đã lưu cấu hình Cloudinary");
    setCfgOpen(false);
  }

  const years = Array.from({ length: 6 }, (_, i) => now.getFullYear() - 3 + i);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold">Phát thanh nội bộ</h2>
          <p className="text-sm text-muted-foreground">Quản lý file âm thanh theo tuần trong tháng</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={cfgOpen} onOpenChange={setCfgOpen}>
            <DialogTrigger asChild><Button variant="outline"><Settings className="mr-2 h-4 w-4" />Cloudinary</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cấu hình Cloudinary</DialogTitle>
                <DialogDescription>Nhập Cloud name và Upload preset (unsigned). Cấu hình lưu tại trình duyệt này.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1"><Label>Cloud name</Label><Input value={cloudName} onChange={(e) => setCloudName(e.target.value)} placeholder="vd: my-cloud" /></div>
                <div className="space-y-1"><Label>Upload preset (unsigned)</Label><Input value={preset} onChange={(e) => setPreset(e.target.value)} placeholder="vd: phong_hcm_audio" /></div>
              </div>
              <DialogFooter><Button variant="outline" onClick={() => setCfgOpen(false)}>Huỷ</Button><Button onClick={saveCfg}>Lưu</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
            <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" />Tải file mới</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Tải file phát thanh</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1"><Label>Tiêu đề *</Label><Input value={tieu_de} onChange={(e) => setTieuDe(e.target.value)} /></div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1"><Label>Tuần</Label>
                    <Select value={String(tuan)} onValueChange={(v) => setTuan(Number(v))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>Tuần {n}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1"><Label>Tháng</Label>
                    <Select value={String(thang)} onValueChange={(v) => setThang(Number(v))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <SelectItem key={n} value={String(n)}>Tháng {n}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1"><Label>Năm</Label>
                    <Select value={String(nam)} onValueChange={(v) => setNam(Number(v))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1"><Label>File âm thanh</Label><Input ref={fileRef} type="file" accept="audio/*" /></div>
                <div className="space-y-1"><Label>Ghi chú</Label><Textarea rows={2} value={ghi_chu} onChange={(e) => setGhiChu(e.target.value)} /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)} disabled={uploading}>Huỷ</Button>
                <Button onClick={handleUpload} disabled={uploading}>
                  {uploading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Đang tải…</> : <><Upload className="mr-2 h-4 w-4" />Tải lên</>}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base">Lọc theo tháng</CardTitle>
          <div className="flex gap-2">
            <Select value={String(filterThang)} onValueChange={(v) => setFilterThang(Number(v))}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <SelectItem key={n} value={String(n)}>Tháng {n}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={String(filterNam)} onValueChange={(v) => setFilterNam(Number(v))}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {[1, 2, 3, 4, 5].map((wk) => (
          <Card key={wk}>
            <CardHeader><CardTitle className="text-base">Tuần {wk} <span className="text-sm font-normal text-muted-foreground">({grouped[wk]?.length ?? 0} file)</span></CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(grouped[wk] ?? []).length === 0 && <p className="text-sm text-muted-foreground">Chưa có file</p>}
              {(grouped[wk] ?? []).map((r) => (
                <div key={r.id} className="rounded-md border bg-card p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{r.tieu_de}</div>
                      {r.ghi_chu && <p className="mt-1 text-xs text-muted-foreground">{r.ghi_chu}</p>}
                    </div>
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button size="icon" variant="ghost"><Trash2 className="h-4 w-4 text-destructive" /></Button></AlertDialogTrigger>
                      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Xoá file phát thanh?</AlertDialogTitle><AlertDialogDescription>File chỉ bị xoá khỏi hệ thống; file trên Cloudinary vẫn còn.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Huỷ</AlertDialogCancel><AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
                    </AlertDialog>
                  </div>
                  <audio controls src={r.file_url} className="mt-2 w-full" />
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
