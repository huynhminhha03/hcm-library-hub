export type SortDirection = "asc" | "desc";

export interface SortConfig<K extends string = string> {
  key: K;
  direction: SortDirection;
}

export type SortValue = string | number | boolean | null | undefined;

export function toggleSort<K extends string>(
  current: SortConfig<K> | null,
  key: K,
): SortConfig<K> | null {
  if (!current || current.key !== key) {
    return { key, direction: "asc" };
  }
  if (current.direction === "asc") {
    return { key, direction: "desc" };
  }
  return null;
}

function isEmptySortValue(v: SortValue): boolean {
  return v === null || v === undefined || (typeof v === "string" && v.trim() === "");
}

export function compareSortValues(a: SortValue, b: SortValue, direction: SortDirection): number {
  const aEmpty = isEmptySortValue(a);
  const bEmpty = isEmptySortValue(b);

  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  let cmp = 0;
  if (typeof a === "number" && typeof b === "number") {
    cmp = a - b;
  } else if (typeof a === "boolean" && typeof b === "boolean") {
    cmp = Number(a) - Number(b);
  } else {
    cmp = String(a).localeCompare(String(b), "vi", {
      numeric: true,
      sensitivity: "base",
    });
  }

  return direction === "asc" ? cmp : -cmp;
}

export function sortItems<T, K extends string>(
  items: T[],
  sort: SortConfig<K> | null,
  getters: Record<K, (item: T) => SortValue>,
): T[] {
  if (!sort) return items;
  const getter = getters[sort.key];
  if (!getter) return items;

  return [...items].sort((a, b) => compareSortValues(getter(a), getter(b), sort.direction));
}
