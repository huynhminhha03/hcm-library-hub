import { useState, useMemo } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ChevronDown, Building2, Search } from "lucide-react";
import type { DonVi } from "@/lib/db";

interface UnitTreeSelectProps {
  units: DonVi[];
  value: string[]; // List of selected unit names (e.g., ["Đại đội 1", "Đại đội 2"])
  onChange: (selected: string[]) => void;
  placeholder?: string;
  className?: string;
}

export function UnitTreeSelect({
  units,
  value = [],
  onChange,
  placeholder = "Chọn đơn vị được cấp phát...",
  className = "",
}: UnitTreeSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  // Filtered unit list
  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return units;
    return units.filter((u) => u.ten.toLowerCase().includes(q));
  }, [units, search]);

  // Toggle individual unit selection
  const handleToggleUnit = (unitName: string, checked: boolean) => {
    let nextValue = [...value];
    if (checked) {
      if (!nextValue.includes(unitName)) {
        nextValue.push(unitName);
      }
    } else {
      nextValue = nextValue.filter((name) => name !== unitName);
    }
    onChange(nextValue);
  };

  // Select all filtered units
  const handleSelectAll = () => {
    const allNames = Array.from(new Set([...value, ...filteredUnits.map((u) => u.ten)]));
    onChange(allNames);
  };

  // Clear all selections
  const handleClearAll = () => {
    onChange([]);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={`w-full justify-between font-normal text-left h-auto min-h-10 py-2 px-3 ${className}`}
        >
          <div className="flex flex-wrap items-center gap-1.5 overflow-hidden">
            <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
            {value.length === 0 ? (
              <span className="text-muted-foreground text-sm">{placeholder}</span>
            ) : (
              <div className="flex flex-wrap gap-1 max-w-full">
                {value.map((item, idx) => (
                  <Badge key={idx} variant="secondary" className="text-xs font-normal">
                    {item}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50 ml-2" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(320px,calc(100vw-2rem))] p-0" align="start">
        {/* Header & Controls */}
        <div className="p-2 border-b flex items-center justify-between bg-muted/40">
          <span className="text-xs font-semibold text-muted-foreground">
            Danh sách đơn vị ({value.length}/{units.length})
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSelectAll}
              className="h-6 text-[11px] px-1.5"
            >
              Chọn tất cả
            </Button>
            <span className="text-muted-foreground text-[10px]">•</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearAll}
              className="h-6 text-[11px] px-1.5 text-destructive hover:text-destructive"
            >
              Xóa chọn
            </Button>
          </div>
        </div>

        {/* Search Input */}
        <div className="p-2 border-b">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Tìm tên đơn vị..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>
        </div>

        {/* Units Checkbox List */}
        <div className="max-h-[260px] overflow-y-auto p-2 space-y-1">
          {filteredUnits.map((unit) => {
            const isChecked = value.includes(unit.ten);
            return (
              <div
                key={unit.id}
                className="flex items-center space-x-2 py-1.5 px-2 hover:bg-accent/50 rounded-md transition-colors"
              >
                <Checkbox
                  id={`unit-${unit.id}`}
                  checked={isChecked}
                  onCheckedChange={(checked) => handleToggleUnit(unit.ten, checked === true)}
                />
                <label
                  htmlFor={`unit-${unit.id}`}
                  className="text-xs cursor-pointer text-foreground font-medium flex-1 select-none"
                >
                  {unit.ten}
                </label>
              </div>
            );
          })}

          {filteredUnits.length === 0 && (
            <div className="text-center py-6 text-xs text-muted-foreground">
              Chưa có đơn vị nào phù hợp.
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
