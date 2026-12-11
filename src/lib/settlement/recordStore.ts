// 저장소 추상화. IndexedDB(브라우저 실사용)와 메모리 스토어(테스트)가
// 동일한 인터페이스를 구현해, repository.ts/backup.ts 로직을 Node 환경에서도 테스트할 수 있게 한다.

export type StoreName =
  | "settings"
  | "monthSettings"
  | "transactions"
  | "adjustments"
  | "actualPayouts";

export const STORE_NAMES: readonly StoreName[] = [
  "settings",
  "monthSettings",
  "transactions",
  "adjustments",
  "actualPayouts",
];

export const STORE_KEY_PATHS: Record<StoreName, string> = {
  settings: "id",
  monthSettings: "month",
  transactions: "id",
  adjustments: "id",
  actualPayouts: "month",
};

export interface RecordStore {
  getAll<T>(storeName: StoreName): Promise<T[]>;
  get<T>(storeName: StoreName, key: string): Promise<T | undefined>;
  put<T>(storeName: StoreName, value: T): Promise<void>;
  delete(storeName: StoreName, key: string): Promise<void>;
  clear(storeName: StoreName): Promise<void>;
}
