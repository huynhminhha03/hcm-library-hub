import { useState, useEffect } from "react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UnitTreeSelect } from "@/components/unit-tree-select";
import { db, type DonVi } from "@/lib/db";
import { generateUUID } from "@/lib/utils";
import { toast } from "sonner";
import { Plus, Trash2, Save, FileSpreadsheet, Copy } from "lucide-react";
import { format } from "date-fns";

interface ExcelRowItem {
  id: string;
  ten_bao: string;
  bao_id: string | null;
  ngay_dang_ky: string;
  selectedUnits: string[];
}

interface ExcelCapPhatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  baos: { id: string; ten_bao: string }[];
  units: DonVi[];
  onSuccess: () => void;
}

export function ExcelCapPhatDialog({
  open,
  onOpenChange,
  baos,
  units,
  onSuccess,
}: ExcelCapPhatDialogProps) {
  const today = format(new Date(), "yyyy-MM-dd");

  const createDefaultRow = (): ExcelRowItem => ({
    id: generateUUID(),
    ten_bao: baos[0]?.ten_bao || "",
    bao_id: baos[0]?.id || null,
    ngay_dang_ky: today,
    selectedUnits: [],
  });

  const [rows, setRows] = useState<ExcelRowItem[]>([
    createDefaultRow(),
    createDefaultRow(),
    createDefaultRow(),
  ]);

  // Sync initial rows when dialog opens or baos loads
  useEffect(() => {
    if (open && baos.length > 0) {
      setRows((prev) =>
        prev.map((r) => {
          if (!r.ten_bao && !r.bao_id) {
            return {
              ...r,
              bao_id: baos[0].id,
              ten_bao: baos[0].ten_bao,
            };
          }
          return r;
        }),
      );
    }
  }, [open, baos]);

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
      selectedUnits: [...target.selectedUnits],
    };
    setRows((prev) => [...prev.slice(0, index + 1), duplicated, ...prev.slice(index + 1)]);
  };

  // Remove a row
  const handleRemoveRow = (id: string) => {
    if (rows.length === 1) {
      toast.error("Bảng đăng ký cần có ít nhất 1 hàng dữ liệu.");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Update field for a row
  const handleUpdateRow = (
    id: string,
    field: keyof ExcelRowItem,
    val: string | string[] | null,
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "bao_id") {
          if (val === "custom") {
            return {
              ...r,
              bao_id: null,
              ten_bao: "",
            };
          }
          const selectedBao = baos.find((b) => b.id === val);
          return {
            ...r,
            bao_id: val as string,
            ten_bao: selectedBao ? selectedBao.ten_bao : r.ten_bao,
          };
        }
        return { ...r, [field]: val };
      }),
    );
  };

  // Batch save all rows to IndexedDB
  const handleSaveAll = async () => {
    // Validate rows
    const invalidRowIndex = rows.findIndex(
      (r) => !r.ten_bao.trim() || r.selectedUnits.length === 0,
    );
    if (invalidRowIndex !== -1) {
      toast.error(
        `Hàng thứ ${invalidRowIndex + 1} chưa chọn Tên đầu báo hoặc chưa chọn Đơn vị được cấp phát.`,
      );
      return;
    }

    try {
      // Flatten rows so each unit selection generates a database record
      const itemsToInsert: Record<string, unknown>[] = [];

      for (const row of rows) {
        for (const unitName of row.selectedUnits) {
          itemsToInsert.push({
            id: generateUUID(),
            ten_bao: row.ten_bao.trim(),
            bao_id: row.bao_id,
            don_vi: unitName,
            ngay_dang_ky: row.ngay_dang_ky,
          });
        }
      }

      await db.from("cap_phat_bao").insert(itemsToInsert);
      toast.success(`Đã lưu thành công ${itemsToInsert.length} mục cấp phát báo!`);

      // Reset & notify
      setRows([createDefaultRow(), createDefaultRow()]);
      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error("Lỗi khi lưu dữ liệu đăng ký: " + (err as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-4 sm:p-5 pb-3 border-b">
          <DialogTitle className="text-base sm:text-xl font-bold flex items-center gap-2 text-primary pr-6">
            <FileSpreadsheet className="h-5 w-5 shrink-0" />
            <span>Đăng ký Cấp phát Báo hàng loạt (Dạng Excel Nằm Ngang)</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Nhập nhanh danh sách các đầu báo và chọn đơn vị được cấp phát.
          </DialogDescription>
        </DialogHeader>

        {/* Excel Spreadsheet View */}
        <div className="flex-1 overflow-auto p-3 sm:p-5">
          <div className="border rounded-md shadow-xs bg-background">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-[50px] text-center font-bold">#</TableHead>
                  <TableHead className="w-[240px] font-bold">Tên Đầu Báo</TableHead>
                  <TableHead className="w-[160px] font-bold">Ngày Đăng Ký</TableHead>
                  <TableHead className="font-bold">Đơn Vị Được Cấp Phát</TableHead>
                  <TableHead className="w-[80px] text-center font-bold">Thao tác</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {rows.map((row, index) => {
                  const isCustomInput = !row.bao_id || row.bao_id === "custom";
                  const selectValue = row.bao_id ? row.bao_id : "custom";

                  return (
                    <TableRow key={row.id} className="hover:bg-muted/30">
                      <TableCell className="text-center font-medium text-xs text-muted-foreground">
                        {index + 1}
                      </TableCell>

                      {/* Newspaper Select & Custom Input */}
                      <TableCell>
                        <div className="space-y-1.5 py-1">
                          <Select
                            value={selectValue}
                            onValueChange={(val) => handleUpdateRow(row.id, "bao_id", val)}
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue placeholder="Chọn đầu báo..." />
                            </SelectTrigger>
                            <SelectContent>
                              {baos.map((b) => (
                                <SelectItem key={b.id} value={b.id} className="text-xs">
                                  {b.ten_bao}
                                </SelectItem>
                              ))}
                              <SelectItem
                                value="custom"
                                className="text-xs italic text-muted-foreground"
                              >
                                + Tự nhập tên báo khác...
                              </SelectItem>
                            </SelectContent>
                          </Select>

                          {isCustomInput && (
                            <Input
                              placeholder="Nhập tên báo tự do..."
                              value={row.ten_bao}
                              onChange={(e) => handleUpdateRow(row.id, "ten_bao", e.target.value)}
                              className="h-8 text-xs bg-muted/20"
                            />
                          )}
                        </div>
                      </TableCell>

                      {/* Date Picker */}
                      <TableCell>
                        <Input
                          type="date"
                          value={row.ngay_dang_ky}
                          onChange={(e) => handleUpdateRow(row.id, "ngay_dang_ky", e.target.value)}
                          className="h-9 text-xs"
                        />
                      </TableCell>

                      {/* Unit Picker */}
                      <TableCell>
                        <UnitTreeSelect
                          units={units}
                          value={row.selectedUnits}
                          onChange={(selected) =>
                            handleUpdateRow(row.id, "selectedUnits", selected)
                          }
                          placeholder="Chọn đơn vị được cấp phát..."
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
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            title="Xóa hàng này"
                            onClick={() => handleRemoveRow(row.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <Button variant="outline" size="sm" onClick={handleAddRow} className="gap-1.5 text-xs">
              <Plus className="h-4 w-4" />+ Thêm hàng mới
            </Button>
            <span className="text-xs text-muted-foreground">
              Đã tạo <strong>{rows.length}</strong> hàng đăng ký
            </span>
          </div>
        </div>

        <DialogFooter className="p-4 border-t bg-muted/30">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy Bỏ
          </Button>
          <Button onClick={handleSaveAll} className="gap-2 bg-primary">
            <Save className="h-4 w-4" />
            Lưu Tất Cả ({rows.length} Hàng)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
