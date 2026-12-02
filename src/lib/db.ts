import { supabase } from "@/integrations/supabase/client";
import { generateUUID } from "@/lib/utils";

export const LEGACY_IDB_NAME = "HCM_Library_Hub_DB";
export const LEGACY_IDB_VERSION = 3;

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

export type TableName = (typeof STORES)[number] | "thuyet_minh_videos" | "admin_config";

export type DonVi = {
  id: string;
  ten: string;
  created_at?: string;
  updated_at?: string;
};

export const INITIAL_DON_VI_DATA: DonVi[] = [
  { id: "00000000-0000-4000-8000-000000000101", ten: "Đại đội 1" },
  { id: "00000000-0000-4000-8000-000000000102", ten: "Đại đội 2" },
  { id: "00000000-0000-4000-8000-000000000103", ten: "Đại đội 3" },
  { id: "00000000-0000-4000-8000-000000000104", ten: "Đại đội 4" },
];

export type ViTri = {
  id: string;
  ten: string;
  ghi_chu?: string | null;
  created_at?: string;
  updated_at?: string;
};

export const INITIAL_VI_TRI_DATA: ViTri[] = [
  { id: "00000000-0000-4000-8000-000000000001", ten: "Tủ 1 - Tầng 1" },
  { id: "00000000-0000-4000-8000-000000000002", ten: "Tủ 1 - Tầng 2" },
  { id: "00000000-0000-4000-8000-000000000003", ten: "Tủ 2 - Tầng 1" },
  { id: "00000000-0000-4000-8000-000000000004", ten: "Kệ Bác Hồ" },
  { id: "00000000-0000-4000-8000-000000000005", ten: "Tủ sách Truyền thống" },
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeRecordForSupabase(
  item: Record<string, unknown>,
  options?: { ensureId?: boolean },
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(item)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  if (options?.ensureId) {
    if (typeof cleaned.id !== "string" || !UUID_REGEX.test(cleaned.id)) {
      cleaned.id = generateUUID();
    }
  } else if (typeof cleaned.id === "string" && !UUID_REGEX.test(cleaned.id)) {
    delete cleaned.id;
  }
  return cleaned;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromTable(tableName: TableName): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (supabase.from as any)(tableName);
}

export async function getAllFromStore<T = Record<string, unknown>>(
  tableName: TableName,
): Promise<T[]> {
  const { data, error } = await fromTable(tableName).select("*");
  if (error) throw error;
  return (data as T[]) || [];
}

class SupabaseQueryBuilder<T = Record<string, unknown>> {
  private tableName: TableName;
  private columns: string;
  private options?: { count?: "exact"; head?: boolean };
  private sortConfigs: { key: string; ascending: boolean }[] = [];

  constructor(tableName: TableName, columns = "*", options?: { count?: "exact"; head?: boolean }) {
    this.tableName = tableName;
    this.columns = columns || "*";
    this.options = options;
  }

  order(key: string, options?: { ascending?: boolean }) {
    this.sortConfigs.push({
      key,
      ascending: options?.ascending !== false,
    });
    return this;
  }

  async execute(): Promise<{
    data: T[] | null;
    count: number | null;
    error: Error | null;
  }> {
    try {
      let query = fromTable(this.tableName).select(this.columns, this.options);
      for (const sort of this.sortConfigs) {
        query = query.order(sort.key, { ascending: sort.ascending });
      }
      const { data, count, error } = await query;
      if (error) {
        return { data: null, count: 0, error: new Error(error.message) };
      }
      return {
        data: (data as T[] | null) ?? null,
        count: count ?? (Array.isArray(data) ? data.length : 0),
        error: null,
      };
    } catch (err) {
      return {
        data: null,
        count: 0,
        error: err instanceof Error ? err : new Error("Lỗi truy vấn Supabase"),
      };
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
        return new SupabaseQueryBuilder(tableName, columns, options);
      },
      order: (key: string, options?: { ascending?: boolean }) => {
        return new SupabaseQueryBuilder(tableName).order(key, options);
      },
      insert: async (itemOrItems: Record<string, unknown> | Record<string, unknown>[]) => {
        try {
          const items = (Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems]).map((item) =>
            normalizeRecordForSupabase(item, { ensureId: true }),
          );
          const { data, error } = await fromTable(tableName).insert(items).select();
          if (error) return { data: null, error: new Error(error.message) };
          return { data, error: null };
        } catch (err) {
          return {
            data: null,
            error: err instanceof Error ? err : new Error("Lỗi thêm dữ liệu lên Supabase"),
          };
        }
      },
      update: (updatePayload: Record<string, unknown>) => {
        const cleanedPayload = normalizeRecordForSupabase(updatePayload, { ensureId: false });
        delete cleanedPayload.id;
        delete cleanedPayload.created_at;

        return {
          eq: async (field: string, value: unknown) => {
            try {
              const { error } = await fromTable(tableName).update(cleanedPayload).eq(field, value);
              return { error: error ? new Error(error.message) : null };
            } catch (err) {
              return {
                error: err instanceof Error ? err : new Error("Lỗi cập nhật dữ liệu trên Supabase"),
              };
            }
          },
        };
      },
      delete: () => {
        return {
          eq: async (field: string, value: unknown) => {
            try {
              const { error } = await fromTable(tableName).delete().eq(field, value);
              return { error: error ? new Error(error.message) : null };
            } catch (err) {
              return {
                error: err instanceof Error ? err : new Error("Lỗi xoá dữ liệu trên Supabase"),
              };
            }
          },
        };
      },
      upsert: async (
        itemOrItems: Record<string, unknown> | Record<string, unknown>[],
        options?: { onConflict?: string },
      ) => {
        try {
          const rawItems = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
          const conflictField = options?.onConflict;

          // Native unique constraints in Postgres schema
          if (!conflictField || conflictField === "id" || conflictField === "ten") {
            const normalized = rawItems.map((item) =>
              normalizeRecordForSupabase(item, { ensureId: true }),
            );
            const { data, error } = await fromTable(tableName)
              .upsert(normalized, conflictField ? { onConflict: conflictField } : undefined)
              .select();
            if (error) return { data: null, error: new Error(error.message) };
            return { data, error: null };
          }

          // Fallback emulation for non-unique conflict columns such as "stt"
          const { data: existingRows, error: fetchErr } = await fromTable(tableName).select("*");
          if (fetchErr) return { data: null, error: new Error(fetchErr.message) };

          const existingList = (existingRows as Record<string, unknown>[]) || [];
          const toInsert: Record<string, unknown>[] = [];
          const results: Record<string, unknown>[] = [];

          for (const item of rawItems) {
            const match = existingList.find((ex) => ex[conflictField] === item[conflictField]);
            if (match && typeof match.id === "string") {
              const updateData = normalizeRecordForSupabase(item, { ensureId: false });
              delete updateData.id;
              const { data: updated, error: updErr } = await fromTable(tableName)
                .update(updateData)
                .eq("id", match.id)
                .select()
                .single();
              if (updErr) return { data: null, error: new Error(updErr.message) };
              if (updated) results.push(updated as Record<string, unknown>);
            } else {
              toInsert.push(normalizeRecordForSupabase(item, { ensureId: true }));
            }
          }

          if (toInsert.length > 0) {
            const { data: inserted, error: insErr } = await fromTable(tableName)
              .insert(toInsert)
              .select();
            if (insErr) return { data: null, error: new Error(insErr.message) };
            if (Array.isArray(inserted)) {
              results.push(...(inserted as Record<string, unknown>[]));
            }
          }

          return { data: results, error: null };
        } catch (err) {
          return {
            data: null,
            error: err instanceof Error ? err : new Error("Lỗi đồng bộ dữ liệu lên Supabase"),
          };
        }
      },
    };
  },
};

// Legacy IndexedDB migration helper (one-time local -> Supabase sync)
async function readLegacyStore(
  dbInst: IDBDatabase,
  storeName: string,
): Promise<Record<string, unknown>[]> {
  if (!dbInst.objectStoreNames.contains(storeName)) return [];
  return new Promise((resolve) => {
    const tx = dbInst.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as Record<string, unknown>[]) || []);
    req.onerror = () => resolve([]);
  });
}

async function openLegacyIndexedDbIfPresent(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") return null;
  if (typeof indexedDB.databases === "function") {
    const dbs = await indexedDB.databases().catch(() => []);
    if (!dbs.some((d) => d.name === LEGACY_IDB_NAME)) {
      return null;
    }
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(LEGACY_IDB_NAME, LEGACY_IDB_VERSION);
    req.onupgradeneeded = () => {
      // Do not create empty stores if database wasn't initialized
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function migrateLegacyIndexedDbToSupabase(): Promise<{
  migratedCounts: Record<string, number>;
  totalMigrated: number;
}> {
  const dbInst = await openLegacyIndexedDbIfPresent();
  if (!dbInst) {
    return { migratedCounts: {}, totalMigrated: 0 };
  }

  const migratedCounts: Record<string, number> = {};
  let totalMigrated = 0;

  try {
    for (const store of STORES) {
      const legacyRows = await readLegacyStore(dbInst, store);
      if (legacyRows.length === 0) continue;

      const conflictKey = store === "don_vi" || store === "vi_tri" ? "ten" : "id";
      const normalized = legacyRows.map((row) =>
        normalizeRecordForSupabase(row, { ensureId: true }),
      );
      const { error } = await db.from(store).upsert(normalized, { onConflict: conflictKey });
      if (error) throw error;

      migratedCounts[store] = normalized.length;
      totalMigrated += normalized.length;
    }
  } finally {
    dbInst.close();
  }

  return { migratedCounts, totalMigrated };
}
