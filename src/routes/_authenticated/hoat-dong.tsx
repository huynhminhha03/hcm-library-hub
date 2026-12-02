import { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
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
  FileDown,
  Search,
  X,
  RotateCcw,
  Clock,
  Users,
  Activity,
  List,
  LayoutGrid,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import { exportToExcel, parseExcelDate } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { ExcelHoatDongDialog } from "@/components/excel-hoat-dong-dialog";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";
import { createFileRoute, useSearch } from "@tanstack/react-router";
import { format, startOfWeek, endOfWeek, isWithinInterval, parseISO } from "date-fns";

export const Route = createFileRoute("/_authenticated/hoat-dong")({ component: HDPage });

type H = {
  id: string;
  stt: number;
  thoi_gian: string;
  thoi_gian_ket_thuc?: string | null;
  noi_dung: string;
  quan_so: number | null;
  ket_qua: string | null;
};

function parseDateTimeToMs(
  dateStr: string | null | undefined,
  defaultTime = "08:00",
  baseDate?: string,
): number | null {
  if (!dateStr) return null;
  let str = dateStr.trim();
  if (!str) return null;

  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(str)) {
    if (baseDate) {
      str = `${baseDate}T${str}`;
    } else {
      return null;
    }
  }

  if (!str.includes("T") && !str.includes(":") && !str.includes(" ")) {
    str = `${str}T${defaultTime}:00`;
  } else if (str.includes(" ") && !str.includes("T")) {
    str = str.replace(" ", "T");
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d.getTime();
}

function getActivityTimeRange(
  startStr: string | null | undefined,
  endStr: string | null | undefined,
) {
  const sMs = parseDateTimeToMs(startStr, "08:00");
  if (sMs === null) return null;

  const baseDate = startStr ? startStr.slice(0, 10) : undefined;
  let eMs = parseDateTimeToMs(endStr, "11:30", baseDate);
  if (eMs === null || eMs < sMs) {
    eMs = sMs;
  }
  return { sMs, eMs };
}

function checkOverlap(s1: number, e1: number, s2: number, e2: number): boolean {
  const actualE1 = Math.max(s1, e1);
  const actualE2 = Math.max(s2, e2);

  if (s1 === actualE1 && s2 === actualE2) {
    return s1 === s2;
  }
  if (s1 === actualE1) {
    return s2 <= s1 && s1 < actualE2;
  }
  if (s2 === actualE2) {
    return s1 <= s2 && s2 < actualE1;
  }
  return s1 < actualE2 && s2 < actualE1;
}

function formatTimeRangeVN(
  startStr: string | null | undefined,
  endStr: string | null | undefined,
): string {
  if (!startStr) return "—";
  try {
    const normStart =
      startStr.includes("T") || startStr.includes(":") || startStr.includes(" ")
        ? startStr
        : `${startStr}T08:00:00`;
    const dStart = new Date(normStart);
    if (isNaN(dStart.getTime())) return startStr;

    const startH = String(dStart.getHours()).padStart(2, "0");
    const startM = String(dStart.getMinutes()).padStart(2, "0");
    const startDay = String(dStart.getDate()).padStart(2, "0");
    const startMonth = String(dStart.getMonth() + 1).padStart(2, "0");
    const startYear = dStart.getFullYear();

    if (!endStr) {
      return `${startH}:${startM} - ${startDay}/${startMonth}/${startYear}`;
    }

    const normEnd =
      endStr.includes("T") || endStr.includes(":") || endStr.includes(" ")
        ? endStr
        : `${endStr}T11:30:00`;
    const dEnd = new Date(normEnd);
    if (isNaN(dEnd.getTime()))
      return `${startH}:${startM} - ${startDay}/${startMonth}/${startYear}`;

    const endH = String(dEnd.getHours()).padStart(2, "0");
    const endM = String(dEnd.getMinutes()).padStart(2, "0");

    return `${startH}:${startM} đến ${endH}:${endM} (${startDay}/${startMonth}/${startYear})`;
  } catch {
    return startStr || "—";
  }
}

type HoatDongSortKey = "stt" | "thoi_gian" | "noi_dung" | "quan_so" | "ket_qua";

const HOAT_DONG_SORT_OPTIONS: SortOption<HoatDongSortKey>[] = [
  { key: "stt", label: "STT" },
  { key: "thoi_gian", label: "Thời gian diễn ra" },
  { key: "noi_dung", label: "Nội dung hoạt động" },
  { key: "quan_so", label: "Quân số" },
  { key: "ket_qua", label: "Kết quả" },
];

function HDPage() {
  const qc = useQueryClient();
  const routeSearch = useSearch({ strict: false }) as { time?: string };
  const [open, setOpen] = useState(false);
  const [openExcelDialog, setOpenExcelDialog] = useState(false);
  const [editing, setEditing] = useState<Partial<H> | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");

  // Form Date & Time state (single date + start time + end time)
  const [formDate, setFormDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("11:30");

  // Filter states
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timeFilter, setTimeFilter] = useState<"all" | "day" | "week" | "month">(() =>
    routeSearch?.time === "day" || routeSearch?.time === "week" || routeSearch?.time === "month"
      ? routeSearch.time
      : "all",
  );
  const [sort, setSort] = useState<SortConfig<HoatDongSortKey> | null>(null);

  useEffect(() => {
    if (
      routeSearch?.time === "day" ||
      routeSearch?.time === "week" ||
      routeSearch?.time === "month"
    ) {
      setTimeFilter(routeSearch.time);
    }
  }, [routeSearch?.time]);

  const { data: rows = [] } = useQuery({
    queryKey: ["hoat_dong"],
    queryFn: async () => {
      const { data, error } = await db.from("hoat_dong").select("*").order("stt");
      if (error) throw error;
      return (data as H[]) || [];
    },
  });

  const filteredRows = useMemo(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const todayMonthStr = format(new Date(), "yyyy-MM");
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchContent = r.noi_dung.toLowerCase().includes(q);
        const matchResult = (r.ket_qua || "").toLowerCase().includes(q);
        const matchStt = String(r.stt).includes(q);
        if (!matchContent && !matchResult && !matchStt) return false;
      }

      const rDateStr = r.thoi_gian.slice(0, 10);

      // Custom date range inputs override quick timeFilter
      if (startDate && rDateStr < startDate) return false;
      if (endDate && rDateStr > endDate) return false;

      // Time Quick Filter: day, week, month, all
      if (!startDate && !endDate && timeFilter !== "all") {
        if (timeFilter === "day") {
          if (rDateStr !== todayStr) return false;
        } else if (timeFilter === "month") {
          if (rDateStr.slice(0, 7) !== todayMonthStr) return false;
        } else if (timeFilter === "week") {
          try {
            const rDateObj = parseISO(rDateStr);
            if (!isWithinInterval(rDateObj, { start: weekStart, end: weekEnd })) {
              return false;
            }
          } catch {
            return false;
          }
        }
      }

      return true;
    });
  }, [rows, search, startDate, endDate, timeFilter]);

  const sortedRows = useMemo(
    () =>
      sortItems(filteredRows, sort, {
        stt: (r) => r.stt,
        thoi_gian: (r) => r.thoi_gian,
        noi_dung: (r) => r.noi_dung,
        quan_so: (r) => r.quan_so,
        ket_qua: (r) => r.ket_qua,
      }),
    [filteredRows, sort],
  );

  // Statistics dynamically calculated for filtered rows
  const metrics = useMemo(() => {
    const totalCount = filteredRows.length;
    const totalParticipants = filteredRows.reduce((acc, r) => acc + (r.quan_so || 0), 0);
    const latestActivity = filteredRows[filteredRows.length - 1]?.thoi_gian || null;
    return { totalCount, totalParticipants, latestActivity };
  }, [filteredRows]);

  const hasFilter = search !== "" || startDate !== "" || endDate !== "" || timeFilter !== "all";

  function resetFilters() {
    setSearch("");
    setStartDate("");
    setEndDate("");
    setTimeFilter("all");
  }

  function handleOpenModal(item?: Partial<H>) {
    if (item && item.id) {
      setEditing(item);
      setFormDate(item.thoi_gian ? item.thoi_gian.slice(0, 10) : format(new Date(), "yyyy-MM-dd"));
      setStartTime(
        item.thoi_gian && item.thoi_gian.includes("T") ? item.thoi_gian.slice(11, 16) : "08:00",
      );
      setEndTime(
        item.thoi_gian_ket_thuc && item.thoi_gian_ket_thuc.includes("T")
          ? item.thoi_gian_ket_thuc.slice(11, 16)
          : "",
      );
    } else {
      setEditing({});
      setFormDate(format(new Date(), "yyyy-MM-dd"));
      setStartTime("08:00");
      setEndTime("11:30");
    }
    setOpen(true);
  }

  async function save() {
    if (!editing?.noi_dung) return toast.error("Nhập nội dung hoạt động");
    if (!formDate) return toast.error("Vui lòng chọn ngày diễn ra");

    const fullStart = `${formDate}T${startTime || "08:00"}`;
    const fullEnd = endTime ? `${formDate}T${endTime}` : null;

    if (fullEnd) {
      const startMs = parseDateTimeToMs(fullStart, "08:00");
      const endMs = parseDateTimeToMs(fullEnd, "11:30", formDate);
      if (startMs !== null && endMs !== null && endMs <= startMs) {
        return toast.error("Thời gian kết thúc phải sau thời gian bắt đầu");
      }
    }

    const newRange = getActivityTimeRange(fullStart, fullEnd);
    if (newRange) {
      const conflict = rows.find((r) => {
        if (editing.id && r.id === editing.id) return false;
        const existingRange = getActivityTimeRange(r.thoi_gian, r.thoi_gian_ket_thuc);
        if (!existingRange) return false;
        return checkOverlap(newRange.sMs, newRange.eMs, existingRange.sMs, existingRange.eMs);
      });

      if (conflict) {
        const timeText = formatTimeRangeVN(conflict.thoi_gian, conflict.thoi_gian_ket_thuc);
        return toast.error(
          `Thời gian bị trùng với hoạt động: "${conflict.noi_dung}" (${timeText})`,
        );
      }
    }

    const payload = {
      ...editing,
      thoi_gian: fullStart,
      thoi_gian_ket_thuc: fullEnd,
    };

    if (editing.id) {
      const { error } = await db.from("hoat_dong").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const stt = (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
      const { error } = await db.from("hoat_dong").insert({
        ...payload,
        stt,
      });
      if (error) return toast.error(error.message);
    }
    toast.success("Đã lưu hoạt động");
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["hoat_dong"] });
  }

  async function remove(id: string) {
    const { error } = await db.from("hoat_dong").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá hoạt động");
    qc.invalidateQueries({ queryKey: ["hoat_dong"] });
  }

  function doExport() {
    exportToExcel(
      filteredRows.map((r) => ({
        STT: r.stt,
        "Thời gian": formatTimeRangeVN(r.thoi_gian, r.thoi_gian_ket_thuc),
        "Nội dung hoạt động": r.noi_dung,
        "Quân số": r.quan_so,
        "Kết quả": r.ket_qua,
      })),
      "so-hoat-dong-phong-hcm",
    );
  }

  const sampleHoatDongData = [
    {
      STT: 1,
      "Nội dung": "Sinh hoạt chuyên đề Tư tưởng Hồ Chí Minh",
      "Thời gian bắt đầu": "2026-07-20 08:00",
      "Thời gian kết thúc": "2026-07-20 11:30",
      "Quân số": 45,
      "Kết quả": "Đạt loại Giỏi",
    },
    {
      STT: 2,
      "Nội dung": "Đọc báo buổi sáng và phát thanh nội bộ",
      "Thời gian bắt đầu": "2026-07-21 07:00",
      "Thời gian kết thúc": "2026-07-21 07:30",
      "Quân số": 50,
      "Kết quả": "Hoàn thành tốt",
    },
  ];

  const hoatDongImportColumns: ColumnDef[] = [
    { key: "stt", label: "STT", aliases: ["Số thứ tự"], transform: (v) => (v ? Number(v) : null) },
    { key: "noi_dung", label: "Nội dung", aliases: ["Nội dung hoạt động"], required: true },
    {
      key: "thoi_gian",
      label: "Thời gian bắt đầu",
      aliases: ["Thời gian"],
      required: true,
      transform: (v) => parseExcelDate(v) || format(new Date(), "yyyy-MM-dd HH:mm"),
    },
    {
      key: "thoi_gian_ket_thuc",
      label: "Thời gian kết thúc",
      aliases: ["Kết thúc"],
      transform: (v) => parseExcelDate(v),
    },
    {
      key: "quan_so",
      label: "Quân số",
      aliases: ["Số người"],
      transform: (v) => (v ? Number(v) : null),
    },
    { key: "ket_qua", label: "Kết quả", aliases: ["Đánh giá"] },
  ];

  async function handleImportHoatDong(importedRows: Record<string, any>[]) {
    const currentMaxStt = rows.reduce((max, r) => Math.max(max, r.stt || 0), 0);
    const candidateRows = importedRows.map((r, idx) => ({
      stt: r.stt ? Number(r.stt) : currentMaxStt + idx + 1,
      noi_dung: String(r.noi_dung || "").trim(),
      thoi_gian: r.thoi_gian || format(new Date(), "yyyy-MM-dd HH:mm"),
      thoi_gian_ket_thuc: r.thoi_gian_ket_thuc || null,
      quan_so: r.quan_so ? Number(r.quan_so) : null,
      ket_qua: r.ket_qua ? String(r.ket_qua).trim() : null,
    }));

    const existingRanges = rows.map((r) => ({
      name: r.noi_dung,
      range: getActivityTimeRange(r.thoi_gian, r.thoi_gian_ket_thuc),
    }));

    const toInsert: typeof candidateRows = [];
    const skippedOverlaps: string[] = [];

    for (const item of candidateRows) {
      const itemRange = getActivityTimeRange(item.thoi_gian, item.thoi_gian_ket_thuc);
      if (!itemRange) {
        toInsert.push(item);
        continue;
      }

      let isConflict = false;
      let conflictName = "";

      for (const ex of existingRanges) {
        if (ex.range && checkOverlap(itemRange.sMs, itemRange.eMs, ex.range.sMs, ex.range.eMs)) {
          isConflict = true;
          conflictName = ex.name;
          break;
        }
      }

      if (isConflict) {
        skippedOverlaps.push(`"${item.noi_dung}" trùng với "${conflictName}"`);
      } else {
        toInsert.push(item);
        existingRanges.push({
          name: item.noi_dung,
          range: itemRange,
        });
      }
    }

    if (skippedOverlaps.length > 0) {
      toast.warning(
        `Bỏ qua ${skippedOverlaps.length} hoạt động bị trùng thời gian: ${skippedOverlaps.slice(0, 2).join("; ")}${skippedOverlaps.length > 2 ? "..." : ""}`,
      );
    }

    if (toInsert.length === 0) {
      if (skippedOverlaps.length > 0) {
        toast.error("Tất cả hoạt động trong file đều bị trùng thời gian!");
      }
      return;
    }

    const { error } = await db.from("hoat_dong").insert(toInsert);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["hoat_dong"] });
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight">Theo dõi hoạt động phòng</h2>
            <Badge
              variant="outline"
              className="bg-primary/10 text-primary border-primary/20 font-semibold"
            >
              Nhật ký phòng Hồ Chí Minh
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Quản lý và ghi nhận thông tin các hoạt động chính trị, tuyên truyền, học tập
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <ExcelImportDialog
            title="Nhập Hoạt động Phòng từ file Excel"
            sampleFileName="mau-nhap-hoat-dong-phong"
            sampleData={sampleHoatDongData}
            columns={hoatDongImportColumns}
            onImport={handleImportHoatDong}
          />
          <Button variant="outline" onClick={doExport} className="shadow-sm">
            <FileDown className="mr-2 h-4 w-4 text-emerald-600" />
            Xuất Excel
          </Button>
          <Button
            onClick={() => setOpenExcelDialog(true)}
            className="shadow-md bg-primary text-primary-foreground"
          >
            <Plus className="mr-2 h-4 w-4" />
            Thêm hoạt động
          </Button>

          <ExcelHoatDongDialog
            open={openExcelDialog}
            onOpenChange={setOpenExcelDialog}
            onSuccess={() => qc.invalidateQueries({ queryKey: ["hoat_dong"] })}
            existingRows={rows}
          />

          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (!v) setEditing(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <Activity className="h-5 w-5 text-primary" />
                  {editing?.id ? "Sửa hoạt động" : "Thêm hoạt động mới"}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-3 py-2">
                {/* Single Date Picker */}
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5 font-semibold">
                    <Calendar className="h-4 w-4 text-primary" />
                    <span>Ngày diễn ra hoạt động *</span>
                  </Label>
                  <Input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />
                </div>

                {/* Start Time & End Time in 2 columns */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1 text-xs">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      <span>Giờ bắt đầu *</span>
                    </Label>
                    <Input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1 text-xs">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Giờ kết thúc</span>
                    </Label>
                    <Input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Nội dung hoạt động *</Label>
                  <Textarea
                    rows={3}
                    placeholder="Nhập nội dung hoạt động, tọa đàm, sinh hoạt..."
                    value={editing?.noi_dung ?? ""}
                    onChange={(e) => setEditing({ ...editing, noi_dung: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Quân số tham gia</Label>
                  <Input
                    type="number"
                    placeholder="Ví dụ: 45 người"
                    value={editing?.quan_so ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        quan_so: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Kết quả thực hiện</Label>
                  <Textarea
                    rows={3}
                    placeholder="Đánh giá kết quả..."
                    value={editing?.ket_qua ?? ""}
                    onChange={(e) => setEditing({ ...editing, ket_qua: e.target.value })}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Huỷ
                </Button>
                <Button onClick={save}>Lưu hoạt động</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="bg-gradient-to-br from-primary/10 via-background to-background border-primary/20 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Tổng hoạt động
            </CardTitle>
            <Activity className="h-5 w-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-foreground">{metrics.totalCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Hoạt động đã ghi nhận</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-500/10 via-background to-background border-blue-500/20 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Tổng quân số tham gia
            </CardTitle>
            <Users className="h-5 w-5 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold text-blue-700">
              {metrics.totalParticipants} người
            </div>
            <p className="text-xs text-muted-foreground mt-1">Lượt cán bộ, chiến sĩ tham gia</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-500/10 via-background to-background border-emerald-500/20 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Gần nhất
            </CardTitle>
            <Clock className="h-5 w-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-base font-bold text-emerald-700 truncate">
              {metrics.latestActivity ? formatTimeRangeVN(metrics.latestActivity, null) : "Chưa có"}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Thời gian ghi nhận vừa qua</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and View Switcher Bar */}
      <Card className="p-3 sm:p-4 bg-card border shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2.5 items-center flex-1 min-w-0">
            {/* Time Filter Tabs */}
            <div className="flex flex-wrap items-center rounded-lg border bg-muted/60 p-1 gap-1 w-full sm:w-auto">
              <Button
                variant={timeFilter === "all" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                onClick={() => setTimeFilter("all")}
              >
                Tất cả
              </Button>
              <Button
                variant={timeFilter === "day" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                onClick={() => setTimeFilter("day")}
              >
                Hôm nay
              </Button>
              <Button
                variant={timeFilter === "week" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                onClick={() => setTimeFilter("week")}
              >
                Tuần này
              </Button>
              <Button
                variant={timeFilter === "month" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 sm:px-3 text-xs font-semibold flex-1 sm:flex-none"
                onClick={() => setTimeFilter("month")}
              >
                Tháng này
              </Button>
            </div>

            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm nội dung hoạt động, kết quả..."
                className="pl-9 pr-8 bg-background h-9 text-xs"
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

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 text-xs text-muted-foreground w-full sm:w-auto">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0">Từ:</span>
                <Input
                  type="date"
                  className="w-full sm:w-[135px] h-9 bg-background text-xs"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="shrink-0">Đến:</span>
                <Input
                  type="date"
                  className="w-full sm:w-[135px] h-9 bg-background text-xs"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            {hasFilter && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="text-muted-foreground hover:text-foreground h-9 text-xs"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Đặt lại
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 flex-wrap">
            <div className="text-xs text-muted-foreground font-medium">
              Hiển thị <span className="text-foreground font-bold">{sortedRows.length}</span> /{" "}
              {rows.length} hoạt động
            </div>

            <SortSelectControl
              options={HOAT_DONG_SORT_OPTIONS}
              sort={sort}
              onChangeSort={setSort}
            />

            {/* View Mode Switcher */}
            <div className="flex items-center rounded-lg border bg-muted p-1 gap-1">
              <Button
                variant={viewMode === "cards" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs font-medium"
                onClick={() => setViewMode("cards")}
              >
                <LayoutGrid className="mr-1 h-3.5 w-3.5" />
                Thẻ sinh động
              </Button>
              <Button
                variant={viewMode === "table" ? "default" : "ghost"}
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
      </Card>

      {/* Content View Modes */}
      {viewMode === "cards" ? (
        /* Card Grid View */
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-2">
          {sortedRows.length === 0 && (
            <Card className="col-span-full py-12 text-center text-muted-foreground">
              {hasFilter
                ? "Không tìm thấy hoạt động phù hợp với bộ lọc"
                : "Chưa có hoạt động nào được ghi nhận"}
            </Card>
          )}
          {sortedRows.map((r) => (
            <Card
              key={r.id}
              className="group overflow-hidden border transition-all duration-200 hover:border-primary/50 hover:shadow-md flex flex-col justify-between"
            >
              <CardHeader className="pb-3 bg-gradient-to-r from-primary/5 via-muted/20 to-transparent">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="secondary" className="font-bold bg-primary/10 text-primary">
                      STT {r.stt}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="bg-background font-medium text-xs flex items-center gap-1"
                    >
                      <Clock className="h-3 w-3 text-primary shrink-0" />
                      <span>{formatTimeRangeVN(r.thoi_gian, r.thoi_gian_ket_thuc)}</span>
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-primary"
                      onClick={() => handleOpenModal(r)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Xoá hoạt động này?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Không thể hoàn tác hành động này.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Huỷ</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 pt-3 flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-base text-foreground leading-snug">{r.noi_dung}</h4>
                  {r.quan_so && (
                    <div className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-700 text-xs font-semibold">
                      <Users className="h-3.5 w-3.5" />
                      <span>Quân số tham gia: {r.quan_so} cán bộ, chiến sĩ</span>
                    </div>
                  )}
                </div>

                {r.ket_qua && (
                  <div className="mt-3 rounded-md bg-emerald-500/10 p-3 border border-emerald-500/20 text-xs text-emerald-950">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-700 mb-1">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Kết quả & Đánh giá:</span>
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">{r.ket_qua}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        /* Table View */
        <Card className="overflow-hidden shadow-sm border">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <SortableTableHead
                    label="STT"
                    sortKey="stt"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    align="center"
                    className="w-16"
                  />
                  <SortableTableHead
                    label="Thời gian diễn ra"
                    sortKey="thoi_gian"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="min-w-[220px]"
                  />
                  <SortableTableHead
                    label="Nội dung hoạt động"
                    sortKey="noi_dung"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  />
                  <SortableTableHead
                    label="Quân số"
                    sortKey="quan_so"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                    className="w-28"
                  />
                  <SortableTableHead
                    label="Kết quả"
                    sortKey="ket_qua"
                    sort={sort}
                    onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  />
                  <TableHead className="w-24 text-right font-bold">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                      {hasFilter
                        ? "Không tìm thấy hoạt động phù hợp với bộ lọc"
                        : "Chưa có dữ liệu"}
                    </TableCell>
                  </TableRow>
                )}
                {sortedRows.map((r) => (
                  <TableRow key={r.id} className="hover:bg-muted/40 transition-colors">
                    <TableCell className="text-center font-bold text-muted-foreground">
                      {r.stt}
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="text-xs font-semibold">
                          {formatTimeRangeVN(r.thoi_gian, r.thoi_gian_ket_thuc)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-pre-wrap font-medium">{r.noi_dung}</TableCell>
                    <TableCell>
                      {r.quan_so ? (
                        <Badge
                          variant="outline"
                          className="bg-blue-500/10 text-blue-700 border-blue-200"
                        >
                          {r.quan_so} người
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {r.ket_qua || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          onClick={() => handleOpenModal(r)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Xoá hoạt động?</AlertDialogTitle>
                              <AlertDialogDescription>Không thể hoàn tác.</AlertDialogDescription>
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
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </div>
  );
}
