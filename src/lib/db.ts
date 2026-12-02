import { generateUUID } from "@/lib/utils";

export const DB_NAME = "HCM_Library_Hub_DB";
export const DB_VERSION = 3;

export const STORES = [
  "bao",
  "books",
  "cap_phat_bao",
  "hoat_dong",
  "muon_tra",
  "phat_thanh",
  "vat_tu",
  "don_vi",
  "vi_tri",
] as const;

export type TableName = (typeof STORES)[number];

export type DonVi = {
  id: string;
  ten: string;
  created_at?: string;
};

export const INITIAL_DON_VI_DATA: DonVi[] = [
  { id: "dd-1", ten: "Đại đội 1" },
  { id: "dd-2", ten: "Đại đội 2" },
  { id: "dd-3", ten: "Đại đội 3" },
  { id: "dd-4", ten: "Đại đội 4" },
];

export type ViTri = {
  id: string;
  ten: string;
  ghi_chu?: string;
  created_at?: string;
};

export const INITIAL_VI_TRI_DATA: ViTri[] = [
  { id: "vt-1", ten: "Tủ 1 - Tầng 1" },
  { id: "vt-2", ten: "Tủ 1 - Tầng 2" },
  { id: "vt-3", ten: "Tủ 2 - Tầng 1" },
  { id: "vt-4", ten: "Kệ Bác Hồ" },
  { id: "vt-5", ten: "Tủ sách Truyền thống" },
];

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("IndexedDB is only available in browser environment"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const dbInst = request.result;
      STORES.forEach((storeName) => {
        if (!dbInst.objectStoreNames.contains(storeName)) {
          dbInst.createObjectStore(storeName, { keyPath: "id" });
        }
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllFromStore<T = Record<string, unknown>>(
  storeName: TableName,
): Promise<T[]> {
  const dbInst = await openDB();
  return new Promise((resolve, reject) => {
    const tx = dbInst.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function putToStore<T = Record<string, unknown>>(
  storeName: TableName,
  item: Record<string, unknown>,
): Promise<T> {
  const dbInst = await openDB();
  const now = new Date().toISOString();
  const record = {
    id: (item.id as string) || generateUUID(),
    created_at: (item.created_at as string) || now,
    updated_at: now,
    ...item,
  };
  return new Promise((resolve, reject) => {
    const tx = dbInst.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.put(record);
    req.onsuccess = () => resolve(record as T);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteFromStore(storeName: TableName, id: string): Promise<void> {
  const dbInst = await openDB();
  return new Promise((resolve, reject) => {
    const tx = dbInst.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearStore(storeName: TableName): Promise<void> {
  const dbInst = await openDB();
  return new Promise((resolve, reject) => {
    const tx = dbInst.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

class QueryBuilder<T extends Record<string, unknown> = Record<string, unknown>> {
  private tableName: TableName;
  private sortConfigs: { key: string; ascending: boolean }[] = [];
  private options?: { count?: "exact"; head?: boolean };

  constructor(tableName: TableName, options?: { count?: "exact"; head?: boolean }) {
    this.tableName = tableName;
    this.options = options;
  }

  order(key: string, options?: { ascending?: boolean }) {
    this.sortConfigs.push({
      key,
      ascending: options?.ascending !== false,
    });
    return this;
  }

  private applySort(items: T[]): T[] {
    if (this.sortConfigs.length === 0) return items;
    return [...items].sort((a, b) => {
      for (const { key, ascending } of this.sortConfigs) {
        const valA = a[key];
        const valB = b[key];
        if (valA === valB) continue;
        if (valA === undefined || valA === null) return 1;
        if (valB === undefined || valB === null) return -1;
        if (typeof valA === "number" && typeof valB === "number") {
          return ascending ? valA - valB : valB - valA;
        }
        const strA = String(valA);
        const strB = String(valB);
        const cmp = strA.localeCompare(strB, "vi");
        if (cmp !== 0) return ascending ? cmp : -cmp;
      }
      return 0;
    });
  }

  async execute(): Promise<{
    data: T[] | null;
    count: number | null;
    error: Error | null;
  }> {
    try {
      const rawData = await getAllFromStore<T>(this.tableName);
      const sortedData = this.applySort(rawData);
      if (this.options?.head) {
        return { data: null, count: sortedData.length, error: null };
      }
      return { data: sortedData, count: sortedData.length, error: null };
    } catch (err: unknown) {
      return { data: null, count: 0, error: err as Error };
    }
  }

  then<
    TResult1 = {
      data: T[] | null;
      count: number | null;
      error: Error | null;
    },
    TResult2 = never,
  >(
    onfulfilled?:
      | ((value: {
          data: T[] | null;
          count: number | null;
          error: Error | null;
        }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export const db = {
  from: (tableName: TableName) => {
    return {
      select: (columns?: string, options?: { count?: "exact"; head?: boolean }) => {
        return new QueryBuilder(tableName, options);
      },
      order: (key: string, options?: { ascending?: boolean }) => {
        return new QueryBuilder(tableName).order(key, options);
      },
      insert: async (itemOrItems: Record<string, unknown> | Record<string, unknown>[]) => {
        try {
          const items = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
          const results = [];
          for (const item of items) {
            const saved = await putToStore(tableName, item);
            results.push(saved);
          }
          return { data: results, error: null };
        } catch (err: unknown) {
          return { data: null, error: err as Error };
        }
      },
      update: (updatePayload: Record<string, unknown>) => {
        return {
          eq: async (field: string, value: unknown) => {
            try {
              if (field !== "id") {
                const items = await getAllFromStore(tableName);
                for (const item of items) {
                  if (item[field] === value) {
                    await putToStore(tableName, { ...item, ...updatePayload });
                  }
                }
              } else {
                const items = await getAllFromStore(tableName);
                const existing = items.find((i) => i.id === value);
                if (existing) {
                  await putToStore(tableName, {
                    ...existing,
                    ...updatePayload,
                  });
                } else {
                  await putToStore(tableName, {
                    id: value,
                    ...updatePayload,
                  });
                }
              }
              return { error: null };
            } catch (err: unknown) {
              return { error: err as Error };
            }
          },
        };
      },
      delete: () => {
        return {
          eq: async (field: string, value: unknown) => {
            try {
              if (field === "id") {
                await deleteFromStore(tableName, String(value));
              } else {
                const items = await getAllFromStore(tableName);
                for (const item of items) {
                  if (item[field] === value) {
                    await deleteFromStore(tableName, item.id as string);
                  }
                }
              }
              return { error: null };
            } catch (err: unknown) {
              return { error: err as Error };
            }
          },
        };
      },
      upsert: async (
        itemOrItems: Record<string, unknown> | Record<string, unknown>[],
        options?: { onConflict?: string },
      ) => {
        try {
          const items = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
          const onConflictField = options?.onConflict || "stt";
          const existingItems = await getAllFromStore(tableName);
          const results = [];
          for (const item of items) {
            const existing = existingItems.find(
              (ex) => ex[onConflictField] === item[onConflictField],
            );
            const recordToSave = {
              ...(existing || {}),
              ...item,
            };
            const saved = await putToStore(tableName, recordToSave);
            results.push(saved);
          }
          return { data: results, error: null };
        } catch (err: unknown) {
          return { data: null, error: err as Error };
        }
      },
    };
  },
};
