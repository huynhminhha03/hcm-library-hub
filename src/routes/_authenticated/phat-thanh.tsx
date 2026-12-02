import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getWeekOfMonth } from "date-fns";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  Loader2,
  Search,
  X,
  RotateCcw,
  FileCode,
  Download,
  Clock,
  Volume2,
  Radio,
  Play,
  BellRing,
  List,
  LayoutGrid,
  Monitor,
  Minimize2,
} from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useAudioScheduler } from "@/components/AudioScheduler";
import {
  deleteBroadcastAudioFromSupabase,
  resolveBroadcastAudioUrl,
  uploadBroadcastAudioToSupabase,
} from "@/lib/audio-storage";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";

type PhatThanhSearch = {
  time?: "week" | "month";
};

export const Route = createFileRoute("/_authenticated/phat-thanh")({
  validateSearch: (search: Record<string, unknown>): PhatThanhSearch => ({
    time: search.time === "week" || search.time === "month" ? search.time : undefined,
  }),
  component: PhatThanhPage,
});

function getCurrentWeekOfMonth(date: Date = new Date()): number {
  return Math.min(5, Math.max(1, getWeekOfMonth(date, { weekStartsOn: 1 })));
}

type PT = {
  id: string;
  tieu_de: string;
  tuan: number;
  thang: number;
  nam: number;
  gio_phat?: string | null;
  kich_hoat_tu_dong?: boolean | null;
  file_url: string;
  file_name: string | null;
  storage_path?: string | null;
  ghi_chu: string | null;
  created_at: string;
};

const now = new Date();

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function isValidAudioUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const str = String(url).trim();
  return (
    str.startsWith("data:audio") ||
    str.startsWith("http://") ||
    str.startsWith("https://") ||
    str.startsWith("blob:") ||
    (str.startsWith("/") && !str.includes(" "))
  );
}

const DEFAULT_PRESET_TIMES = ["06:00", "07:30", "11:30", "17:00", "19:00"];

type PhatThanhSortKey = "tuan" | "tieu_de" | "gio_phat" | "ghi_chu";

const PHAT_THANH_SORT_OPTIONS: SortOption<PhatThanhSortKey>[] = [
  { key: "tuan", label: "Tuần" },
  { key: "tieu_de", label: "Tiêu đề bản tin" },
  { key: "gio_phat", label: "Giờ tự phát" },
  { key: "ghi_chu", label: "Ghi chú" },
];

function PhatThanhPage() {
  const qc = useQueryClient();
  const routeSearch = Route.useSearch();
  const { playTrack } = useAudioScheduler();

  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [uploading, setUploading] = useState(false);
  const [tieu_de, setTieuDe] = useState("");
  const [tuan, setTuan] = useState(() => getCurrentWeekOfMonth());
  const [thang, setThang] = useState(now.getMonth() + 1);
  const [nam, setNam] = useState(now.getFullYear());
  const [gio_phat, setGioPhat] = useState("");
  const [kich_hoat_tu_dong, setKichHoatTuDong] = useState(true);
  const [ghi_chu, setGhiChu] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Custom Preset Times State
  const [presetTimes, setPresetTimes] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("phat_thanh_time_presets");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_PRESET_TIMES;
  });
  const [newPresetTime, setNewPresetTime] = useState("");
  const [showAddPreset, setShowAddPreset] = useState(false);

  function addPresetTime(timeVal: string) {
    const val = timeVal.trim();
    if (!val) return;
    if (!/^\d{2}:\d{2}$/.test(val)) {
      toast.error("Định dạng giờ không hợp lệ (ví dụ: 07:30)");
      return;
    }
    if (presetTimes.includes(val)) {
      toast.error(`Mốc giờ ${val} đã có trong danh sách gợi ý`);
      return;
    }
    const newList = [...presetTimes, val].sort();
    setPresetTimes(newList);
    localStorage.setItem("phat_thanh_time_presets", JSON.stringify(newList));
    toast.success(`Đã thêm mốc giờ gợi ý ${val}`);
    setNewPresetTime("");
    setShowAddPreset(false);
  }

  function removePresetTime(val: string, e: React.MouseEvent) {
    e.stopPropagation();
    const newList = presetTimes.filter((t) => t !== val);
    setPresetTimes(newList);
    localStorage.setItem("phat_thanh_time_presets", JSON.stringify(newList));
    toast.success(`Đã xoá mốc giờ gợi ý ${val}`);
  }

  // Edit State
  const [editOpen, setEditOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Partial<PT> | null>(null);

  // Filter states
  const [search, setSearch] = useState("");
  const [filterTuan, setFilterTuan] = useState<string>(() =>
    routeSearch?.time === "week" ? String(getCurrentWeekOfMonth()) : "all",
  );
  const [filterThang, setFilterThang] = useState<number>(() => new Date().getMonth() + 1);
  const [filterNam, setFilterNam] = useState<number>(() => new Date().getFullYear());
  const [sort, setSort] = useState<SortConfig<PhatThanhSortKey> | null>(null);
  const [isElectronApp, setIsElectronApp] = useState(false);
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [isPackagedElectron, setIsPackagedElectron] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.electronAPI?.isElectron) return;
    setIsElectronApp(true);
    window.electronAPI
      .getDesktopStatus?.()
      .then((status) => {
        if (!status) return;
        setAutoLaunch(Boolean(status.openAtLogin));
        setIsPackagedElectron(Boolean(status.isPackaged));
      })
      .catch(() => {});
  }, []);

  async function handleToggleAutoLaunch(checked: boolean) {
    const api = typeof window !== "undefined" ? window.electronAPI : undefined;
    if (!api?.setAutoLaunch) return;
    const res = await api.setAutoLaunch(checked);
    if (!res.ok) {
      toast.info(res.message || "Không thể thay đổi chế độ tự khởi động");
      return;
    }
    setAutoLaunch(res.openAtLogin);
    toast.success(
      res.openAtLogin
        ? "Đã bật tự mở ứng dụng chạy ngầm khi khởi động máy"
        : "Đã tắt tự mở ứng dụng khi khởi động máy",
    );
  }

  useEffect(() => {
    if (!routeSearch?.time) return;
    const current = new Date();
    setFilterThang(current.getMonth() + 1);
    setFilterNam(current.getFullYear());
    if (routeSearch.time === "week") {
      setFilterTuan(String(getCurrentWeekOfMonth(current)));
    } else if (routeSearch.time === "month") {
      setFilterTuan("all");
    }
  }, [routeSearch?.time]);

  const { data: rows = [] } = useQuery({
    queryKey: ["phat_thanh", filterThang, filterNam],
    queryFn: async () => {
      const { data, error } = await db.from("phat_thanh").select("*");
      if (error) throw error;
      const filtered = ((data as PT[]) || []).filter(
        (r) => r.thang === filterThang && r.nam === filterNam,
      );
      return Promise.all(
        filtered.map(async (r) => ({
          ...r,
          file_url: await resolveBroadcastAudioUrl(r.storage_path, r.file_url),
        })),
      );
    },
  });

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchTitle = r.tieu_de.toLowerCase().includes(q);
        const matchFile = (r.file_name || "").toLowerCase().includes(q);
        const matchNotes = (r.ghi_chu || "").toLowerCase().includes(q);
        const matchTime = (r.gio_phat || "").toLowerCase().includes(q);
        if (!matchTitle && !matchFile && !matchNotes && !matchTime) return false;
      }
      if (filterTuan !== "all") {
        if (String(r.tuan) !== filterTuan) return false;
      }
      return true;
    });
  }, [rows, search, filterTuan]);

  const sortedRows = useMemo(
    () =>
      sortItems(filteredRows, sort, {
        tuan: (r) => r.tuan,
        tieu_de: (r) => r.tieu_de,
        gio_phat: (r) => r.gio_phat,
        ghi_chu: (r) => r.ghi_chu,
      }),
    [filteredRows, sort],
  );

  const grouped = useMemo(() => {
    const g: Record<number, PT[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    for (const r of sortedRows) (g[r.tuan] ??= []).push(r);
    return g;
  }, [sortedRows]);

  const hasFilter = search !== "" || filterTuan !== "all";

  function resetFilters() {
    setSearch("");
    setFilterTuan("all");
  }

  function reset() {
    setTieuDe("");
    setGhiChu("");
    setGioPhat("");
    setKichHoatTuDong(true);
    setTuan(getCurrentWeekOfMonth());
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) return toast.error("Chọn file audio từ máy");
    if (!tieu_de) return toast.error("Nhập tiêu đề phát thanh");
    setUploading(true);
    try {
      const uploaded = await uploadBroadcastAudioToSupabase(file);
      const { error } = await db.from("phat_thanh").insert({
        tieu_de: tieu_de.trim(),
        tuan,
        thang,
        nam,
        gio_phat: gio_phat ? gio_phat.trim() : null,
        kich_hoat_tu_dong: gio_phat ? kich_hoat_tu_dong : false,
        ghi_chu: ghi_chu || null,
        file_url: uploaded.file_url,
        file_name: uploaded.file_name,
        storage_path: uploaded.storage_path,
      });
      if (error) {
        await deleteBroadcastAudioFromSupabase(uploaded.storage_path);
        throw error;
      }
      toast.success(
        gio_phat
          ? `Đã tải lên & lên lịch tự động phát lúc ${gio_phat}`
          : "Đã tải lên file phát thanh thành công",
      );
      setOpen(false);
      reset();
      qc.invalidateQueries({ queryKey: ["phat_thanh"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lỗi tải file");
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveEdit() {
    if (!editingItem?.id) return;
    if (!editingItem.tieu_de?.trim()) return toast.error("Nhập tiêu đề phát thanh");

    try {
      const { error } = await db
        .from("phat_thanh")
        .update({
          tieu_de: editingItem.tieu_de.trim(),
          ghi_chu: editingItem.ghi_chu ? editingItem.ghi_chu.trim() : null,
          tuan: editingItem.tuan ?? 1,
          thang: editingItem.thang ?? filterThang,
          nam: editingItem.nam ?? filterNam,
          gio_phat: editingItem.gio_phat ? editingItem.gio_phat.trim() : null,
          kich_hoat_tu_dong: editingItem.kich_hoat_tu_dong !== false,
        })
        .eq("id", editingItem.id);

      if (error) throw error;
      toast.success("Đã cập nhật bản tin phát thanh!");
      setEditOpen(false);
      setEditingItem(null);
      qc.invalidateQueries({ queryKey: ["phat_thanh"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lỗi khi cập nhật bản tin");
    }
  }

  async function toggleAutoPlay(item: PT) {
    const nextState = !(item.kich_hoat_tu_dong !== false);
    const { error } = await db
      .from("phat_thanh")
      .update({ kich_hoat_tu_dong: nextState })
      .eq("id", item.id);

    if (error) return toast.error("Lỗi thay đổi trạng thái tự động phát");
    toast.success(
      nextState
        ? `Đã bật tự động phát (${item.gio_phat || "Chưa cài giờ"})`
        : "Đã tắt tự động phát cho bản tin này",
    );
    qc.invalidateQueries({ queryKey: ["phat_thanh"] });
  }

  async function handleUpdateAudio(id: string, file: File) {
    try {
      const existing = rows.find((r) => r.id === id);
      const uploaded = await uploadBroadcastAudioToSupabase(file);
      const { error } = await db
        .from("phat_thanh")
        .update({
          file_url: uploaded.file_url,
          file_name: uploaded.file_name,
          storage_path: uploaded.storage_path,
        })
        .eq("id", id);
      if (error) {
        await deleteBroadcastAudioFromSupabase(uploaded.storage_path);
        throw error;
      }
      if (existing?.storage_path && existing.storage_path !== uploaded.storage_path) {
        await deleteBroadcastAudioFromSupabase(existing.storage_path);
      }
      toast.success("Đã đính kèm file âm thanh thành công!");
      qc.invalidateQueries({ queryKey: ["phat_thanh"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lỗi đính kèm file audio");
    }
  }

  async function remove(id: string) {
    const existing = rows.find((r) => r.id === id);
    const { error } = await db.from("phat_thanh").delete().eq("id", id);
    if (error) return toast.error(error.message);
    if (existing?.storage_path) {
      await deleteBroadcastAudioFromSupabase(existing.storage_path);
    }
    toast.success("Đã xoá");
    qc.invalidateQueries({ queryKey: ["phat_thanh"] });
  }

  const years = Array.from({ length: 6 }, (_, i) => now.getFullYear() - 3 + i);
  const weeksToDisplay = filterTuan === "all" ? [1, 2, 3, 4, 5] : [Number(filterTuan)];

  const jsonInputRef = useRef<HTMLInputElement>(null);

  function doExportJSON() {
    if (filteredRows.length === 0) {
      toast.error("Không có bản tin phát thanh nào để xuất dữ liệu âm thanh");
      return;
    }
    const dataToExport = filteredRows.map(({ id, created_at, ...rest }) => rest);
    const jsonStr = JSON.stringify(dataToExport, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `phat-thanh-thang-${filterThang}-${filterNam}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Đã xuất dữ liệu âm thanh thành công (bao gồm 100% file phát thanh)");
  }

  async function handleImportJSONFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const items = JSON.parse(text);
      const array = Array.isArray(items) ? items : items.tables?.phat_thanh || [items];

      if (!array || array.length === 0) {
        toast.error("File dữ liệu không chứa danh sách bản tin phát thanh");
        return;
      }

      const toInsert = array.map((r: any) => ({
        tieu_de: String(r.tieu_de || r["Tiêu đề"] || "").trim(),
        tuan: Number(r.tuan || r["Tuần"] || 1),
        thang: Number(r.thang || r["Tháng"] || filterThang),
        nam: Number(r.nam || r["Năm"] || filterNam),
        gio_phat: r.gio_phat || r["Giờ phát"] || null,
        kich_hoat_tu_dong: r.kich_hoat_tu_dong !== false,
        file_url: String(r.file_url || r["fileUrl"] || r["Link file audio"] || "").trim(),
        file_name: r.file_name || r["fileName"] || r["Tên file"] || null,
        ghi_chu: r.ghi_chu || r["Ghi chú"] || null,
      }));

      const { error } = await db.from("phat_thanh").insert(toInsert);
      if (error) throw error;
      toast.success(`Đã nhập thành công ${toInsert.length} bản tin phát thanh âm thanh!`);
      qc.invalidateQueries({ queryKey: ["phat_thanh"] });
    } catch (err: any) {
      toast.error(
        "Không thể đọc file dữ liệu âm thanh: " + (err.message || "Định dạng không đúng"),
      );
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Radio className="h-6 w-6 text-primary" />
            <span>Phát thanh nội bộ</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            Quản lý bản tin phát thanh & tự động phát sóng theo khung giờ lên lịch
          </p>
        </div>
        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          {/* Audio Data Export/Import */}
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJSONFile}
            className="hidden"
            id="phat-thanh-json-input"
          />
          <Button
            variant="outline"
            onClick={() => jsonInputRef.current?.click()}
            className="shadow-sm border-blue-600/30 text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
          >
            <Upload className="mr-2 h-4 w-4 text-blue-600 dark:text-blue-400" />
            Nhập âm thanh
          </Button>

          <Button
            variant="outline"
            onClick={doExportJSON}
            className="shadow-sm border-blue-600/30 text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
          >
            <Download className="mr-2 h-4 w-4 text-blue-600 dark:text-blue-400" />
            Xuất âm thanh
          </Button>
          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (!v) reset();
            }}
          >
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Tải file mới từ máy
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Tải file phát thanh từ máy</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Tiêu đề bản tin phát thanh *</Label>
                  <Input
                    placeholder="Ví dụ: Bản tin phát thanh sáng..."
                    value={tieu_de}
                    onChange={(e) => setTieuDe(e.target.value)}
                  />
                </div>

                {/* Auto Schedule Time Selection */}
                <div className="p-3 border rounded-lg bg-muted/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="font-semibold text-xs flex items-center gap-1.5 text-foreground">
                      <Clock className="h-4 w-4 text-primary" />
                      <span>Giờ tự động phát thanh</span>
                    </Label>
                    {gio_phat && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground">Tự động phát:</span>
                        <Switch checked={kich_hoat_tu_dong} onCheckedChange={setKichHoatTuDong} />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={gio_phat}
                      onChange={(e) => setGioPhat(e.target.value)}
                      className="bg-background font-mono text-sm"
                    />
                    {gio_phat && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 text-xs text-muted-foreground"
                        onClick={() => setGioPhat("")}
                      >
                        Xoá giờ
                      </Button>
                    )}
                  </div>

                  {/* Dynamic Preset Time Badges Manager */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-muted-foreground mr-1">
                      Gợi ý giờ:
                    </span>
                    {presetTimes.map((t) => (
                      <div key={t} className="relative group inline-flex items-center">
                        <Badge
                          variant={gio_phat === t ? "default" : "outline"}
                          className="cursor-pointer text-[10px] py-0.5 px-2 pr-5 flex items-center gap-1 hover:bg-primary/20 transition-all"
                          onClick={() => setGioPhat(t)}
                        >
                          <span>{t}</span>
                        </Badge>
                        <button
                          type="button"
                          className="absolute right-1 text-muted-foreground hover:text-destructive opacity-70 hover:opacity-100 p-0.5"
                          title={`Xoá gợi ý ${t}`}
                          onClick={(e) => removePresetTime(t, e)}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}

                    {showAddPreset ? (
                      <div className="flex items-center gap-1">
                        <Input
                          type="time"
                          value={newPresetTime}
                          className="h-6 w-24 text-xs font-mono px-1 py-0 bg-background"
                          onChange={(e) => setNewPresetTime(e.target.value)}
                        />
                        <Button
                          type="button"
                          size="sm"
                          className="h-6 px-1.5 text-[10px]"
                          onClick={() => addPresetTime(newPresetTime)}
                        >
                          Lưu
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1 text-[10px]"
                          onClick={() => setShowAddPreset(false)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground border-dashed"
                        onClick={() => setShowAddPreset(true)}
                      >
                        <Plus className="mr-0.5 h-2.5 w-2.5" />
                        Thêm mốc
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label>Tuần</Label>
                    <Select value={String(tuan)} onValueChange={(v) => setTuan(Number(v))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            Tuần {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Tháng</Label>
                    <Select value={String(thang)} onValueChange={(v) => setThang(Number(v))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            Tháng {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Năm</Label>
                    <Select value={String(nam)} onValueChange={(v) => setNam(Number(v))}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {years.map((y) => (
                          <SelectItem key={y} value={String(y)}>
                            {y}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>File âm thanh từ máy *</Label>
                  <Input ref={fileRef} type="file" accept="audio/*" />
                </div>
                <div className="space-y-1">
                  <Label>Ghi chú</Label>
                  <Textarea rows={2} value={ghi_chu} onChange={(e) => setGhiChu(e.target.value)} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)} disabled={uploading}>
                  Huỷ
                </Button>
                <Button onClick={handleUpload} disabled={uploading}>
                  {uploading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Đang tải…
                    </>
                  ) : (
                    <>
                      <Upload className="mr-2 h-4 w-4" />
                      Tải lên
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog
        open={editOpen}
        onOpenChange={(v) => {
          setEditOpen(v);
          if (!v) setEditingItem(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Chỉnh sửa bản tin phát thanh</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Tiêu đề *</Label>
              <Input
                placeholder="Nhập tiêu đề bản tin..."
                value={editingItem?.tieu_de ?? ""}
                onChange={(e) => setEditingItem({ ...editingItem, tieu_de: e.target.value })}
              />
            </div>

            {/* Auto Schedule Time Selection */}
            <div className="p-3 border rounded-lg bg-muted/20 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="font-semibold text-xs flex items-center gap-1.5 text-foreground">
                  <Clock className="h-4 w-4 text-primary" />
                  <span>Giờ tự động phát thanh</span>
                </Label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground">Tự động:</span>
                  <Switch
                    checked={editingItem?.kich_hoat_tu_dong !== false}
                    onCheckedChange={(val) =>
                      setEditingItem({ ...editingItem, kich_hoat_tu_dong: val })
                    }
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="time"
                  value={editingItem?.gio_phat ?? ""}
                  onChange={(e) => setEditingItem({ ...editingItem, gio_phat: e.target.value })}
                  className="bg-background font-mono text-sm"
                />
                {editingItem?.gio_phat && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 text-xs text-muted-foreground"
                    onClick={() => setEditingItem({ ...editingItem, gio_phat: null })}
                  >
                    Xoá giờ
                  </Button>
                )}
              </div>
              {/* Dynamic Preset Time Badges Manager */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-muted-foreground mr-1">
                  Gợi ý giờ:
                </span>
                {presetTimes.map((t) => (
                  <div key={t} className="relative group inline-flex items-center">
                    <Badge
                      variant={editingItem?.gio_phat === t ? "default" : "outline"}
                      className="cursor-pointer text-[10px] py-0.5 px-2 pr-5 flex items-center gap-1 hover:bg-primary/20 transition-all"
                      onClick={() => setEditingItem({ ...editingItem, gio_phat: t })}
                    >
                      <span>{t}</span>
                    </Badge>
                    <button
                      type="button"
                      className="absolute right-1 text-muted-foreground hover:text-destructive opacity-70 hover:opacity-100 p-0.5"
                      title={`Xoá gợi ý ${t}`}
                      onClick={(e) => removePresetTime(t, e)}
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}

                {showAddPreset ? (
                  <div className="flex items-center gap-1">
                    <Input
                      type="time"
                      value={newPresetTime}
                      className="h-6 w-24 text-xs font-mono px-1 py-0 bg-background"
                      onChange={(e) => setNewPresetTime(e.target.value)}
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-6 px-1.5 text-[10px]"
                      onClick={() => addPresetTime(newPresetTime)}
                    >
                      Lưu
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1 text-[10px]"
                      onClick={() => setShowAddPreset(false)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground border-dashed"
                    onClick={() => setShowAddPreset(true)}
                  >
                    <Plus className="mr-0.5 h-2.5 w-2.5" />
                    Thêm mốc
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Tuần</Label>
                <Select
                  value={String(editingItem?.tuan ?? 1)}
                  onValueChange={(v) => setEditingItem({ ...editingItem, tuan: Number(v) })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        Tuần {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Tháng</Label>
                <Select
                  value={String(editingItem?.thang ?? filterThang)}
                  onValueChange={(v) => setEditingItem({ ...editingItem, thang: Number(v) })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        Tháng {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Năm</Label>
                <Select
                  value={String(editingItem?.nam ?? filterNam)}
                  onValueChange={(v) => setEditingItem({ ...editingItem, nam: Number(v) })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Ghi chú</Label>
              <Textarea
                rows={3}
                placeholder="Nhập ghi chú chi tiết cho bản tin..."
                value={editingItem?.ghi_chu ?? ""}
                onChange={(e) => setEditingItem({ ...editingItem, ghi_chu: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Huỷ
            </Button>
            <Button onClick={handleSaveEdit}>Lưu thay đổi</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Desktop Background Scheduler Banner */}
      {isElectronApp ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
            <Monitor className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              <strong>Chế độ chạy nền đang bật:</strong> Khi đóng cửa sổ, ứng dụng sẽ thu nhỏ xuống
              khay hệ thống (System Tray) và tự động phát thanh đúng giờ không cần thao tác tay.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {isPackagedElectron && (
              <label className="flex items-center gap-2 cursor-pointer text-foreground font-medium">
                <Switch checked={autoLaunch} onCheckedChange={handleToggleAutoLaunch} />
                <span>Tự mở khi bật máy</span>
              </label>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 text-xs border-emerald-600/30 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300"
              onClick={() => window.electronAPI?.hideToTray?.()}
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Thu gọn xuống khay
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
          <BellRing className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Trên trình duyệt web, cần giữ tab này mở (có thể thu nhỏ cửa sổ) để bộ hẹn giờ phát
            thanh hoạt động. Nếu muốn đóng cửa sổ vẫn tự phát, hãy mở bằng{" "}
            <strong>App Desktop (Electron)</strong>.
          </span>
        </div>
      )}

      {/* Filter Bar */}
      <Card className="p-3 sm:p-4 space-y-3 bg-muted/40">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-2 items-center flex-1 min-w-0">
            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm tiêu đề, giờ phát (vd: 07:30), ghi chú..."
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

            <div className="w-full sm:w-[140px]">
              <Select value={filterTuan} onValueChange={setFilterTuan}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Chọn tuần" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả các tuần</SelectItem>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      Tuần {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-[calc(50%-0.25rem)] sm:w-[130px]">
              <Select value={String(filterThang)} onValueChange={(v) => setFilterThang(Number(v))}>
                <SelectTrigger className="bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      Tháng {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-[calc(50%-0.25rem)] sm:w-[110px]">
              <Select value={String(filterNam)} onValueChange={(v) => setFilterNam(Number(v))}>
                <SelectTrigger className="bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {hasFilter && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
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
              {rows.length} file (Tháng {filterThang}/{filterNam})
            </div>

            <SortSelectControl
              options={PHAT_THANH_SORT_OPTIONS}
              sort={sort}
              onChangeSort={setSort}
            />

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
                Thẻ lưới
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {viewMode === "table" ? (
        /* Table View Mode */
        <Card className="overflow-hidden border shadow-sm">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <SortableTableHead
                  label="Tuần"
                  sortKey="tuan"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  align="center"
                  className="w-20"
                />
                <SortableTableHead
                  label="Tiêu đề bản tin"
                  sortKey="tieu_de"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[220px]"
                />
                <SortableTableHead
                  label="Giờ tự phát"
                  sortKey="gio_phat"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[150px]"
                />
                <TableHead className="w-[260px] font-bold">Trình phát Audio</TableHead>
                <SortableTableHead
                  label="Ghi chú"
                  sortKey="ghi_chu"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <TableHead className="w-[140px] text-right font-bold">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    Chưa có file phát thanh nào phù hợp
                  </TableCell>
                </TableRow>
              ) : (
                sortedRows.map((r) => {
                  const isAutoActive = r.kich_hoat_tu_dong !== false && !!r.gio_phat;
                  return (
                    <TableRow key={r.id} className="hover:bg-muted/30">
                      <TableCell className="text-center font-medium text-xs">
                        <Badge variant="outline">Tuần {r.tuan}</Badge>
                      </TableCell>
                      <TableCell className="font-bold text-sm text-foreground">
                        <div>{r.tieu_de}</div>
                        {r.file_name && (
                          <div className="text-[11px] font-normal text-muted-foreground truncate max-w-[200px]">
                            📎 {r.file_name}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {r.gio_phat ? (
                          <button
                            type="button"
                            onClick={() => toggleAutoPlay(r)}
                            title={
                              isAutoActive ? "Nhấn để tắt tự động phát" : "Nhấn để bật tự động phát"
                            }
                          >
                            <Badge
                              className={`text-[11px] font-mono cursor-pointer transition-all ${
                                isAutoActive
                                  ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                                  : "bg-muted text-muted-foreground border-dashed hover:bg-muted/80"
                              }`}
                              variant="outline"
                            >
                              <Clock className="mr-1 h-3 w-3" />
                              {r.gio_phat} {isAutoActive ? "(Bật)" : "(Tắt)"}
                            </Badge>
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground italic">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {isValidAudioUrl(r.file_url) ? (
                          <audio controls src={r.file_url} className="w-full h-8 max-w-[240px]" />
                        ) : (
                          <label className="cursor-pointer">
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUpdateAudio(r.id, f);
                              }}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs bg-background border-emerald-600/30 text-emerald-700"
                            >
                              <Upload className="mr-1.5 h-3.5 w-3.5" />
                              Tải file audio
                            </Button>
                          </label>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                        {r.ghi_chu || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {isValidAudioUrl(r.file_url) && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-primary hover:bg-primary/10"
                              title="Phát thanh ngay lên loa"
                              onClick={() =>
                                playTrack({
                                  id: r.id,
                                  tieu_de: r.tieu_de,
                                  file_url: r.file_url,
                                  file_name: r.file_name,
                                  gio_phat: r.gio_phat,
                                  ghi_chu: r.ghi_chu,
                                })
                              }
                            >
                              <Volume2 className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              setEditingItem(r);
                              setEditOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Xoá file phát thanh?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  File âm thanh sẽ bị xoá khỏi hệ thống.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Huỷ</AlertDialogCancel>
                                <AlertDialogAction onClick={() => remove(r.id)}>
                                  Xoá
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </Card>
      ) : (
        /* Weekly Card Grid Mode */
        <div className="grid gap-4 md:grid-cols-2">
          {weeksToDisplay.map((wk) => (
            <Card key={wk}>
              <CardHeader>
                <CardTitle className="text-base">
                  Tuần {wk}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({grouped[wk]?.length ?? 0} file)
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(grouped[wk] ?? []).length === 0 && (
                  <p className="text-sm text-muted-foreground">Chưa có file</p>
                )}
                {(grouped[wk] ?? []).map((r) => {
                  const isAutoActive = r.kich_hoat_tu_dong !== false && !!r.gio_phat;

                  return (
                    <div key={r.id} className="rounded-md border bg-card p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-foreground">{r.tieu_de}</span>

                            {/* Auto Schedule Time Badge */}
                            {r.gio_phat ? (
                              <button
                                type="button"
                                onClick={() => toggleAutoPlay(r)}
                                title={
                                  isAutoActive
                                    ? "Nhấn để tắt tự động phát"
                                    : "Nhấn để bật tự động phát"
                                }
                              >
                                <Badge
                                  className={`text-[11px] font-mono cursor-pointer transition-all ${
                                    isAutoActive
                                      ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                                      : "bg-muted text-muted-foreground border-dashed hover:bg-muted/80"
                                  }`}
                                  variant="outline"
                                >
                                  <Clock className="mr-1 h-3 w-3 inline-block" />
                                  {r.gio_phat} {isAutoActive ? "(Hẹn giờ phát)" : "(Tắt tự động)"}
                                </Badge>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItem(r);
                                  setEditOpen(true);
                                }}
                              >
                                <Badge
                                  variant="outline"
                                  className="text-[10px] text-muted-foreground border-dashed cursor-pointer hover:bg-muted/80"
                                >
                                  + Đặt giờ tự động
                                </Badge>
                              </button>
                            )}
                          </div>

                          {r.file_name && (
                            <p className="text-xs text-muted-foreground font-mono truncate">
                              {r.file_name}
                            </p>
                          )}
                          {r.ghi_chu && (
                            <p className="text-xs text-muted-foreground">{r.ghi_chu}</p>
                          )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1 shrink-0">
                          {/* Play Now Button */}
                          {isValidAudioUrl(r.file_url) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2 text-xs border-primary/30 text-primary hover:bg-primary/10"
                              title="Phát thanh ngay lên loa"
                              onClick={() =>
                                playTrack({
                                  id: r.id,
                                  tieu_de: r.tieu_de,
                                  file_url: r.file_url,
                                  file_name: r.file_name,
                                  gio_phat: r.gio_phat,
                                  ghi_chu: r.ghi_chu,
                                })
                              }
                            >
                              <Volume2 className="mr-1 h-3.5 w-3.5" />
                              Phát ngay
                            </Button>
                          )}

                          <Button
                            size="icon"
                            variant="ghost"
                            title="Chỉnh sửa tiêu đề, giờ phát & ghi chú"
                            onClick={() => {
                              setEditingItem(r);
                              setEditOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                          </Button>

                          <label className="cursor-pointer">
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUpdateAudio(r.id, f);
                              }}
                            />
                            <Button
                              size="icon"
                              variant="ghost"
                              title="Đính kèm / Thay đổi file âm thanh"
                            >
                              <Upload className="h-4 w-4 text-emerald-600" />
                            </Button>
                          </label>

                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button size="icon" variant="ghost">
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Xoá file phát thanh?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  File âm thanh sẽ bị xoá khỏi hệ thống.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Huỷ</AlertDialogCancel>
                                <AlertDialogAction onClick={() => remove(r.id)}>
                                  Xoá
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>

                      {isValidAudioUrl(r.file_url) ? (
                        <audio controls src={r.file_url} className="w-full h-8" />
                      ) : (
                        <div className="p-2 rounded-md border border-dashed bg-muted/30 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground italic">
                            Chưa có file âm thanh đính kèm
                          </span>
                          <label className="cursor-pointer">
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUpdateAudio(r.id, f);
                              }}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs bg-background border-emerald-600/30 text-emerald-700"
                            >
                              <Upload className="mr-1.5 h-3.5 w-3.5" />
                              Tải file audio từ máy
                            </Button>
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
