import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db, ViTri, INITIAL_VI_TRI_DATA } from "@/lib/db";
import { generateUUID } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapPin, Plus, Pencil, Trash2, Check, X, ChevronDown, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface ViTriSelectProps {
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  placeholder?: string;
  className?: string;
}

export function ViTriSelect({
  value,
  onChange,
  placeholder = "Chọn vị trí lưu trữ...",
  className = "",
}: ViTriSelectProps) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const { data: viTriList = [] } = useQuery({
    queryKey: ["vi_tri"],
    queryFn: async () => {
      const { data, error } = await db.from("vi_tri").select("*").order("ten");
      if (error) throw error;
      let list = (data as ViTri[]) || [];
      if (list.length === 0) {
        // seed initial vi_tri if empty
        const inserted: ViTri[] = [];
        for (const item of INITIAL_VI_TRI_DATA) {
          const res = await db.from("vi_tri").insert(item);
          if (res.data && res.data[0]) inserted.push(res.data[0] as unknown as ViTri);
        }
        if (inserted.length > 0) return inserted;
      }
      return list;
    },
  });

  const filteredList = viTriList.filter((item) =>
    item.ten.toLowerCase().includes(search.trim().toLowerCase()),
  );

  async function handleAdd() {
    const trimmed = newName.trim();
    if (!trimmed) return toast.error("Vui lòng nhập tên vị trí");
    if (viTriList.some((vt) => vt.ten.toLowerCase() === trimmed.toLowerCase())) {
      return toast.error("Vị trí này đã tồn tại");
    }
    const newItem = { id: generateUUID(), ten: trimmed };
    const { error } = await db.from("vi_tri").insert(newItem);
    if (error) return toast.error(error.message);

    toast.success(`Đã thêm vị trí "${trimmed}"`);
    setNewName("");
    setIsAdding(false);
    qc.invalidateQueries({ queryKey: ["vi_tri"] });
    onChange(trimmed);
  }

  async function handleSaveEdit(id: string) {
    const trimmed = editName.trim();
    if (!trimmed) return toast.error("Vui lòng nhập tên vị trí");
    const oldItem = viTriList.find((v) => v.id === id);
    const { error } = await db.from("vi_tri").update({ ten: trimmed }).eq("id", id);
    if (error) return toast.error(error.message);

    toast.success("Đã cập nhật vị trí");
    if (oldItem && value === oldItem.ten) {
      onChange(trimmed);
    }
    setEditingId(null);
    setEditName("");
    qc.invalidateQueries({ queryKey: ["vi_tri"] });
  }

  async function handleDelete(id: string, name: string) {
    const { error } = await db.from("vi_tri").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Đã xoá vị trí "${name}"`);
    if (value === name) {
      onChange(null);
    }
    qc.invalidateQueries({ queryKey: ["vi_tri"] });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={`w-full justify-between font-normal bg-background h-10 ${className}`}
        >
          <span className="flex items-center gap-2 truncate">
            <MapPin className="h-4 w-4 shrink-0 text-primary" />
            {value ? (
              <span className="font-medium text-foreground">{value}</span>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(320px,calc(100vw-2rem))] p-2 shadow-lg" align="start">
        <div className="text-xs font-semibold text-muted-foreground px-2 py-1 flex items-center justify-between border-b pb-2 mb-1.5">
          <span className="flex items-center gap-1.5 text-foreground font-bold">
            <MapPin className="h-3.5 w-3.5 text-primary" />
            Quản lý vị trí lưu trữ
          </span>
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
            {viTriList.length} vị trí
          </Badge>
        </div>

        {/* Quick Search */}
        {viTriList.length > 4 && (
          <div className="relative mb-2 px-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Tìm nhanh vị trí..."
              className="pl-8 h-7 text-xs bg-muted/30"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}

        {/* Location List */}
        <div className="max-h-[200px] overflow-y-auto space-y-1 py-0.5 px-0.5">
          {value && (
            <div
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted rounded-md cursor-pointer italic border-b border-dashed mb-1 transition-colors"
            >
              <X className="h-3.5 w-3.5 text-rose-500" />
              <span>Bỏ chọn vị trí (Chưa xếp)</span>
            </div>
          )}

          {filteredList.length === 0 && !isAdding && (
            <p className="text-xs text-center text-muted-foreground py-3">
              {search ? "Không tìm thấy vị trí phù hợp" : "Chưa có vị trí nào"}
            </p>
          )}

          {filteredList.map((item) => {
            const isSelected = value === item.ten;
            const isEditingThis = editingId === item.id;

            if (isEditingThis) {
              return (
                <div key={item.id} className="flex items-center gap-1 p-1 bg-muted/80 rounded-md">
                  <Input
                    className="h-7 text-xs bg-background flex-1"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveEdit(item.id);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    autoFocus
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
                    onClick={() => handleSaveEdit(item.id)}
                    title="Lưu sửa"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:bg-muted shrink-0"
                    onClick={() => setEditingId(null)}
                    title="Huỷ"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className={`group flex items-center justify-between px-2 py-1.5 rounded-md text-xs cursor-pointer transition-colors ${
                  isSelected
                    ? "bg-primary/10 text-primary font-semibold border border-primary/20"
                    : "hover:bg-muted text-foreground"
                }`}
                onClick={() => {
                  onChange(item.ten);
                  setOpen(false);
                }}
              >
                <div className="flex items-center gap-2 truncate pr-2">
                  <MapPin
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? "text-primary" : "text-muted-foreground opacity-70"
                    }`}
                  />
                  <span className="truncate">{item.ten}</span>
                </div>
                <div
                  className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-muted-foreground hover:text-primary hover:bg-primary/10"
                    onClick={() => {
                      setEditingId(item.id);
                      setEditName(item.ten);
                    }}
                    title="Sửa vị trí"
                  >
                    <Pencil className="h-3 w-3" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={() => handleDelete(item.id, item.ten)}
                    title="Xoá vị trí"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add new inline form */}
        <div className="border-t pt-1.5 mt-1">
          {isAdding ? (
            <div className="space-y-1.5 p-2 bg-muted/40 rounded-md border">
              <div className="text-[11px] font-semibold text-foreground">Thêm vị trí mới:</div>
              <Input
                placeholder="Tên vị trí (vd: Tủ 3 - Kệ 2)"
                className="h-8 text-xs bg-background"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAdd();
                  if (e.key === "Escape") setIsAdding(false);
                }}
                autoFocus
              />
              <div className="flex items-center justify-end gap-1 pt-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs px-2"
                  onClick={() => setIsAdding(false)}
                >
                  Huỷ
                </Button>
                <Button size="sm" className="h-7 text-xs px-2.5" onClick={handleAdd}>
                  Lưu vị trí
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-xs text-primary font-medium h-8 hover:bg-primary/10 transition-colors"
              onClick={() => setIsAdding(true)}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Thêm vị trí mới
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
