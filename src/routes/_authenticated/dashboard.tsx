import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  BookOpen,
  Package,
  ArrowLeftRight,
  Activity,
  Newspaper,
  Radio,
  Database,
  Loader2,
  Download,
  Upload,
  HardDriveDownload,
  FileSpreadsheet,
  FileCode,
  ShieldCheck,
  Calendar,
  Clock,
  Users,
  CheckCircle2,
  ArrowUpRight,
  Filter,
  BarChart3,
  BookMarked,
  Send,
} from "lucide-react";
import { useState, useRef, useMemo } from "react";
import { seedSampleData } from "@/lib/seedData";
import {
  fetchSystemData,
  exportBackupToExcel,
  exportBackupToJSON,
  restoreSystemBackup,
} from "@/lib/backup";
import { toast } from "sonner";
import { startOfWeek, endOfWeek, startOfMonth, endOfMonth, getWeekOfMonth, format } from "date-fns";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

type Timeframe = "all" | "week" | "month";

interface DashboardMuonTraRow {
  id: string;
  ho_ten: string;
  ten_sach: string;
  thoi_gian_muon?: string | null;
  thoi_gian_tra?: string | null;
}

interface DashboardHoatDongRow {
  id: string;
  noi_dung: string;
  thoi_gian?: string | null;
  quan_so?: number | null;
  ket_qua?: string | null;
}

interface DashboardCapPhatBaoRow {
  id: string;
  ngay_dang_ky?: string | null;
}

interface DashboardPhatThanhRow {
  id: string;
  tuan: number;
  thang: number;
  nam: number;
  created_at?: string | null;
}

function getCurrentPhatThanhPeriod(now: Date = new Date()) {
  return {
    tuan: Math.min(5, Math.max(1, getWeekOfMonth(now, { weekStartsOn: 1 }))),
    thang: now.getMonth() + 1,
    nam: now.getFullYear(),
  };
}

function parseDateForLocalTimeframe(dateStr: string): Date | null {
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  // Date-only YYYY-MM-DD (avoid UTC midnight shifting the calendar day across timezones)
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, day] = trimmed.split("-").map(Number);
    return new Date(y, m - 1, day, 12, 0, 0, 0);
  }

  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function isDateInTimeframe(
  dateStr: string | null | undefined,
  timeframe: Timeframe,
  now: Date = new Date(),
): boolean {
  if (timeframe === "all") return true;
  if (!dateStr) return false;

  try {
    const d = parseDateForLocalTimeframe(dateStr);
    if (!d) return false;

    if (timeframe === "week") {
      const s = startOfWeek(now, { weekStartsOn: 1 });
      const e = endOfWeek(now, { weekStartsOn: 1 });
      s.setHours(0, 0, 0, 0);
      e.setHours(23, 59, 59, 999);
      return d >= s && d <= e;
    }

    if (timeframe === "month") {
      const s = startOfMonth(now);
      const e = endOfMonth(now);
      s.setHours(0, 0, 0, 0);
      e.setHours(23, 59, 59, 999);
      return d >= s && d <= e;
    }
  } catch {
    return false;
  }
  return false;
}

function formatDateVN(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const clean = dateStr.slice(0, 10);
    const [y, m, d] = clean.split("-");
    if (y && m && d) return `${d}/${m}/${y}`;
    return dateStr;
  } catch {
    return dateStr || "—";
  }
}

function Dashboard() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [timeframe, setTimeframe] = useState<Timeframe>("week");
  const [seeding, setSeeding] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const restoreFileRef = useRef<HTMLInputElement>(null);

  const now = useMemo(() => new Date(), []);

  // Compute label for timeframe
  const timeframeLabel = useMemo(() => {
    if (timeframe === "week") {
      const s = startOfWeek(now, { weekStartsOn: 1 });
      const e = endOfWeek(now, { weekStartsOn: 1 });
      return `Tuần này (${format(s, "dd/MM")} - ${format(e, "dd/MM/yyyy")})`;
    }
    if (timeframe === "month") {
      return `Tháng này (Tháng ${format(now, "MM/yyyy")})`;
    }
    return "Tất cả thời gian";
  }, [timeframe, now]);

  // Fetch full system tables for analytical dashboard calculation
  const { data: systemData, isLoading } = useQuery({
    queryKey: ["dashboard-analytical-data"],
    queryFn: async () => {
      const [booksRes, vatTuRes, muonTraRes, hoatDongRes, baoRes, capPhatRes, phatThanhRes] =
        await Promise.all([
          db.from("books").select("*"),
          db.from("vat_tu").select("*"),
          db.from("muon_tra").select("*").order("stt", { ascending: false }),
          db.from("hoat_dong").select("*").order("stt", { ascending: false }),
          db.from("bao").select("*"),
          db.from("cap_phat_bao").select("*").order("ngay_dang_ky", { ascending: false }),
          db.from("phat_thanh").select("*").order("created_at", { ascending: false }),
        ]);

      return {
        books: booksRes.data || [],
        vatTu: vatTuRes.data || [],
        muonTra: (muonTraRes.data || []) as unknown as DashboardMuonTraRow[],
        hoatDong: (hoatDongRes.data || []) as unknown as DashboardHoatDongRow[],
        bao: baoRes.data || [],
        capPhatBao: (capPhatRes.data || []) as unknown as DashboardCapPhatBaoRow[],
        phatThanh: (phatThanhRes.data || []) as unknown as DashboardPhatThanhRow[],
      };
    },
  });

  const currentPhatThanhPeriod = useMemo(() => getCurrentPhatThanhPeriod(now), [now]);

  // Filtered rows for current timeframe
  const filteredMuonTra = useMemo(() => {
    if (!systemData) return [];
    return systemData.muonTra.filter(
      (r) =>
        isDateInTimeframe(r.thoi_gian_muon, timeframe, now) ||
        isDateInTimeframe(r.thoi_gian_tra, timeframe, now),
    );
  }, [systemData, timeframe, now]);

  const filteredHoatDong = useMemo(() => {
    if (!systemData) return [];
    return systemData.hoatDong.filter((r) => isDateInTimeframe(r.thoi_gian, timeframe, now));
  }, [systemData, timeframe, now]);

  const filteredCapPhatBao = useMemo(() => {
    if (!systemData) return [];
    return systemData.capPhatBao.filter((r) => isDateInTimeframe(r.ngay_dang_ky, timeframe, now));
  }, [systemData, timeframe, now]);

  const filteredPhatThanh = useMemo(() => {
    if (!systemData) return [];
    if (timeframe === "all") return systemData.phatThanh;
    if (timeframe === "month") {
      return systemData.phatThanh.filter(
        (r) =>
          Number(r.thang) === currentPhatThanhPeriod.thang &&
          Number(r.nam) === currentPhatThanhPeriod.nam,
      );
    }
    return systemData.phatThanh.filter(
      (r) =>
        Number(r.tuan) === currentPhatThanhPeriod.tuan &&
        Number(r.thang) === currentPhatThanhPeriod.thang &&
        Number(r.nam) === currentPhatThanhPeriod.nam,
    );
  }, [systemData, timeframe, currentPhatThanhPeriod]);

  // Key metrics
  const metrics = useMemo(() => {
    const totalBorrows = filteredMuonTra.length;
    const borrowingCount = filteredMuonTra.filter((r) => !r.thoi_gian_tra).length;
    const returnedCount = filteredMuonTra.filter((r) => !!r.thoi_gian_tra).length;

    const activityCount = filteredHoatDong.length;
    const totalParticipants = filteredHoatDong.reduce((acc, r) => acc + (r.quan_so || 0), 0);

    const capPhatBaoCount = filteredCapPhatBao.length;
    const phatThanhCount = filteredPhatThanh.length;

    const booksCount = systemData?.books.length || 0;
    const vatTuCount = systemData?.vatTu.length || 0;

    return {
      totalBorrows,
      borrowingCount,
      returnedCount,
      activityCount,
      totalParticipants,
      capPhatBaoCount,
      phatThanhCount,
      booksCount,
      vatTuCount,
    };
  }, [filteredMuonTra, filteredHoatDong, filteredCapPhatBao, filteredPhatThanh, systemData]);

  async function handleImportSeed() {
    setSeeding(true);
    try {
      await seedSampleData();
      toast.success("Import dữ liệu mẫu thành công cho tất cả các mục!");
      qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không thể import dữ liệu mẫu");
    } finally {
      setSeeding(false);
    }
  }

  async function handleExportExcelBackup() {
    setBackingUp(true);
    try {
      const dataToBackup = await fetchSystemData();
      exportBackupToExcel(dataToBackup);
      toast.success("Đã xuất bản sao lưu Excel (nhiều sheet) thành công!");
    } catch (err: any) {
      toast.error("Lỗi khi sao lưu dữ liệu: " + (err.message || "Không xác định"));
    } finally {
      setBackingUp(false);
    }
  }

  async function handleExportJSONBackup() {
    setBackingUp(true);
    try {
      const dataToBackup = await fetchSystemData();
      exportBackupToJSON(dataToBackup);
      toast.success("Đã xuất file sao lưu JSON thành công!");
    } catch (err: any) {
      toast.error("Lỗi khi sao lưu dữ liệu: " + (err.message || "Không xác định"));
    } finally {
      setBackingUp(false);
    }
  }

  async function handleRestoreFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setRestoring(true);
    try {
      const text = await file.text();
      const backupObj = JSON.parse(text);
      const { restoredCount } = await restoreSystemBackup(backupObj);
      toast.success(`Đã phục hồi thành công ${restoredCount} bản ghi từ file sao lưu!`);
      qc.invalidateQueries();
      setDialogOpen(false);
    } catch (err: any) {
      toast.error(
        "Không thể phục hồi dữ liệu: " + (err.message || "File không đúng định dạng JSON backup"),
      );
    } finally {
      setRestoring(false);
      if (restoreFileRef.current) restoreFileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Tổng quan hệ thống</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Báo cáo thống kê & hoạt động Phòng Hồ Chí Minh
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Timeframe Selector Buttons */}
          <div className="flex flex-wrap items-center rounded-lg border bg-muted p-1 shadow-sm">
            <Button
              variant={timeframe === "week" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 px-3 text-xs font-semibold"
              onClick={() => setTimeframe("week")}
            >
              <Calendar className="mr-1.5 h-3.5 w-3.5 text-primary" />
              Tuần này
            </Button>
            <Button
              variant={timeframe === "month" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 px-3 text-xs font-semibold"
              onClick={() => setTimeframe("month")}
            >
              <BarChart3 className="mr-1.5 h-3.5 w-3.5 text-primary" />
              Tháng này
            </Button>
            <Button
              variant={timeframe === "all" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 px-3 text-xs font-semibold"
              onClick={() => setTimeframe("all")}
            >
              <Filter className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
              Tất cả
            </Button>
          </div>

          {/* System Backup */}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button
                variant="default"
                className="shadow-sm bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                <HardDriveDownload className="mr-2 h-4 w-4" />
                Backup
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  Sao lưu & Phục hồi Hệ thống
                </DialogTitle>
                <DialogDescription>
                  Xuất dữ liệu toàn bộ các danh mục quản lý của Phòng Hồ Chí Minh hoặc phục hồi từ
                  bản sao lưu.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 my-2">
                <div className="p-3 border rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900 space-y-2">
                  <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    1. Sao lưu ra Excel (Nhiều Sheet)
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Xuất file Excel chứa đầy đủ dữ liệu các bảng quản lý.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportExcelBackup}
                    disabled={backingUp}
                    className="w-full text-xs bg-background border-emerald-600/30 text-emerald-700 hover:bg-emerald-100/50"
                  >
                    {backingUp ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-3.5 w-3.5" />
                    )}
                    Tải về file Excel (.xlsx)
                  </Button>
                </div>

                <div className="p-3 border rounded-lg bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900 space-y-2">
                  <div className="text-xs font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                    <FileCode className="h-4 w-4 text-blue-600" />
                    2. Sao lưu dạng cấu trúc JSON
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tải file cấu trúc dữ liệu thô (.json) dùng để phục hồi nguyên trạng lại hệ
                    thống.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportJSONBackup}
                    disabled={backingUp}
                    className="w-full text-xs bg-background border-blue-600/30 text-blue-700 hover:bg-blue-100/50"
                  >
                    {backingUp ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-3.5 w-3.5" />
                    )}
                    Tải về file JSON (.json)
                  </Button>
                </div>

                <div className="p-3 border rounded-lg bg-muted/40 space-y-2">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Upload className="h-4 w-4 text-primary" />
                    3. Phục hồi dữ liệu từ file Backup JSON
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tải lên file JSON bản sao lưu đã xuất trước đó để phục hồi lại dữ liệu.
                  </p>
                  <input
                    ref={restoreFileRef}
                    type="file"
                    accept=".json"
                    onChange={handleRestoreFileChange}
                    className="hidden"
                    id="restore-json-input"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => restoreFileRef.current?.click()}
                    disabled={restoring}
                    className="w-full text-xs"
                  >
                    {restoring ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="mr-2 h-3.5 w-3.5" />
                    )}
                    Chọn file JSON để phục hồi
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Button
            onClick={handleImportSeed}
            disabled={seeding}
            variant="outline"
            className="shadow-sm"
          >
            {seeding ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Đang import...
              </>
            ) : (
              <>
                <Database className="mr-2 h-4 w-4 text-primary" />
                Dữ liệu mẫu
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Timeframe Notice Banner */}
      <div className="flex items-center justify-between p-3 rounded-lg border bg-card/60 backdrop-blur shadow-sm">
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="bg-primary/10 text-primary border-primary/20 font-semibold"
          >
            {timeframe === "week" ? "Tuần này" : timeframe === "month" ? "Tháng này" : "Tất cả"}
          </Badge>
          <span className="text-sm font-semibold text-foreground">{timeframeLabel}</span>
        </div>
        <div className="text-xs text-muted-foreground">
          Đang xem số liệu thống kê thời gian thực
        </div>
      </div>

      {/* Dynamic Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Mượn trả sách */}
        <Card
          role="button"
          tabIndex={0}
          onClick={() =>
            navigate({
              to: "/muon-tra",
              search: (timeframe !== "all" ? { time: timeframe } : {}) as never,
            })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              navigate({
                to: "/muon-tra",
                search: (timeframe !== "all" ? { time: timeframe } : {}) as never,
              });
            }
          }}
          className="bg-gradient-to-br from-blue-500/10 via-background to-background border-blue-500/20 shadow-sm transition hover:border-blue-500/50 hover:shadow-md cursor-pointer group"
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
              Lượt mượn sách
            </CardTitle>
            <div className="flex items-center gap-1">
              <ArrowLeftRight className="h-5 w-5 text-blue-600" />
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-blue-900 dark:text-blue-300">
              {isLoading ? "…" : metrics.totalBorrows}
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate({
                    to: "/muon-tra",
                    search: {
                      status: "borrowing",
                      ...(timeframe !== "all" ? { time: timeframe } : {}),
                    } as never,
                  });
                }}
                className="cursor-pointer"
                title="Xem danh sách đang mượn"
              >
                <Badge
                  variant="secondary"
                  className="bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 font-semibold transition-colors"
                >
                  {metrics.borrowingCount} đang mượn
                </Badge>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate({
                    to: "/muon-tra",
                    search: {
                      status: "returned",
                      ...(timeframe !== "all" ? { time: timeframe } : {}),
                    } as never,
                  });
                }}
                className="cursor-pointer"
                title="Xem danh sách đã trả"
              >
                <Badge
                  variant="secondary"
                  className="bg-green-500/10 text-green-700 hover:bg-green-500/20 font-semibold transition-colors"
                >
                  {metrics.returnedCount} đã trả
                </Badge>
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Hoạt động phòng */}
        <Link
          to="/hoat-dong"
          search={(timeframe !== "all" ? { time: timeframe } : {}) as never}
          className="block"
        >
          <Card className="h-full bg-gradient-to-br from-emerald-500/10 via-background to-background border-emerald-500/20 shadow-sm transition hover:border-emerald-500/50 hover:shadow-md cursor-pointer group">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                Hoạt động phòng
              </CardTitle>
              <div className="flex items-center gap-1">
                <Activity className="h-5 w-5 text-emerald-600" />
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold text-emerald-900 dark:text-emerald-300">
                {isLoading ? "…" : metrics.activityCount}
              </div>
              <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-2 font-semibold flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                <span>{metrics.totalParticipants} lượt cán bộ, chiến sĩ</span>
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* Card 3: Cấp phát báo */}
        <Link
          to="/cap-phat-bao"
          search={(timeframe !== "all" ? { time: timeframe } : {}) as never}
          className="block"
        >
          <Card className="h-full bg-gradient-to-br from-purple-500/10 via-background to-background border-purple-500/20 shadow-sm transition hover:border-purple-500/50 hover:shadow-md cursor-pointer group">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider group-hover:text-purple-700 dark:group-hover:text-purple-400 transition-colors">
                Cấp phát báo chí
              </CardTitle>
              <div className="flex items-center gap-1">
                <Send className="h-5 w-5 text-purple-600" />
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold text-purple-900 dark:text-purple-300">
                {isLoading ? "…" : metrics.capPhatBaoCount}
              </div>
              <p className="text-xs text-muted-foreground mt-2">Lượt cấp phát báo chí cho đơn vị</p>
            </CardContent>
          </Card>
        </Link>

        {/* Card 4: Phát thanh nội bộ */}
        <Link
          to="/phat-thanh"
          search={(timeframe !== "all" ? { time: timeframe } : {}) as never}
          className="block"
        >
          <Card className="h-full bg-gradient-to-br from-amber-500/10 via-background to-background border-amber-500/20 shadow-sm transition hover:border-amber-500/50 hover:shadow-md cursor-pointer group">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                Bản tin phát thanh
              </CardTitle>
              <div className="flex items-center gap-1">
                <Radio className="h-5 w-5 text-amber-600" />
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold text-amber-900 dark:text-amber-300">
                {isLoading ? "…" : metrics.phatThanhCount}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {timeframe === "week"
                  ? `Tuần ${currentPhatThanhPeriod.tuan}, Tháng ${currentPhatThanhPeriod.thang}/${currentPhatThanhPeriod.nam}`
                  : timeframe === "month"
                    ? `Tháng ${currentPhatThanhPeriod.thang}/${currentPhatThanhPeriod.nam}`
                    : "File âm thanh phát thanh đã lưu"}
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Main Detailed Statistics Sections */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Left Column: Hoạt động phòng trong timeframe */}
        <Card className="shadow-sm border flex flex-col justify-between">
          <CardHeader className="pb-3 bg-muted/40 border-b flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                <span>
                  Hoạt động phòng trong{" "}
                  {timeframe === "week" ? "tuần" : timeframe === "month" ? "tháng" : "kỳ"}
                </span>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Các sự kiện chính trị, sinh hoạt chuyên đề
              </p>
            </div>
            <Link to="/hoat-dong">
              <Button size="sm" variant="ghost" className="h-7 text-xs text-primary font-semibold">
                Xem tất cả <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="pt-4 flex-1">
            {filteredHoatDong.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
                Chưa ghi nhận hoạt động nào trong {timeframeLabel.toLowerCase()}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredHoatDong.slice(0, 4).map((h) => (
                  <Link
                    key={h.id}
                    to="/hoat-dong"
                    search={(timeframe !== "all" ? { time: timeframe } : {}) as never}
                    className="block p-3 rounded-lg border bg-card hover:bg-muted/30 hover:border-emerald-500/40 transition-colors flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-foreground line-clamp-1">
                        {h.noi_dung}
                      </span>
                      {h.quan_so && (
                        <Badge
                          variant="outline"
                          className="text-[11px] bg-blue-500/10 text-blue-700 border-blue-200 shrink-0 font-semibold"
                        >
                          <Users className="mr-1 h-3 w-3" />
                          {h.quan_so} người
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5 font-mono">
                        <Clock className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{formatDateVN(h.thoi_gian)}</span>
                      </div>
                      {h.ket_qua && (
                        <span className="text-emerald-700 font-semibold truncate max-w-[180px]">
                          {h.ket_qua}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Nhật ký mượn trả sách trong timeframe */}
        <Card className="shadow-sm border flex flex-col justify-between">
          <CardHeader className="pb-3 bg-muted/40 border-b flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-blue-600" />
                <span>
                  Nhật ký mượn trả trong{" "}
                  {timeframe === "week" ? "tuần" : timeframe === "month" ? "tháng" : "kỳ"}
                </span>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Cán bộ chiến sĩ mượn đọc sách báo
              </p>
            </div>
            <Link to="/muon-tra">
              <Button size="sm" variant="ghost" className="h-7 text-xs text-primary font-semibold">
                Xem tất cả <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="pt-4 flex-1">
            {filteredMuonTra.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
                Chưa có lượt mượn trả sách nào trong {timeframeLabel.toLowerCase()}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredMuonTra.slice(0, 4).map((m) => (
                  <Link
                    key={m.id}
                    to="/muon-tra"
                    search={(timeframe !== "all" ? { time: timeframe } : {}) as never}
                    className="p-3 rounded-lg border bg-card hover:bg-muted/30 hover:border-blue-500/40 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-semibold text-sm truncate text-foreground">
                        {m.ho_ten}
                      </div>
                      <div className="text-xs text-muted-foreground truncate font-medium">
                        Sách: <span className="text-foreground">{m.ten_sach}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        Mượn: {formatDateVN(m.thoi_gian_muon)}
                        {m.thoi_gian_tra && ` • Trả: ${formatDateVN(m.thoi_gian_tra)}`}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {m.thoi_gian_tra ? (
                        <Badge
                          variant="secondary"
                          className="bg-green-500/10 text-green-700 font-semibold"
                        >
                          Đã trả
                        </Badge>
                      ) : (
                        <Badge
                          variant="secondary"
                          className="bg-orange-500/10 text-orange-700 font-semibold"
                        >
                          Đang mượn
                        </Badge>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Access Modules Grid */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">
          Danh mục quản lý chính
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link to="/sach">
            <Card className="transition hover:border-primary hover:shadow-md cursor-pointer group">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors">
                  Đăng ký Sách
                </CardTitle>
                <BookOpen className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics.booksCount}</div>
                <p className="text-xs text-muted-foreground mt-1">Đầu sách trong thư viện</p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/vat-tu">
            <Card className="transition hover:border-primary hover:shadow-md cursor-pointer group">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors">
                  Quản lý Vật tư
                </CardTitle>
                <Package className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics.vatTuCount}</div>
                <p className="text-xs text-muted-foreground mt-1">Trang thiết bị & vật tư</p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/muon-tra">
            <Card className="transition hover:border-primary hover:shadow-md cursor-pointer group">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors">
                  Sổ Mượn Trả
                </CardTitle>
                <ArrowLeftRight className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{systemData?.muonTra.length || 0}</div>
                <p className="text-xs text-muted-foreground mt-1">Tổng lượt mượn trả sách</p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/hoat-dong">
            <Card className="transition hover:border-primary hover:shadow-md cursor-pointer group">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors">
                  Hoạt động phòng
                </CardTitle>
                <Activity className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{systemData?.hoatDong.length || 0}</div>
                <p className="text-xs text-muted-foreground mt-1">Nhật ký hoạt động ghi nhận</p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/bao">
            <Card className="transition hover:border-primary hover:shadow-md cursor-pointer group">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors">
                  Báo & Cấp phát báo
                </CardTitle>
                <Newspaper className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{systemData?.bao.length || 0}</div>
                <p className="text-xs text-muted-foreground mt-1">Đầu báo & tạp chí theo dõi</p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/phat-thanh">
            <Card className="transition hover:border-primary hover:shadow-md cursor-pointer group">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors">
                  Phát thanh nội bộ
                </CardTitle>
                <Radio className="h-5 w-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{systemData?.phatThanh.length || 0}</div>
                <p className="text-xs text-muted-foreground mt-1">File bản tin phát thanh</p>
              </CardContent>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
