import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/lib/db";
import { generateUUID } from "@/lib/utils";
import { toast } from "sonner";
import { Plus, Trash2, FileSpreadsheet, Copy } from "lucide-react";
import { format } from "date-fns";

interface ExcelRowItem {
  id: string;
  noi_dung: string;
  ngay_dien_ra: string;
  gio_bat_dau: string;
  gio_ket_thuc: string;
  quan_so: string;
  ket_qua: string;
}

interface ExcelHoatDongDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  existingRows?: { stt: number }[];
}

export function ExcelHoatDongDialog({
  open,
  onOpenChange,
  onSuccess,
  existingRows = [],
}: ExcelHoatDongDialogProps) {
  const today = format(new Date(), "yyyy-MM-dd");

  const createDefaultRow = (): ExcelRowItem => ({
    id: generateUUID(),
    noi_dung: "",
    ngay_dien_ra: today,
    gio_bat_dau: "08:00",
    gio_ket_thuc: "11:30",
    quan_so: "",
    ket_qua: "",
  });

  const [rows, setRows] = useState<ExcelRowItem[]>([
    createDefaultRow(),
    createDefaultRow(),
    createDefaultRow(),
  ]);

  // Add a new blank row
  const handleAddRow = () => {
    setRows((prev) => [...prev, createDefaultRow()]);
  };

  // Duplicate a row
  const handleDuplicateRow = (index: number) => {
    const target = rows[index];
    if (!target) return;
    const duplicated: ExcelRowItem = {
      ...target,
      id: generateUUID(),
    };
    setRows((prev) => [...prev.slice(0, index + 1), duplicated, ...prev.slice(index + 1)]);
  };

  // Remove a row
  const handleRemoveRow = (id: string) => {
    if (rows.length === 1) {
      toast.error("Bảng cần có ít nhất 1 hàng dữ liệu.");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Update field for a row
  const handleUpdateRow = (id: string, field: keyof ExcelRowItem, val: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        return { ...r, [field]: val };
      }),
    );
  };

  // Batch save all rows to IndexedDB
  const handleSaveAll = async () => {
    // Validate rows
    const invalidRowIndex = rows.findIndex((r) => !r.noi_dung.trim() || !r.ngay_dien_ra);
    if (invalidRowIndex !== -1) {
      toast.error(
        `Hàng thứ ${invalidRowIndex + 1} chưa nhập Nội dung hoạt động hoặc chưa chọn Ngày diễn ra.`,
      );
      return;
    }

    try {
      const startStt = (existingRows.reduce((m, r) => Math.max(m, r.stt || 0), 0) || 0) + 1;

      const itemsToInsert = rows.map((r, index) => {
        const fullStart = `${r.ngay_dien_ra}T${r.gio_bat_dau || "08:00"}`;
        const fullEnd = r.gio_ket_thuc ? `${r.ngay_dien_ra}T${r.gio_ket_thuc}` : null;
        const quanSoNum = r.quan_so ? Number(r.quan_so) : null;

        return {
          id: generateUUID(),
          stt: startStt + index,
          noi_dung: r.noi_dung.trim(),
          thoi_gian: fullStart,
          thoi_gian_ket_thuc: fullEnd,
          quan_so: quanSoNum && !isNaN(quanSoNum) ? quanSoNum : null,
          ket_qua: r.ket_qua.trim() || null,
        };
      });

      const { error } = await db.from("hoat_dong").insert(itemsToInsert);
      if (error) throw error;

      toast.success(`Đã lưu thành công ${itemsToInsert.length} hoạt động phòng!`);

      // Reset & notify
      setRows([createDefaultRow(), createDefaultRow(), createDefaultRow()]);
      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error("Lỗi khi lưu hoạt động: " + (err as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-4 sm:p-5 pb-3 border-b">
          <DialogTitle className="text-base sm:text-xl font-bold flex items-center gap-2 text-primary pr-6">
            <FileSpreadsheet className="h-5 w-5 shrink-0" />
            <span>Thêm Hoạt Động Phòng Hàng Loạt (Dạng Excel Nằm Ngang)</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Nhập nhanh danh sách các hoạt động phòng với đầy đủ ngày diễn ra, khung giờ, quân số và
            kết quả.
          </DialogDescription>
        </DialogHeader>

        {/* Excel Spreadsheet View */}
        <div className="flex-1 overflow-auto p-3 sm:p-5">
          <div className="border rounded-md shadow-xs bg-background">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-[50px] text-center font-bold">#</TableHead>
                  <TableHead className="w-[280px] font-bold">Nội Dung Hoạt Động *</TableHead>
                  <TableHead className="w-[145px] font-bold">Ngày Diễn Ra *</TableHead>
                  <TableHead className="w-[110px] font-bold">Giờ Bắt Đầu</TableHead>
                  <TableHead className="w-[110px] font-bold">Giờ Kết Thúc</TableHead>
                  <TableHead className="w-[100px] font-bold">Quân Số</TableHead>
                  <TableHead className="font-bold">Kết Quả / Đánh Giá</TableHead>
                  <TableHead className="w-[80px] text-center font-bold">Thao tác</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={row.id} className="hover:bg-muted/30">
                    <TableCell className="text-center font-medium text-xs text-muted-foreground">
                      {index + 1}
                    </TableCell>

                    {/* Activity Content */}
                    <TableCell>
                      <Input
                        placeholder="Nhập nội dung hoạt động..."
                        value={row.noi_dung}
                        onChange={(e) => handleUpdateRow(row.id, "noi_dung", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </TableCell>

                    {/* Date */}
                    <TableCell>
                      <Input
                        type="date"
                        value={row.ngay_dien_ra}
                        onChange={(e) => handleUpdateRow(row.id, "ngay_dien_ra", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </TableCell>

                    {/* Start Time */}
                    <TableCell>
                      <Input
                        type="time"
                        value={row.gio_bat_dau}
                        onChange={(e) => handleUpdateRow(row.id, "gio_bat_dau", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </TableCell>

                    {/* End Time */}
                    <TableCell>
                      <Input
                        type="time"
                        value={row.gio_ket_thuc}
                        onChange={(e) => handleUpdateRow(row.id, "gio_ket_thuc", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </TableCell>

                    {/* Participants */}
                    <TableCell>
                      <Input
                        type="number"
                        placeholder="Số lượng..."
                        value={row.quan_so}
                        onChange={(e) => handleUpdateRow(row.id, "quan_so", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </TableCell>

                    {/* Result */}
                    <TableCell>
                      <Input
                        placeholder="Ví dụ: Đạt loại Giỏi, 100% quân số..."
                        value={row.ket_qua}
                        onChange={(e) => handleUpdateRow(row.id, "ket_qua", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Nhân bản hàng này"
                          onClick={() => handleDuplicateRow(index)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          title="Xóa hàng này"
                          onClick={() => handleRemoveRow(row.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between mt-3 text-xs">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAddRow}
              className="border-dashed hover:border-primary hover:text-primary"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />+ Thêm hàng mới
            </Button>
            <div className="text-muted-foreground">
              Đã tạo <span className="font-bold text-foreground">{rows.length}</span> hàng đăng ký
            </div>
          </div>
        </div>

        <DialogFooter className="p-4 border-t bg-muted/20 gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy Bỏ
          </Button>
          <Button
            onClick={handleSaveAll}
            className="bg-primary text-primary-foreground font-semibold"
          >
            Lưu Tất Cả ({rows.length} Hàng)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
