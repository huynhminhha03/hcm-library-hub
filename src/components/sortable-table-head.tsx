import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SortConfig } from "@/lib/sort";
import { cn } from "@/lib/utils";

interface SortableTableHeadProps<K extends string> {
  label: string;
  sortKey: K;
  sort: SortConfig<K> | null;
  onSort: (key: K) => void;
  className?: string;
  align?: "left" | "center" | "right";
}

export function SortableTableHead<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  className,
  align = "left",
}: SortableTableHeadProps<K>) {
  const isActive = sort?.key === sortKey;
  const direction = isActive ? sort.direction : null;

  return (
    <TableHead className={cn("select-none", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1.5 font-bold hover:text-primary transition-colors cursor-pointer w-full",
          align === "center" && "justify-center",
          align === "right" && "justify-end",
          isActive && "text-primary",
        )}
        title={`Sắp xếp theo ${label}`}
      >
        <span>{label}</span>
        {direction === "asc" ? (
          <ArrowUp className="h-3.5 w-3.5 shrink-0" />
        ) : direction === "desc" ? (
          <ArrowDown className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-45" />
        )}
      </button>
    </TableHead>
  );
}

export interface SortOption<K extends string> {
  key: K;
  label: string;
}

interface SortSelectControlProps<K extends string> {
  options: SortOption<K>[];
  sort: SortConfig<K> | null;
  onChangeSort: (next: SortConfig<K> | null) => void;
  className?: string;
}

export function SortSelectControl<K extends string>({
  options,
  sort,
  onChangeSort,
  className,
}: SortSelectControlProps<K>) {
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Select
        value={sort?.key ?? "default"}
        onValueChange={(val) => {
          if (val === "default") {
            onChangeSort(null);
          } else {
            onChangeSort({
              key: val as K,
              direction: sort?.key === val ? sort.direction : "asc",
            });
          }
        }}
      >
        <SelectTrigger className="h-7 sm:h-8 text-xs bg-background min-w-[130px] sm:w-[155px]">
          <SelectValue placeholder="Sắp xếp..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">Mặc định</SelectItem>
          {options.map((opt) => (
            <SelectItem key={opt.key} value={opt.key}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {sort && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 sm:h-8 sm:w-8 shrink-0 bg-background"
          title={sort.direction === "asc" ? "Tăng dần (bấm để đổi)" : "Giảm dần (bấm để đổi)"}
          onClick={() =>
            onChangeSort({
              key: sort.key,
              direction: sort.direction === "asc" ? "desc" : "asc",
            })
          }
        >
          {sort.direction === "asc" ? (
            <ArrowUp className="h-3.5 w-3.5 text-primary" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5 text-primary" />
          )}
        </Button>
      )}
    </div>
  );
}
