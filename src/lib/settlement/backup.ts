// v1 전체 데이터 JSON 백업/복원. 복원은 전체 교체만 지원한다 (병합 없음).

import { STORE_KEY_PATHS, STORE_NAMES, type RecordStore, type StoreName } from "./recordStore.ts";

export const BACKUP_APP = "haircalc";
export const BACKUP_FORMAT = "v1";

export interface BackupData {
  app: typeof BACKUP_APP;
  format: typeof BACKUP_FORMAT;
  exportedAt: string;
  stores: Record<StoreName, unknown[]>;
}

export async function buildBackup(store: RecordStore): Promise<BackupData> {
  const entries = await Promise.all(
    STORE_NAMES.map(async (name) => [name, await store.getAll(name)] as const)
  );
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    stores: Object.fromEntries(entries) as Record<StoreName, unknown[]>,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 구조 검증. 통과하지 못하면 복원하지 않는다. v0.1 백업 파일은 형식이 달라 거부된다. */
export function validateBackup(data: unknown): data is BackupData {
  if (!isPlainObject(data)) return false;
  if (data.app !== BACKUP_APP || data.format !== BACKUP_FORMAT) return false;
  if (typeof data.exportedAt !== "string") return false;
  if (!isPlainObject(data.stores)) return false;
  const stores = data.stores;
  return STORE_NAMES.every((name) => {
    const records = stores[name];
    if (!Array.isArray(records)) return false;
    const keyPath = STORE_KEY_PATHS[name];
    return records.every((record) => isPlainObject(record) && typeof record[keyPath] === "string");
  });
}

export async function restoreBackup(store: RecordStore, data: BackupData): Promise<void> {
  for (const name of STORE_NAMES) {
    await store.clear(name);
  }
  for (const name of STORE_NAMES) {
    for (const record of data.stores[name]) {
      await store.put(name, record);
    }
  }
}

export async function wipeAll(store: RecordStore): Promise<void> {
  for (const name of STORE_NAMES) {
    await store.clear(name);
  }
}
