import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  FileDown,
  Search,
  X,
  RotateCcw,
  History,
  Building2,
  ArrowRight,
} from "lucide-react";
import { exportToExcel } from "@/lib/excel";
import { ExcelImportDialog, ColumnDef } from "@/components/excel-import-dialog";
import { SortConfig, sortItems, toggleSort } from "@/lib/sort";
import { SortableTableHead, SortSelectControl, SortOption } from "@/components/sortable-table-head";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/vat-tu")({ component: VatTuPage });

export type UnitAllocation = {
  don_vi: string;
  so_luong: number;
  ghi_chu?: string;
};

type AllocationHistoryEntry = {
  don_vi: string;
  ngay_thay_doi: string;
  ghi_chu?: string;
};

type V = {
  id: string;
  stt: number;
  ten_vat_tu: string;
  so_the_tai_san?: string | null;
  tinh_trang: number;
  so_luong: number;
  nam_nhan: number | null;
  nien_han: number | null;
  don_vi_nhan?: string | null;
  danh_sach_cap_phat?: UnitAllocation[] | null;
  lich_su_cap_phat?: AllocationHistoryEntry[] | null;
  ghi_chu: string | null;
};

const TT_LABEL: Record<number, string> = {
  1: "Cấp 1",
  2: "Cấp 2",
  3: "Cấp 3",
  4: "Cấp 4",
  5: "Cấp 5",
};
const TT_COLOR: Record<number, string> = {
  1: "bg-green-500/10 text-green-700 border-green-200",
  2: "bg-emerald-500/10 text-emerald-700 border-emerald-200",
  3: "bg-yellow-500/10 text-yellow-700 border-yellow-200",
  4: "bg-orange-500/10 text-orange-700 border-orange-200",
  5: "bg-red-500/10 text-red-700 border-red-200",
};

function parseAllocationString(str: string | null | undefined): UnitAllocation[] | null {
  if (!str) return null;
  const s = String(str).trim();
  if (!s) return null;

  const parts = s.split(/[,;]/);
  const result: UnitAllocation[] = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    const matchColon = trimmed.match(/^(.+?)\s*:\s*(\d+)$/);
    const matchParen = trimmed.match(/^(.+?)\s*\(\s*(\d+)\s*\)$/);

    if (matchColon) {
      result.push({ don_vi: matchColon[1].trim(), so_luong: Math.max(1, Number(matchColon[2])) });
    } else if (matchParen) {
      result.push({ don_vi: matchParen[1].trim(), so_luong: Math.max(1, Number(matchParen[2])) });
    } else {
      result.push({ don_vi: trimmed, so_luong: 1 });
    }
  }

  return result.length > 0 ? result : null;
}

type VatTuSortKey =
  | "stt"
  | "ten_vat_tu"
  | "so_the_tai_san"
  | "don_vi"
  | "tinh_trang"
  | "so_luong"
  | "nam_nhan"
  | "nien_han"
  | "ghi_chu";

const VAT_TU_SORT_OPTIONS: SortOption<VatTuSortKey>[] = [
  { key: "stt", label: "STT" },
  { key: "ten_vat_tu", label: "Tên vật tư" },
  { key: "so_the_tai_san", label: "Số thẻ TS" },
  { key: "don_vi", label: "Đơn vị nhận" },
  { key: "tinh_trang", label: "Tình trạng" },
  { key: "so_luong", label: "Số lượng" },
  { key: "nam_nhan", label: "Năm nhận" },
  { key: "nien_han", label: "Niên hạn" },
  { key: "ghi_chu", label: "Ghi chú" },
];

function VatTuPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<V> | null>(null);

  // History dialog state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<V | null>(null);
  const [confirmDeleteHistoryIdx, setConfirmDeleteHistoryIdx] = useState<number | null>(null);
  const [deletingHistory, setDeletingHistory] = useState(false);

  // Filter states
  const [search, setSearch] = useState("");
  const [filterTinhTrang, setFilterTinhTrang] = useState<string>("all");
  const [filterNamNhan, setFilterNamNhan] = useState<string>("all");
  const [filterDonViNhan, setFilterDonViNhan] = useState<string>("all");
  const [sort, setSort] = useState<SortConfig<VatTuSortKey> | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ["vat_tu"],
    queryFn: async () => {
      const { data, error } = await db.from("vat_tu").select("*").order("stt");
      if (error) throw error;
      return (data as V[]) || [];
    },
  });

  // Extract unique nam_nhan for filter
  const availableYears = useMemo(() => {
    const set = new Set<number>();
    rows.forEach((r) => {
      if (r.nam_nhan) set.add(r.nam_nhan);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [rows]);

  // Extract unique don_vi_nhan for filter
  const availableUnits = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.danh_sach_cap_phat && r.danh_sach_cap_phat.length > 0) {
        r.danh_sach_cap_phat.forEach((u) => {
          if (u.don_vi) set.add(u.don_vi.trim());
        });
      } else if (r.don_vi_nhan) {
        set.add(r.don_vi_nhan.trim());
      }
    });
    return Array.from(set).sort();
  }, [rows]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchName = r.ten_vat_tu.toLowerCase().includes(q);
        const matchNotes = (r.ghi_chu || "").toLowerCase().includes(q);
        const matchUnitStr = (r.don_vi_nhan || "").toLowerCase().includes(q);
        const matchCard = (r.so_the_tai_san || "").toLowerCase().includes(q);
        const matchStt = String(r.stt).includes(q);
        const matchAllocList = (r.danh_sach_cap_phat || []).some((u) =>
          u.don_vi.toLowerCase().includes(q),
        );
        if (
          !matchName &&
          !matchNotes &&
          !matchUnitStr &&
          !matchCard &&
          !matchStt &&
          !matchAllocList
        )
          return false;
      }
      if (filterTinhTrang !== "all") {
        if (String(r.tinh_trang) !== filterTinhTrang) return false;
      }
      if (filterNamNhan !== "all") {
        if (String(r.nam_nhan) !== filterNamNhan) return false;
      }
      if (filterDonViNhan !== "all") {
        const targetUnit = filterDonViNhan.toLowerCase();
        const hasInList = (r.danh_sach_cap_phat || []).some(
          (u) => u.don_vi.toLowerCase() === targetUnit,
        );
        const hasInStr = (r.don_vi_nhan || "").toLowerCase().includes(targetUnit);
        if (!hasInList && !hasInStr) return false;
      }
      return true;
    });
  }, [rows, search, filterTinhTrang, filterNamNhan, filterDonViNhan]);

  const sortedRows = useMemo(
    () =>
      sortItems(filteredRows, sort, {
        stt: (r) => r.stt,
        ten_vat_tu: (r) => r.ten_vat_tu,
        so_the_tai_san: (r) => r.so_the_tai_san,
        don_vi: (r) =>
          r.danh_sach_cap_phat && r.danh_sach_cap_phat.length > 0
            ? r.danh_sach_cap_phat.map((u) => u.don_vi).join(", ")
            : r.don_vi_nhan,
        tinh_trang: (r) => r.tinh_trang,
        so_luong: (r) => r.so_luong,
        nam_nhan: (r) => r.nam_nhan,
        nien_han: (r) => r.nien_han,
        ghi_chu: (r) => r.ghi_chu,
      }),
    [filteredRows, sort],
  );

  const hasFilter =
    search !== "" ||
    filterTinhTrang !== "all" ||
    filterNamNhan !== "all" ||
    filterDonViNhan !== "all";

  function resetFilters() {
    setSearch("");
    setFilterTinhTrang("all");
    setFilterNamNhan("all");
    setFilterDonViNhan("all");
  }

  function openEditModal(item: Partial<V> | null) {
    if (!item) {
      setEditing({
        tinh_trang: 1,
        so_luong: 1,
        danh_sach_cap_phat: [],
      });
    } else {
      let initialList: UnitAllocation[] = item.danh_sach_cap_phat
        ? [...item.danh_sach_cap_phat]
        : [];
      if (initialList.length === 0 && item.don_vi_nhan) {
        initialList = parseAllocationString(item.don_vi_nhan) || [
          { don_vi: item.don_vi_nhan, so_luong: item.so_luong || 1 },
        ];
      }
      setEditing({
        ...item,
        danh_sach_cap_phat: initialList,
      });
    }
    setOpen(true);
  }

  async function save() {
    if (!editing?.ten_vat_tu) return toast.error("Nhập tên vật tư");

    const totalQty = Math.max(0, Number(editing.so_luong || 0));

    // Clean up allocations list
    const cleanAllocations: UnitAllocation[] = (editing.danh_sach_cap_phat || [])
      .map((u) => ({
        don_vi: u.don_vi ? u.don_vi.trim().replace(/\s+/g, " ") : "",
        so_luong: Math.max(1, Number(u.so_luong || 1)),
      }))
      .filter((u) => u.don_vi !== "");

    const seenAllocUnits = new Set<string>();
    for (const alloc of cleanAllocations) {
      const norm = alloc.don_vi.toLowerCase();
      if (seenAllocUnits.has(norm)) {
        return toast.error(`Đơn vị "${alloc.don_vi}" bị trùng trong danh sách phân bổ`);
      }
      seenAllocUnits.add(norm);
    }

    // Generate summary unit string e.g. "c1 (2), c2 (2)" or "c2"
    const summaryUnitStr =
      cleanAllocations.length > 0
        ? cleanAllocations
            .map((u) =>
              cleanAllocations.length === 1 && u.so_luong === totalQty
                ? u.don_vi
                : `${u.don_vi} (${u.so_luong})`,
            )
            .join(", ")
        : null;

    const cardNo = editing.so_the_tai_san ? editing.so_the_tai_san.trim() : null;
    if (cardNo) {
      const isDuplicateCard = rows.some(
        (r) =>
          r.id !== editing.id &&
          (r.so_the_tai_san || "").trim().toLowerCase() === cardNo.toLowerCase(),
      );
      if (isDuplicateCard) {
        return toast.error(`Số thẻ TS "${cardNo}" đã tồn tại trong danh sách vật tư`);
      }
    }

    const nowStr = format(new Date(), "dd/MM/yyyy HH:mm");

    let payload = {
      ...editing,
      so_luong: totalQty,
      don_vi_nhan: summaryUnitStr,
      danh_sach_cap_phat: cleanAllocations.length > 0 ? cleanAllocations : null,
      so_the_tai_san: cardNo,
    };

    if (editing.id) {
      const original = rows.find((r) => r.id === editing.id);
      const oldUnitStr = original?.don_vi_nhan ? original.don_vi_nhan.trim() : null;
      let history: AllocationHistoryEntry[] = original?.lich_su_cap_phat
        ? [...original.lich_su_cap_phat]
        : [];

      if (history.length === 0 && oldUnitStr) {
        history.push({ don_vi: oldUnitStr, ngay_thay_doi: "Ban đầu" });
      }

      if (summaryUnitStr && summaryUnitStr !== oldUnitStr) {
        history.push({ don_vi: summaryUnitStr, ngay_thay_doi: nowStr });
      } else if (!summaryUnitStr && oldUnitStr) {
        history.push({ don_vi: "Thu hồi", ngay_thay_doi: nowStr });
      }

      payload.lich_su_cap_phat = history.length > 0 ? history : null;

      const { error } = await db.from("vat_tu").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const stt = (rows.reduce((m, r) => Math.max(m, r.stt), 0) || 0) + 1;
      const history: AllocationHistoryEntry[] = summaryUnitStr
        ? [{ don_vi: summaryUnitStr, ngay_thay_doi: nowStr }]
        : [];

      const { error } = await db.from("vat_tu").insert({
        ...payload,
        stt,
        tinh_trang: editing.tinh_trang ?? 1,
        lich_su_cap_phat: history.length > 0 ? history : null,
      });
      if (error) return toast.error(error.message);
    }

    toast.success("Đã lưu thông tin vật tư");
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["vat_tu"] });
  }

  async function remove(id: string) {
    const { error } = await db.from("vat_tu").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Đã xoá vật tư");
    qc.invalidateQueries({ queryKey: ["vat_tu"] });
  }

  async function handleDeleteHistoryEntry(entryIndex: number) {
    if (!selectedHistoryItem) return;
    const currentHistory = selectedHistoryItem.lich_su_cap_phat || [];
    if (entryIndex < 0 || entryIndex >= currentHistory.length) return;

    const nextHistory = currentHistory.filter((_, idx) => idx !== entryIndex);
    const isDeletingLatest = entryIndex === currentHistory.length - 1;

    let nextDonViNhan = selectedHistoryItem.don_vi_nhan;
    let nextDanhSachCapPhat = selectedHistoryItem.danh_sach_cap_phat;

    // If removing the latest ("Hiện tại") entry and a previous milestone remains,
    // roll back current unit allocation to match that previous milestone.
    if (isDeletingLatest && nextHistory.length > 0) {
      const prevEntry = nextHistory[nextHistory.length - 1];
      if (!prevEntry.don_vi || prevEntry.don_vi.trim().toLowerCase() === "thu hồi") {
        nextDonViNhan = null;
        nextDanhSachCapPhat = null;
      } else {
        nextDonViNhan = prevEntry.don_vi;
        const parsed = parseAllocationString(prevEntry.don_vi);
        if (
          parsed &&
          parsed.length === 1 &&
          !/[:()]/.test(prevEntry.don_vi) &&
          selectedHistoryItem.so_luong > 1
        ) {
          parsed[0].so_luong = selectedHistoryItem.so_luong;
        }
        nextDanhSachCapPhat = parsed;
      }
    }

    setDeletingHistory(true);
    try {
      const nextHistoryValue = nextHistory.length > 0 ? nextHistory : null;
      const { error } = await db
        .from("vat_tu")
        .update({
          lich_su_cap_phat: nextHistoryValue,
          don_vi_nhan: nextDonViNhan,
          danh_sach_cap_phat: nextDanhSachCapPhat,
        })
        .eq("id", selectedHistoryItem.id);

      if (error) throw error;

      setSelectedHistoryItem({
        ...selectedHistoryItem,
        lich_su_cap_phat: nextHistoryValue,
        don_vi_nhan: nextDonViNhan,
        danh_sach_cap_phat: nextDanhSachCapPhat,
      });
      setConfirmDeleteHistoryIdx(null);
      qc.invalidateQueries({ queryKey: ["vat_tu"] });
      toast.success(
        isDeletingLatest && nextHistory.length > 0
          ? "Đã xoá mốc lịch sử và hoàn tác đơn vị hiện tại về mốc trước đó"
          : "Đã xoá mốc lịch sử luân chuyển",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xoá mốc lịch sử");
    } finally {
      setDeletingHistory(false);
    }
  }

  function doExport() {
    exportToExcel(
      filteredRows.map((r) => ({
        STT: r.stt,
        "Tên vật tư": r.ten_vat_tu,
        "Số thẻ tài sản": r.so_the_tai_san || "—",
        "Đơn vị nhận": r.danh_sach_cap_phat
          ? r.danh_sach_cap_phat.map((u) => `${u.don_vi}: ${u.so_luong}`).join(", ")
          : r.don_vi_nhan || "—",
        "Lịch sử cấp phát": r.lich_su_cap_phat
          ? r.lich_su_cap_phat.map((h) => `${h.don_vi} (${h.ngay_thay_doi})`).join(" → ")
          : r.don_vi_nhan || "—",
        "Tình trạng": TT_LABEL[r.tinh_trang],
        "Tổng số lượng": r.so_luong,
        "Năm nhận": r.nam_nhan,
        "Niên hạn": r.nien_han,
        "Ghi chú": r.ghi_chu,
      })),
      "so-vat-tu",
    );
  }

  const sampleVatTuData = [
    {
      STT: 1,
      "Tên vật tư": "Tivi Sony 55 inch",
      "Số thẻ tài sản": "TS-2023-001",
      "Đơn vị nhận": "c1: 2, c2: 1",
      "Số lượng": 3,
      "Tình trạng": "Cấp 1 - Rất tốt",
      "Năm nhận": 2023,
      "Niên hạn": 5,
      "Ghi chú": "Đặt tại phòng sinh hoạt c1 và c2",
    },
    {
      STT: 2,
      "Tên vật tư": "Bộ loa thùng Soundking",
      "Số thẻ tài sản": "TS-2022-015",
      "Đơn vị nhận": "c3: 1",
      "Số lượng": 1,
      "Tình trạng": "Cấp 2 - Tốt",
      "Năm nhận": 2022,
      "Niên hạn": 3,
      "Ghi chú": "Đã chuyển từ c2 sang c3",
    },
  ];

  const vatTuImportColumns: ColumnDef[] = [
    { key: "stt", label: "STT", aliases: ["Số thứ tự"], transform: (v) => (v ? Number(v) : null) },
    { key: "ten_vat_tu", label: "Tên vật tư", aliases: ["Vật tư", "Tên thiết bị"], required: true },
    {
      key: "so_the_tai_san",
      label: "Số thẻ tài sản",
      aliases: ["Số thẻ TS", "Số thẻ", "Mã tài sản", "Thẻ tài sản"],
      transform: (v) =>
        v !== undefined && v !== null && String(v).trim() !== "" ? String(v).trim() : null,
    },
    {
      key: "don_vi_nhan",
      label: "Đơn vị nhận",
      aliases: ["Đơn vị nhận cấp phát", "Đơn vị", "Nơi nhận"],
    },
    {
      key: "so_luong",
      label: "Số lượng",
      aliases: ["Tổng số lượng", "Số lượng"],
      transform: (v) => (v ? Math.max(1, Number(v)) : 1),
    },
    {
      key: "tinh_trang",
      label: "Tình trạng",
      aliases: ["Chất lượng"],
      transform: (v) => {
        if (!v) return 1;
        if (typeof v === "number" && v >= 1 && v <= 5) return v;
        const str = String(v).toLowerCase();
        if (str.includes("1") || str.includes("rất tốt")) return 1;
        if (str.includes("2") || str.includes("tốt")) return 2;
        if (str.includes("3") || str.includes("khá")) return 3;
        if (str.includes("4") || str.includes("trung bình")) return 4;
        if (str.includes("5") || str.includes("kém")) return 5;
        return 1;
      },
    },
    {
      key: "nam_nhan",
      label: "Năm nhận",
      aliases: ["Năm nhận vật tư"],
      transform: (v) => (v ? Number(v) : null),
    },
    {
      key: "nien_han",
      label: "Niên hạn",
      aliases: ["Niên hạn (năm)"],
      transform: (v) => (v ? Number(v) : null),
    },
    { key: "ghi_chu", label: "Ghi chú", aliases: ["Ghi chú"] },
  ];

  async function handleImportVatTu(importedRows: Record<string, unknown>[]) {
    const existingCards = new Set(
      rows.map((r) => (r.so_the_tai_san || "").trim().toLowerCase()).filter(Boolean),
    );
    const seenCards = new Set<string>();
    const uniqueRows: Record<string, unknown>[] = [];
    let skippedCount = 0;

    for (const r of importedRows) {
      const cardNo = r.so_the_tai_san ? String(r.so_the_tai_san).trim() : "";
      const normCard = cardNo.toLowerCase();
      if (normCard && (existingCards.has(normCard) || seenCards.has(normCard))) {
        skippedCount++;
        continue;
      }
      if (normCard) seenCards.add(normCard);
      uniqueRows.push(r);
    }

    if (uniqueRows.length === 0) {
      return { importedCount: 0, skippedCount };
    }

    const currentMaxStt = rows.reduce((max, r) => Math.max(max, r.stt || 0), 0);
    const nowStr = format(new Date(), "dd/MM/yyyy HH:mm");

    const toInsert = uniqueRows.map((r, idx) => {
      const unitRaw = r.don_vi_nhan ? String(r.don_vi_nhan).trim() : null;
      const cardNo = r.so_the_tai_san ? String(r.so_the_tai_san).trim() : null;
      const allocList = parseAllocationString(unitRaw);

      return {
        stt: r.stt ? Number(r.stt) : currentMaxStt + idx + 1,
        ten_vat_tu: String(r.ten_vat_tu || "").trim(),
        so_the_tai_san: cardNo,
        don_vi_nhan: unitRaw,
        danh_sach_cap_phat: allocList,
        lich_su_cap_phat: unitRaw ? [{ don_vi: unitRaw, ngay_thay_doi: nowStr }] : null,
        so_luong: r.so_luong ? Number(r.so_luong) : 1,
        tinh_trang: r.tinh_trang ? Number(r.tinh_trang) : 1,
        nam_nhan: r.nam_nhan ? Number(r.nam_nhan) : null,
        nien_han: r.nien_han ? Number(r.nien_han) : null,
        ghi_chu: r.ghi_chu ? String(r.ghi_chu).trim() : null,
      };
    });

    const { error } = await db.from("vat_tu").insert(toInsert);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["vat_tu"] });
    return { importedCount: toInsert.length, skippedCount };
  }

  // Calculate current total allocated for editing form
  const currentAllocatedSum = useMemo(() => {
    if (!editing?.danh_sach_cap_phat) return 0;
    return editing.danh_sach_cap_phat.reduce((sum, item) => sum + (item.so_luong || 0), 0);
  }, [editing?.danh_sach_cap_phat]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold">Quản lý vật tư</h2>
          <p className="text-sm text-muted-foreground">Theo dõi vật tư & cấp phát cho các đơn vị</p>
        </div>
        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          <ExcelImportDialog
            title="Nhập danh sách Vật tư từ file Excel"
            sampleFileName="mau-nhap-danh-sach-vat-tu"
            sampleData={sampleVatTuData}
            columns={vatTuImportColumns}
            onImport={handleImportVatTu}
            duplicateCheck={{
              key: "so_the_tai_san",
              existingValues: rows.map((r) => r.so_the_tai_san || "").filter(Boolean),
              label: "Trùng số thẻ TS",
            }}
          />
          <Button variant="outline" onClick={doExport}>
            <FileDown className="mr-2 h-4 w-4" />
            Xuất Excel
          </Button>
          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (!v) setEditing(null);
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={() => openEditModal(null)}>
                <Plus className="mr-2 h-4 w-4" />
                Thêm vật tư
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{editing?.id ? "Sửa" : "Thêm"} vật tư</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Tên vật tư *</Label>
                  <Input
                    placeholder="Ví dụ: Tivi Sony, Tủ sách, Bộ loa..."
                    value={editing?.ten_vat_tu ?? ""}
                    onChange={(e) => setEditing({ ...editing, ten_vat_tu: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Tổng số lượng vật tư</Label>
                    <Input
                      type="number"
                      min={0}
                      value={editing?.so_luong ?? 0}
                      onChange={(e) => setEditing({ ...editing, so_luong: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Số thẻ tài sản (nếu có)</Label>
                    <Input
                      placeholder="Vd: TS-2026-001"
                      value={editing?.so_the_tai_san ?? ""}
                      onChange={(e) => setEditing({ ...editing, so_the_tai_san: e.target.value })}
                    />
                    {editing?.so_the_tai_san?.trim() &&
                      rows.some(
                        (r) =>
                          r.id !== editing?.id &&
                          (r.so_the_tai_san || "").trim().toLowerCase() ===
                            editing.so_the_tai_san?.trim().toLowerCase(),
                      ) && (
                        <p className="text-[11px] font-medium text-destructive">
                          Số thẻ TS &ldquo;{editing.so_the_tai_san.trim()}&rdquo; đã tồn tại!
                        </p>
                      )}
                  </div>
                </div>

                {/* Multi-Unit Allocation Section */}
                <div className="space-y-2 border p-3 rounded-lg bg-muted/20">
                  <div className="flex items-center justify-between">
                    <Label className="font-semibold text-xs flex items-center gap-1.5 text-foreground">
                      <Building2 className="h-4 w-4 text-primary" />
                      <span>Phân bổ cấp phát theo đơn vị</span>
                    </Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs bg-background"
                      onClick={() => {
                        const currentList = editing?.danh_sach_cap_phat
                          ? [...editing.danh_sach_cap_phat]
                          : [];
                        currentList.push({ don_vi: "", so_luong: 1 });
                        setEditing({ ...editing, danh_sach_cap_phat: currentList });
                      }}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Thêm đơn vị
                    </Button>
                  </div>

                  {editing?.danh_sach_cap_phat && editing.danh_sach_cap_phat.length > 0 ? (
                    <div className="space-y-2 pt-1 max-h-[160px] overflow-y-auto pr-1">
                      {editing.danh_sach_cap_phat.map((u, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            placeholder="Tên đơn vị (vd: c1, c2, c3...)"
                            value={u.don_vi}
                            className="flex-1 h-8 text-xs bg-background"
                            onChange={(e) => {
                              const newList = [...(editing.danh_sach_cap_phat || [])];
                              newList[idx] = { ...newList[idx], don_vi: e.target.value };
                              setEditing({ ...editing, danh_sach_cap_phat: newList });
                            }}
                          />
                          <div className="flex items-center gap-1 w-[100px] shrink-0">
                            <span className="text-[11px] text-muted-foreground shrink-0">SL:</span>
                            <Input
                              type="number"
                              min={1}
                              value={u.so_luong || 1}
                              className="h-8 text-xs bg-background"
                              onChange={(e) => {
                                const newList = [...(editing.danh_sach_cap_phat || [])];
                                newList[idx] = {
                                  ...newList[idx],
                                  so_luong: Math.max(1, Number(e.target.value)),
                                };
                                setEditing({ ...editing, danh_sach_cap_phat: newList });
                              }}
                            />
                          </div>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                            onClick={() => {
                              const newList = (editing.danh_sach_cap_phat || []).filter(
                                (_, i) => i !== idx,
                              );
                              setEditing({ ...editing, danh_sach_cap_phat: newList });
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic py-1 text-center">
                      Chưa phân bổ cho đơn vị nào. Nhấn "Thêm đơn vị" để cấp phát vật tư.
                    </p>
                  )}

                  {/* Allocation Status Info Bar */}
                  <div className="text-xs text-muted-foreground flex items-center justify-between pt-1.5 font-medium border-t">
                    <span>
                      Đã cấp phát:{" "}
                      <strong className="text-foreground">{currentAllocatedSum}</strong> /{" "}
                      {editing?.so_luong ?? 0}
                    </span>
                    {currentAllocatedSum > (editing?.so_luong ?? 0) && (
                      <span className="text-destructive font-bold text-[11px]">
                        ⚠️ Tổng cấp phát vượt quá tổng số lượng!
                      </span>
                    )}
                  </div>
                </div>

                {editing?.id && editing.lich_su_cap_phat && editing.lich_su_cap_phat.length > 0 && (
                  <div className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap pt-1">
                    <span>Lịch sử luân chuyển:</span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {editing.lich_su_cap_phat.map((h, i) => (
                        <span key={i} className="inline-flex items-center gap-1">
                          <Badge variant="outline" className="text-[10px] py-0 h-5">
                            {h.don_vi}
                          </Badge>
                          {i < editing.lich_su_cap_phat!.length - 1 && (
                            <ArrowRight className="h-3 w-3 opacity-40" />
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label>Tình trạng</Label>
                    <Select
                      value={String(editing?.tinh_trang ?? 1)}
                      onValueChange={(v) => setEditing({ ...editing, tinh_trang: Number(v) })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {TT_LABEL[n]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label>Năm nhận</Label>
                    <Input
                      type="number"
                      value={editing?.nam_nhan ?? ""}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          nam_nhan: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Niên hạn (năm)</Label>
                    <Input
                      type="number"
                      value={editing?.nien_han ?? ""}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          nien_han: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Ghi chú</Label>
                  <Textarea
                    rows={2}
                    placeholder="Ghi chú vị trí, tình trạng chi tiết..."
                    value={editing?.ghi_chu ?? ""}
                    onChange={(e) => setEditing({ ...editing, ghi_chu: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Huỷ
                </Button>
                <Button onClick={save}>Lưu</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* History Timeline Dialog */}
      <Dialog
        open={historyOpen}
        onOpenChange={(v) => {
          setHistoryOpen(v);
          if (!v) setConfirmDeleteHistoryIdx(null);
        }}
      >
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5 text-primary shrink-0" />
              <span>Lịch sử cấp phát vật tư</span>
            </DialogTitle>
          </DialogHeader>

          {selectedHistoryItem && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-lg bg-muted/50 border space-y-2">
                <div className="font-semibold text-sm text-foreground">
                  {selectedHistoryItem.ten_vat_tu}
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                  {selectedHistoryItem.so_the_tai_san && (
                    <>
                      <span>Số thẻ TS: </span>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {selectedHistoryItem.so_the_tai_san}
                      </Badge>
                      <span>•</span>
                    </>
                  )}
                  <span>Tổng số lượng: {selectedHistoryItem.so_luong}</span>
                </div>

                {/* Current Allocation Breakdown */}
                {selectedHistoryItem.danh_sach_cap_phat &&
                selectedHistoryItem.danh_sach_cap_phat.length > 0 ? (
                  <div className="pt-1 border-t space-y-1">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Phân bổ hiện tại theo đơn vị:
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {selectedHistoryItem.danh_sach_cap_phat.map((u, idx) => (
                        <Badge
                          key={idx}
                          variant="secondary"
                          className="bg-primary/10 text-primary border-primary/20 font-bold text-xs"
                        >
                          {u.don_vi}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : (
                  selectedHistoryItem.don_vi_nhan && (
                    <div className="pt-1 border-t flex items-center gap-1 text-xs">
                      <span className="text-muted-foreground">Đơn vị nhận:</span>
                      <Badge variant="secondary" className="font-bold">
                        {selectedHistoryItem.don_vi_nhan}
                      </Badge>
                    </div>
                  )
                )}
              </div>

              {/* History Flow Breadcrumb */}
              {selectedHistoryItem.lich_su_cap_phat &&
              selectedHistoryItem.lich_su_cap_phat.length > 0 ? (
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Luồng luân chuyển đơn vị
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap p-2.5 rounded-md bg-background border">
                    {selectedHistoryItem.lich_su_cap_phat.map((h, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <Badge
                          variant={
                            idx === selectedHistoryItem.lich_su_cap_phat!.length - 1
                              ? "default"
                              : "outline"
                          }
                          className="font-bold text-xs"
                        >
                          {h.don_vi}
                        </Badge>
                        {idx < selectedHistoryItem.lich_su_cap_phat!.length - 1 && (
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Detailed Timeline List */}
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-2">
                    Chi tiết mốc thời gian
                  </div>
                  <div className="relative pl-4 space-y-3 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-muted-foreground/20">
                    {selectedHistoryItem.lich_su_cap_phat.map((h, idx) => {
                      const isCurrent = idx === selectedHistoryItem.lich_su_cap_phat!.length - 1;
                      const isConfirming = confirmDeleteHistoryIdx === idx;
                      return (
                        <div key={idx} className="relative flex flex-col gap-1 group">
                          <span
                            className={`absolute -left-[19px] top-1.5 h-2.5 w-2.5 rounded-full border-2 bg-background ${
                              isCurrent ? "border-primary bg-primary" : "border-muted-foreground/40"
                            }`}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-foreground flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="break-words">{h.don_vi}</span>
                              {isCurrent && (
                                <Badge className="text-[10px] py-0 h-4 bg-emerald-500/10 text-emerald-700 border-emerald-300">
                                  Hiện tại
                                </Badge>
                              )}
                              {idx === 0 && !isCurrent && (
                                <Badge variant="outline" className="text-[10px] py-0 h-4">
                                  Ban đầu
                                </Badge>
                              )}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-xs text-muted-foreground font-mono">
                                {h.ngay_thay_doi}
                              </span>
                              {!isConfirming && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground/70 hover:text-destructive hover:bg-destructive/10"
                                  title="Xoá mốc lịch sử này"
                                  disabled={deletingHistory}
                                  onClick={() => setConfirmDeleteHistoryIdx(idx)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                          {h.ghi_chu && (
                            <p className="text-xs text-muted-foreground italic mt-0.5">
                              {h.ghi_chu}
                            </p>
                          )}
                          {isConfirming && (
                            <div className="mt-1 flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-xs">
                              <span className="text-destructive font-medium">
                                {isCurrent && selectedHistoryItem.lich_su_cap_phat!.length > 1
                                  ? "Xoá mốc hiện tại và lùi về mốc trước?"
                                  : "Xoá mốc lịch sử này?"}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 px-2 text-xs"
                                  disabled={deletingHistory}
                                  onClick={() => setConfirmDeleteHistoryIdx(null)}
                                >
                                  Huỷ
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  className="h-6 px-2 text-xs"
                                  disabled={deletingHistory}
                                  onClick={() => handleDeleteHistoryEntry(idx)}
                                >
                                  Xoá
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-muted-foreground border rounded-lg bg-muted/20">
                  Chưa có thông tin lịch sử thay đổi đơn vị cấp phát
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryOpen(false)}>
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Filter Bar */}
      <Card className="p-3 sm:p-4 space-y-3 bg-muted/40">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-2 items-center flex-1 min-w-0">
            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm tên vật tư, số thẻ TS, đơn vị nhận, ghi chú..."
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

            <div className="w-[calc(50%-0.25rem)] sm:w-[160px]">
              <Select value={filterDonViNhan} onValueChange={setFilterDonViNhan}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Đơn vị nhận" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả đơn vị</SelectItem>
                  {availableUnits.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-[calc(50%-0.25rem)] sm:w-[170px]">
              <Select value={filterTinhTrang} onValueChange={setFilterTinhTrang}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Tình trạng" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả tình trạng</SelectItem>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {TT_LABEL[n]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-[140px]">
              <Select value={filterNamNhan} onValueChange={setFilterNamNhan}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Năm nhận" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả năm</SelectItem>
                  {availableYears.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      Năm {y}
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
              {rows.length} vật tư
            </div>
            <SortSelectControl options={VAT_TU_SORT_OPTIONS} sort={sort} onChangeSort={setSort} />
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  label="STT"
                  sortKey="stt"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                  className="w-16"
                />
                <SortableTableHead
                  label="Tên vật tư"
                  sortKey="ten_vat_tu"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="Số thẻ TS"
                  sortKey="so_the_tai_san"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="Đơn vị nhận (Phân bổ)"
                  sortKey="don_vi"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="Tình trạng"
                  sortKey="tinh_trang"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="Số lượng"
                  sortKey="so_luong"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="Năm nhận"
                  sortKey="nam_nhan"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="Niên hạn"
                  sortKey="nien_han"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <SortableTableHead
                  label="Ghi chú"
                  sortKey="ghi_chu"
                  sort={sort}
                  onSort={(k) => setSort((prev) => toggleSort(prev, k))}
                />
                <TableHead className="w-24 text-right font-bold">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                    {hasFilter ? "Không tìm thấy vật tư phù hợp với bộ lọc" : "Chưa có dữ liệu"}
                  </TableCell>
                </TableRow>
              )}
              {sortedRows.map((r) => {
                const historyCount = r.lich_su_cap_phat?.length || 0;
                const allocList = r.danh_sach_cap_phat || [];

                return (
                  <TableRow key={r.id}>
                    <TableCell>{r.stt}</TableCell>
                    <TableCell className="font-medium">{r.ten_vat_tu}</TableCell>
                    <TableCell>
                      {r.so_the_tai_san ? (
                        <Badge
                          variant="outline"
                          className="font-mono text-[11px] bg-muted/40 font-semibold"
                        >
                          {r.so_the_tai_san}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[240px]">
                      {allocList.length > 0 ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {allocList.map((u, i) => (
                            <Badge
                              key={i}
                              variant="secondary"
                              className="bg-primary/10 text-primary border-primary/20 font-semibold text-[11px] py-0.5 px-2"
                            >
                              {u.don_vi}
                            </Badge>
                          ))}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-muted-foreground hover:text-primary shrink-0"
                            title="Xem lịch sử cấp phát"
                            onClick={() => {
                              setSelectedHistoryItem(r);
                              setHistoryOpen(true);
                            }}
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : r.don_vi_nhan ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant="secondary"
                            className="bg-primary/10 text-primary border-primary/20 font-semibold text-[11px]"
                          >
                            {r.don_vi_nhan}
                          </Badge>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-muted-foreground hover:text-primary shrink-0"
                            title="Xem lịch sử cấp phát"
                            onClick={() => {
                              setSelectedHistoryItem(r);
                              setHistoryOpen(true);
                            }}
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <span className="text-muted-foreground">—</span>
                          {historyCount > 0 && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-muted-foreground hover:text-primary"
                              title="Xem lịch sử cấp phát cũ"
                              onClick={() => {
                                setSelectedHistoryItem(r);
                                setHistoryOpen(true);
                              }}
                            >
                              <History className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge className={TT_COLOR[r.tinh_trang]} variant="secondary">
                        {TT_LABEL[r.tinh_trang]}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-bold">{r.so_luong}</TableCell>
                    <TableCell>{r.nam_nhan ?? "—"}</TableCell>
                    <TableCell>{r.nien_han ? `${r.nien_han} năm` : "—"}</TableCell>
                    <TableCell className="max-w-xs text-xs">{r.ghi_chu}</TableCell>
                    <TableCell className="text-right">
                      <Button size="icon" variant="ghost" onClick={() => openEditModal(r)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button size="icon" variant="ghost">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Xoá vật tư?</AlertDialogTitle>
                            <AlertDialogDescription>Không thể hoàn tác.</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Huỷ</AlertDialogCancel>
                            <AlertDialogAction onClick={() => remove(r.id)}>Xoá</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
