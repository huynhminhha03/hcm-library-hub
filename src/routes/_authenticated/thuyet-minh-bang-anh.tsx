import { useState, useMemo, useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import {
  Video,
  Plus,
  Search,
  List,
  LayoutGrid,
  Pencil,
  Trash2,
  Play,
  Upload,
  Loader2,
  FileVideo,
  Maximize2,
  Download,
  HardDrive,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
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
import {
  type ThuyetMinhVideoItem,
  loadThuyetMinhVideosAsync,
  createThuyetMinhVideo,
  updateThuyetMinhVideo,
  deleteThuyetMinhVideo,
  resolveThuyetMinhVideoUrl,
  resolveThuyetMinhDownloadUrl,
  formatVideoFileSize,
} from "@/lib/thuyet-minh-storage";
import { Progress } from "@/components/ui/progress";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";

export const Route = createFileRoute("/_authenticated/thuyet-minh-bang-anh")({
  component: ThuyetMinhBangAnhPage,
});

type VideoSortKey = "stt" | "tieu_de" | "file_name" | "file_size" | "created_at";

const VIDEO_SORT_OPTIONS: SortOption<VideoSortKey>[] = [
  { key: "stt", label: "Thứ tự" },
  { key: "tieu_de", label: "Tiêu đề" },
  { key: "file_name", label: "Tên file" },
  { key: "file_size", label: "Dung lượng" },
  { key: "created_at", label: "Ngày lưu" },
];

const CHUNKED_THRESHOLD_BYTES = 40 * 1024 * 1024;
const LARGE_VIDEO_WARNING_BYTES = 300 * 1024 * 1024;

function useResolvedVideoUrl(item: ThuyetMinhVideoItem | null, autoLoad = true) {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requestedId, setRequestedId] = useState<string | null>(null);

  const shouldLoad = Boolean(item && (!item.is_chunked || autoLoad || requestedId === item.id));

  useEffect(() => {
    setVideoUrl(null);
    setLoadProgress(0);
    setLoadError(null);
    if (!item || !shouldLoad) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setLoading(true);

    resolveThuyetMinhVideoUrl(item, {
      onProgress: (pct) => {
        if (!cancelled) setLoadProgress(pct);
      },
    })
      .then((resolved) => {
        if (cancelled) {
          if (resolved?.isObjectUrl) URL.revokeObjectURL(resolved.url);
          return;
        }
        if (resolved) {
          if (resolved.isObjectUrl) objectUrlToRevoke = resolved.url;
          setVideoUrl(resolved.url);
        } else {
          setVideoUrl(null);
        }
      })
      .catch((err) => {
        console.error("Không thể tải video:", err);
        if (!cancelled) {
          setVideoUrl(null);
          setLoadError(err instanceof Error ? err.message : "Không thể tải video");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [item, shouldLoad]);

  const triggerLoad = () => {
    if (item) setRequestedId(item.id);
  };

  return { videoUrl, loading, loadProgress, loadError, triggerLoad };
}

function VideoCardPlayer({
  item,
  onExpand,
}: {
  item: ThuyetMinhVideoItem;
  onExpand: (item: ThuyetMinhVideoItem) => void;
}) {
  const { videoUrl, loading, loadProgress, loadError, triggerLoad } = useResolvedVideoUrl(
    item,
    !item.is_chunked,
  );

  return (
    <div className="relative aspect-video w-full bg-black/90 overflow-hidden group/player">
      {loading ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-white/80">
          <Loader2 className="h-6 w-6 animate-spin" />
          {item.is_chunked && (
            <div className="w-full max-w-[200px] space-y-1 text-center">
              <div className="text-[11px]">Đang tải dữ liệu video ({loadProgress}%)...</div>
              <Progress value={loadProgress} className="h-1.5" />
            </div>
          )}
        </div>
      ) : videoUrl ? (
        <>
          <video
            src={videoUrl}
            controls
            autoPlay={Boolean(item.is_chunked)}
            preload="metadata"
            className="h-full w-full object-contain"
          />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            onClick={() => onExpand(item)}
            title="Mở xem lớn"
            className="absolute top-2 right-2 h-7 w-7 opacity-0 group-hover/player:opacity-100 transition-opacity bg-black/60 hover:bg-black/80 text-white border-0"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
        </>
      ) : item.is_chunked ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-4 text-center text-white/80">
          <FileVideo className="h-8 w-8 text-white/60" />
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-white">
              Video dung lượng lớn ({formatVideoFileSize(item.file_size)})
            </div>
            <div className="text-[11px] text-white/60">
              {loadError || "Đã chia nhỏ trên Supabase · Nhấn để nạp và phát"}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-7 gap-1 text-xs"
              onClick={triggerLoad}
            >
              <Play className="h-3 w-3" />
              Phát video
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 gap-1 text-xs text-white/80 hover:text-white hover:bg-white/10"
              onClick={() => onExpand(item)}
            >
              <Maximize2 className="h-3 w-3" />
              Xem lớn
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/60 text-xs">
          <FileVideo className="h-8 w-8 opacity-60" />
          <span>Không tìm thấy dữ liệu video</span>
        </div>
      )}
    </div>
  );
}

function ThuyetMinhBangAnhPage() {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [sort, setSort] = useState<SortConfig<VideoSortKey> | null>(null);

  // Create / Edit Dialog state
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ThuyetMinhVideoItem | null>(null);
  const [tieuDe, setTieuDe] = useState("");
  const [moTa, setMoTa] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadDetail, setUploadDetail] = useState<string>("");

  // Theater / Player modal state
  const [viewingItem, setViewingItem] = useState<ThuyetMinhVideoItem | null>(null);
  const {
    videoUrl: viewingVideoUrl,
    loading: viewingLoading,
    loadProgress: viewingProgress,
    loadError: viewingError,
  } = useResolvedVideoUrl(viewingItem, true);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<ThuyetMinhVideoItem | null>(null);

  const { data: loadResult } = useQuery({
    queryKey: ["thuyet_minh_bang_anh"],
    queryFn: () => loadThuyetMinhVideosAsync(),
  });
  const items = useMemo(() => loadResult?.items ?? [], [loadResult?.items]);
  const storageMode = loadResult?.mode ?? "server";

  // Clean up local file preview object URL
  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.tieu_de.toLowerCase().includes(q) ||
        item.mo_ta.toLowerCase().includes(q) ||
        item.file_name.toLowerCase().includes(q),
    );
  }, [items, search]);

  const sortedItems = useMemo(() => {
    const indexed = filteredItems.map((item, idx) => ({ ...item, _idx: idx + 1 }));
    return sortItems(indexed, sort, {
      stt: (item) => item._idx,
      tieu_de: (item) => item.tieu_de,
      file_name: (item) => item.file_name,
      file_size: (item) => item.file_size,
      created_at: (item) => item.created_at,
    });
  }, [filteredItems, sort]);

  const totalSize = useMemo(
    () => items.reduce((sum, item) => sum + (item.file_size || 0), 0),
    [items],
  );

  function openCreateDialog() {
    setEditingItem(null);
    setTieuDe("");
    setMoTa("");
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFormOpen(true);
  }

  function openEditDialog(item: ThuyetMinhVideoItem) {
    setEditingItem(item);
    setTieuDe(item.tieu_de);
    setMoTa(item.mo_ta);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFormOpen(true);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast.error("Vui lòng chọn đúng định dạng file video (MP4, WebM, MOV...)");
      e.target.value = "";
      return;
    }
    setSelectedFile(file);
    if (!tieuDe.trim()) {
      const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
      setTieuDe(nameWithoutExt);
    }
  }

  async function handleSubmit() {
    if (!tieuDe.trim()) {
      toast.error("Vui lòng nhập tiêu đề video");
      return;
    }
    if (!editingItem && !selectedFile) {
      toast.error("Vui lòng chọn file video từ máy");
      return;
    }

    setSaving(true);
    setUploadProgress(selectedFile ? 0 : null);
    setUploadDetail("");
    try {
      if (editingItem) {
        await updateThuyetMinhVideo(editingItem.id, {
          tieu_de: tieuDe,
          mo_ta: moTa,
          file: selectedFile,
          onProgress: (pct, detail) => {
            setUploadProgress(pct);
            if (detail) setUploadDetail(detail);
          },
        });
        toast.success("Đã cập nhật video thuyết minh bảng ảnh");
      } else if (selectedFile) {
        await createThuyetMinhVideo({
          tieu_de: tieuDe,
          mo_ta: moTa,
          file: selectedFile,
          onProgress: (pct, detail) => {
            setUploadProgress(pct);
            if (detail) setUploadDetail(detail);
          },
        });
        toast.success(
          storageMode === "supabase"
            ? "Đã upload và lưu video lên Supabase thành công"
            : "Đã lưu video thuyết minh bảng ảnh",
        );
      }
      qc.invalidateQueries({ queryKey: ["thuyet_minh_bang_anh"] });
      setFormOpen(false);
      setSelectedFile(null);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Không thể lưu video");
    } finally {
      setSaving(false);
      setUploadProgress(null);
      setUploadDetail("");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteThuyetMinhVideo(deleteTarget.id);
      toast.success(`Đã xoá "${deleteTarget.tieu_de}"`);
      if (viewingItem?.id === deleteTarget.id) {
        setViewingItem(null);
      }
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["thuyet_minh_bang_anh"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi khi xoá video");
    }
  }

  async function handleDownloadVideo(item: ThuyetMinhVideoItem) {
    const toastId = item.is_chunked
      ? toast.loading(`Đang tải dữ liệu "${item.tieu_de}" để lưu xuống...`)
      : undefined;
    try {
      const resolved = await resolveThuyetMinhDownloadUrl(item, {
        onProgress: (pct) => {
          if (toastId !== undefined) {
            toast.loading(`Đang chuẩn bị file tải xuống (${pct}%)...`, { id: toastId });
          }
        },
      });
      if (!resolved) {
        toast.error("Không tìm thấy dữ liệu video để tải xuống", { id: toastId });
        return;
      }
      const link = document.createElement("a");
      link.href = item.storage_mode === "server" ? `${resolved.url}?download=1` : resolved.url;
      link.download = item.file_name || `${item.tieu_de}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (toastId !== undefined) {
        toast.success("Đang tải video xuống thiết bị", { id: toastId });
      }
      if (resolved.isObjectUrl) {
        setTimeout(() => URL.revokeObjectURL(resolved.url), 60_000);
      }
    } catch {
      toast.error("Không thể tải xuống video", { id: toastId });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Video className="h-6 w-6 text-primary" />
            Thuyết minh bảng ảnh
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {storageMode === "supabase"
              ? "Lưu trữ và trình chiếu các video thuyết minh bảng ảnh đồng bộ trực tuyến trên Supabase"
              : storageMode === "server"
                ? "Lưu trữ và trình chiếu các video thuyết minh bảng ảnh trực tiếp trên máy chủ web"
                : "Lưu trữ và trình chiếu các video thuyết minh bảng ảnh cục bộ trên trình duyệt"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="gap-1.5 py-1.5 px-2.5 text-xs font-normal"
            title={loadResult?.storageDir || undefined}
          >
            <HardDrive className="h-3.5 w-3.5 text-primary" />
            {storageMode === "supabase"
              ? "Supabase Cloud"
              : storageMode === "server"
                ? "Máy chủ"
                : "Trình duyệt"}{" "}
            · {items.length} video · {formatVideoFileSize(totalSize)}
          </Badge>
          <Button size="sm" onClick={openCreateDialog} className="gap-1.5 text-xs">
            <Plus className="h-4 w-4" />
            Thêm video thuyết minh
          </Button>
        </div>
      </div>

      {/* Search & View Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm kiếm theo tiêu đề, mô tả, tên file..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-8 h-9 text-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
              aria-label="Xoá tìm kiếm"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs text-muted-foreground font-medium">
            Hiển thị <strong className="text-foreground">{sortedItems.length}</strong> /{" "}
            {items.length} video
          </span>
          <SortSelectControl options={VIDEO_SORT_OPTIONS} sort={sort} onChangeSort={setSort} />
          <div className="flex items-center rounded-lg border bg-muted p-1">
            <Button
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2.5 text-xs font-medium"
              onClick={() => setViewMode("grid")}
            >
              <LayoutGrid className="mr-1 h-3.5 w-3.5" />
              Lưới
            </Button>
            <Button
              variant={viewMode === "table" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2.5 text-xs font-medium"
              onClick={() => setViewMode("table")}
            >
              <List className="mr-1 h-3.5 w-3.5" />
              Bảng
            </Button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {sortedItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 rounded-full bg-primary/10 p-3 text-primary">
              <FileVideo className="h-8 w-8" />
            </div>
            <h3 className="text-base font-semibold">
              {search ? "Không tìm thấy video phù hợp" : "Chưa có video thuyết minh bảng ảnh nào"}
            </h3>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              {search
                ? "Thử tìm với từ khóa khác hoặc xoá bộ lọc tìm kiếm."
                : 'Nhấn "Thêm video thuyết minh" để tải lên video kèm tiêu đề và nội dung mô tả.'}
            </p>
            {!search && (
              <Button size="sm" onClick={openCreateDialog} className="mt-4 gap-1.5 text-xs">
                <Plus className="h-4 w-4" />
                Thêm video đầu tiên
              </Button>
            )}
          </CardContent>
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {sortedItems.map((item) => (
            <Card
              key={item.id}
              className="overflow-hidden border hover:border-primary/40 transition-all flex flex-col justify-between shadow-xs"
            >
              <div>
                <VideoCardPlayer item={item} onExpand={setViewingItem} />
                <CardHeader className="p-4 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle
                      className="text-base font-bold leading-snug line-clamp-2 cursor-pointer hover:text-primary"
                      onClick={() => setViewingItem(item)}
                    >
                      {item.tieu_de}
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-3 pt-0 space-y-2.5">
                  <p className="text-xs text-muted-foreground whitespace-pre-line line-clamp-3 min-h-[2.5rem]">
                    {item.mo_ta || "Chưa có mô tả chi tiết."}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Badge
                      variant="secondary"
                      className="text-[10px] font-normal max-w-[170px] truncate"
                    >
                      {item.file_name}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] font-normal">
                      {formatVideoFileSize(item.file_size)}
                    </Badge>
                    <span className="ml-auto">
                      {format(new Date(item.created_at), "dd/MM/yyyy", { locale: vi })}
                    </span>
                  </div>
                </CardContent>
              </div>

              <div className="flex items-center justify-between border-t bg-muted/20 px-3 py-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs gap-1 text-primary hover:text-primary"
                  onClick={() => setViewingItem(item)}
                >
                  <Play className="h-3.5 w-3.5" />
                  Trình chiếu
                </Button>
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    title="Tải xuống video"
                    onClick={() => handleDownloadVideo(item)}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-primary"
                    title="Chỉnh sửa"
                    onClick={() => openEditDialog(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    title="Xoá video"
                    onClick={() => setDeleteTarget(item)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  label="#"
                  sortKey="stt"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  align="center"
                  className="w-[50px]"
                />
                <SortableTableHead
                  label="Tiêu đề & Mô tả"
                  sortKey="tieu_de"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="File video"
                  sortKey="file_name"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[200px]"
                />
                <SortableTableHead
                  label="Dung lượng"
                  sortKey="file_size"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[100px]"
                />
                <SortableTableHead
                  label="Ngày lưu"
                  sortKey="created_at"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-[120px]"
                />
                <TableHead className="w-[160px] text-right font-bold">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-center text-xs text-muted-foreground font-medium">
                    {item._idx}
                  </TableCell>
                  <TableCell>
                    <div
                      className="font-semibold text-sm cursor-pointer hover:text-primary"
                      onClick={() => setViewingItem(item)}
                    >
                      {item.tieu_de}
                    </div>
                    {item.mo_ta && (
                      <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                        {item.mo_ta}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs font-mono truncate max-w-[200px]">
                    {item.file_name}
                  </TableCell>
                  <TableCell className="text-xs">{formatVideoFileSize(item.file_size)}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {format(new Date(item.created_at), "dd/MM/yyyy HH:mm", { locale: vi })}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-primary"
                        title="Trình chiếu video"
                        onClick={() => setViewingItem(item)}
                      >
                        <Play className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        title="Tải xuống"
                        onClick={() => handleDownloadVideo(item)}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                        title="Chỉnh sửa"
                        onClick={() => openEditDialog(item)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        title="Xoá"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="h-5 w-5 text-primary" />
              {editingItem ? "Chỉnh sửa video thuyết minh" : "Thêm video thuyết minh bảng ảnh"}
            </DialogTitle>
            <DialogDescription>
              {storageMode === "supabase"
                ? "Nhập tiêu đề, mô tả nội dung và chọn file video từ máy để tải lên Supabase Storage (tự động chia nhỏ nếu file lớn hơn 40 MB)."
                : storageMode === "server"
                  ? "Nhập tiêu đề, mô tả nội dung và chọn file video để tải thẳng lên máy chủ web."
                  : "Nhập tiêu đề, mô tả nội dung và chọn file video từ máy tính để lưu cục bộ."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="tm-tieu-de">
                Tiêu đề <span className="text-destructive">*</span>
              </Label>
              <Input
                id="tm-tieu-de"
                placeholder="VD: Thuyết minh bảng ảnh Truyền thống đơn vị..."
                value={tieuDe}
                onChange={(e) => setTieuDe(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tm-mo-ta">Mô tả</Label>
              <Textarea
                id="tm-mo-ta"
                rows={4}
                placeholder="Nhập nội dung mô tả, ghi chú hoặc lời thuyết minh tóm tắt..."
                value={moTa}
                onChange={(e) => setMoTa(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>
                File video {!editingItem && <span className="text-destructive">*</span>}
              </Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-lg border-2 border-dashed border-muted-foreground/25 hover:border-primary/50 bg-muted/20 p-4 text-center transition-colors"
              >
                <Upload className="mx-auto h-6 w-6 text-muted-foreground mb-1.5" />
                {selectedFile ? (
                  <div className="text-xs">
                    <p className="font-semibold text-foreground">{selectedFile.name}</p>
                    <p className="text-muted-foreground mt-0.5">
                      {formatVideoFileSize(selectedFile.size)} · Nhấn để đổi video khác
                    </p>
                  </div>
                ) : editingItem ? (
                  <div className="text-xs">
                    <p className="font-medium text-foreground">
                      Video hiện tại: {editingItem.file_name} (
                      {formatVideoFileSize(editingItem.file_size)})
                    </p>
                    <p className="text-muted-foreground mt-0.5">
                      Nhấn vào đây nếu muốn thay thế bằng file video mới
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">Nhấn để chọn file video từ máy</p>
                    <p className="mt-0.5">
                      Hỗ trợ MP4, WebM, MOV, AVI (tự động chia nhỏ nếu &gt; 40 MB)
                    </p>
                  </div>
                )}
              </div>

              {selectedFile && selectedFile.size > CHUNKED_THRESHOLD_BYTES && (
                <div
                  className={
                    selectedFile.size > LARGE_VIDEO_WARNING_BYTES
                      ? "rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
                      : "rounded-md border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-800 dark:text-blue-200"
                  }
                >
                  {selectedFile.size > LARGE_VIDEO_WARNING_BYTES
                    ? "Video dung lượng rất lớn (> 300 MB): hệ thống vẫn tự động chia nhỏ thành nhiều phần để tải lên, nhưng trình duyệt di động có thể tải chậm và tốn nhiều dung lượng Supabase (gói Free tối đa 1 GB). Khuyên dùng MP4 đã nén dưới 150 MB."
                    : "File lớn hơn 40 MB: hệ thống sẽ tự động chia thành các phần 10 MB để tải lên Supabase Storage ổn định và không bị giới hạn 50 MB/file."}
                </div>
              )}

              {previewUrl && (
                <div className="overflow-hidden rounded-md border bg-black aspect-video mt-2">
                  <video src={previewUrl} controls className="h-full w-full object-contain" />
                </div>
              )}

              {saving && uploadProgress !== null && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="truncate">
                      {uploadDetail || "Đang tải video lên Supabase..."}
                    </span>
                    <span className="font-medium text-foreground shrink-0">{uploadProgress}%</span>
                  </div>
                  <Progress value={uploadProgress} />
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Huỷ
            </Button>
            <Button onClick={handleSubmit} disabled={saving} className="gap-1.5">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingItem ? "Lưu thay đổi" : "Lưu video"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Theater / View Dialog */}
      <Dialog open={!!viewingItem} onOpenChange={(open) => !open && setViewingItem(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto p-0">
          {viewingItem && (
            <>
              <div className="bg-black aspect-video w-full">
                {viewingLoading ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-white">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    {viewingItem.is_chunked && (
                      <div className="w-full max-w-xs space-y-1.5 text-center">
                        <div className="text-xs text-white/80">
                          Đang tải dữ liệu video lớn ({viewingProgress}%)...
                        </div>
                        <Progress value={viewingProgress} className="h-1.5" />
                      </div>
                    )}
                  </div>
                ) : viewingVideoUrl ? (
                  <video
                    src={viewingVideoUrl}
                    controls
                    autoPlay
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center text-white/70 text-sm">
                    <span>Không thể tải video</span>
                    {viewingError && <span className="text-xs text-white/50">{viewingError}</span>}
                  </div>
                )}
              </div>
              <div className="p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold text-foreground">{viewingItem.tieu_de}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{viewingItem.file_name}</span>
                      <span>·</span>
                      <span>{formatVideoFileSize(viewingItem.file_size)}</span>
                      <span>·</span>
                      <span>
                        {format(new Date(viewingItem.created_at), "dd/MM/yyyy HH:mm", {
                          locale: vi,
                        })}
                      </span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs"
                    onClick={() => handleDownloadVideo(viewingItem)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải video
                  </Button>
                </div>
                {viewingItem.mo_ta && (
                  <div className="rounded-md bg-muted/40 p-3 text-sm text-foreground whitespace-pre-line leading-relaxed">
                    {viewingItem.mo_ta}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá video thuyết minh?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc muốn xoá video &ldquo;{deleteTarget?.tieu_de}&rdquo;? Dữ liệu video trên{" "}
              {storageMode === "supabase" ? "Supabase Storage" : "hệ thống"} sẽ bị xoá và không thể
              hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Xoá video
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
