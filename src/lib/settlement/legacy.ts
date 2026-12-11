// v0.1 데이터(IndexedDB "haircalc") 읽기 전용 내보내기.
// v1은 별도 DB를 쓰므로 v0.1 데이터는 그대로 남는다. 14일 테스트 단계에서는 자동 이관 대신
// 원본을 JSON으로 내려받을 수 있게만 한다. 이 파일은 v0.1 DB를 절대 수정하지 않는다.

const LEGACY_DB_NAME = "haircalc";

/**
 * v0.1 DB가 있으면 모든 object store 내용을 담은 객체를, 없거나 비어 있으면 null을 돌려준다.
 * DB가 없을 때 open이 빈 DB를 새로 만들지 않도록 onupgradeneeded에서 생성을 취소한다.
 */
export async function readLegacyData(): Promise<Record<string, unknown[]> | null> {
  if (typeof indexedDB === "undefined") return null;

  const db = await new Promise<IDBDatabase | null>((resolve) => {
    const request = indexedDB.open(LEGACY_DB_NAME);
    let created = false;
    request.onupgradeneeded = () => {
      created = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(created ? null : request.result);
    request.onerror = () => resolve(null);
  });
  if (!db) return null;

  try {
    const names = Array.from(db.objectStoreNames);
    if (names.length === 0) return null;
    const result: Record<string, unknown[]> = {};
    let total = 0;
    for (const name of names) {
      const records = await new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(name, "readonly").objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      result[name] = records;
      if (name !== "meta") total += records.length;
    }
    return total > 0 ? result : null;
  } finally {
    db.close();
  }
}
