// 저장 로직 (store 주입형). 월 단위 설정 snapshot 규칙(MASTER.md 7장)을 여기서 지킨다.
// storage.ts가 브라우저 IndexedDB를 주입해 UI에 노출하고, 테스트는 메모리 store를 주입한다.

import { createDefaultSettings } from "./calc.ts";
import type { RecordStore } from "./recordStore.ts";
import type {
  MonthSettings,
  MonthlyActualPayout,
  MonthlyAdjustment,
  SettlementSettings,
  Transaction,
} from "./types.ts";

const SETTINGS_ID = "current";

interface StoredSettings {
  id: string;
  settings: SettlementSettings;
  updatedAt: string;
}

function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** 현재(기본) 설정. 한 번도 저장하지 않았으면 null → 첫 실행 설정 화면으로 보낸다. */
export async function getCurrentSettings(store: RecordStore): Promise<SettlementSettings | null> {
  const record = await store.get<StoredSettings>("settings", SETTINGS_ID);
  return record?.settings ?? null;
}

/**
 * 설정 화면에서 저장. 현재 달과 이후 달 snapshot에 적용하고, 지난 달 snapshot은 건드리지 않는다.
 */
export async function saveCurrentSettings(
  store: RecordStore,
  settings: SettlementSettings,
  currentMonth: string
): Promise<void> {
  const now = new Date().toISOString();
  await store.put<StoredSettings>("settings", { id: SETTINGS_ID, settings, updatedAt: now });

  const snapshots = await store.getAll<MonthSettings>("monthSettings");
  for (const snapshot of snapshots) {
    if (snapshot.month >= currentMonth) {
      await store.put<MonthSettings>("monthSettings", { month: snapshot.month, settings, updatedAt: now });
    }
  }
  await store.put<MonthSettings>("monthSettings", { month: currentMonth, settings, updatedAt: now });
}

/** 그 달 snapshot이 없으면 현재 설정을 복사해 만든다. 데이터가 처음 생길 때 호출한다. */
async function ensureMonthSettings(store: RecordStore, month: string): Promise<void> {
  const existing = await store.get<MonthSettings>("monthSettings", month);
  if (existing) return;
  const current = (await getCurrentSettings(store)) ?? createDefaultSettings();
  await store.put<MonthSettings>("monthSettings", {
    month,
    settings: current,
    updatedAt: new Date().toISOString(),
  });
}

/** 그 달에 적용되는 설정: snapshot이 있으면 snapshot, 없으면 현재 설정. */
export async function getSettingsForMonth(
  store: RecordStore,
  month: string
): Promise<{ settings: SettlementSettings; hasSnapshot: boolean }> {
  const snapshot = await store.get<MonthSettings>("monthSettings", month);
  if (snapshot) return { settings: snapshot.settings, hasSnapshot: true };
  return { settings: (await getCurrentSettings(store)) ?? createDefaultSettings(), hasSnapshot: false };
}

/** 지난 달 규칙을 바로잡을 때: 그 달 snapshot만 명시적으로 바꾼다. 현재 설정은 그대로. */
export async function saveMonthSettings(
  store: RecordStore,
  month: string,
  settings: SettlementSettings
): Promise<void> {
  await store.put<MonthSettings>("monthSettings", {
    month,
    settings,
    updatedAt: new Date().toISOString(),
  });
}

// --- 거래 ---

export async function listTransactions(store: RecordStore, month?: string): Promise<Transaction[]> {
  const all = await store.getAll<Transaction>("transactions");
  const filtered = month ? all.filter((tx) => monthOf(tx.date) === month) : all;
  return filtered.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export async function addTransaction(store: RecordStore, tx: Transaction): Promise<void> {
  if (!Number.isInteger(tx.amount) || tx.amount <= 0) {
    throw new Error("금액은 1원 이상의 정수여야 합니다.");
  }
  if (tx.kind === "PREPAID_SALE" && tx.payment === "PREPAID") {
    throw new Error("정액권 판매는 정액권으로 결제할 수 없습니다.");
  }
  await ensureMonthSettings(store, monthOf(tx.date));
  await store.put("transactions", tx);
}

export async function deleteTransaction(store: RecordStore, id: string): Promise<void> {
  await store.delete("transactions", id);
}

// --- 월 조정 ---

export async function listAdjustments(store: RecordStore, month: string): Promise<MonthlyAdjustment[]> {
  const all = await store.getAll<MonthlyAdjustment>("adjustments");
  return all
    .filter((adj) => adj.month === month)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function addAdjustment(store: RecordStore, adj: MonthlyAdjustment): Promise<void> {
  if (!Number.isInteger(adj.amount) || adj.amount === 0) {
    throw new Error("금액은 0이 아닌 원 단위 정수여야 합니다.");
  }
  if (adj.label.trim() === "") {
    throw new Error("항목 이름을 입력해주세요.");
  }
  await ensureMonthSettings(store, adj.month);
  await store.put("adjustments", adj);
}

export async function deleteAdjustment(store: RecordStore, id: string): Promise<void> {
  await store.delete("adjustments", id);
}

/**
 * 지난 달 조정 항목을 이번 달로 복사한다. 이번 달에 이미 같은 이름·금액·시점 항목이 있으면 건너뛴다.
 * 복사한 개수를 돌려준다.
 */
export async function copyAdjustmentsFromMonth(
  store: RecordStore,
  fromMonth: string,
  toMonth: string,
  makeId: () => string
): Promise<number> {
  const [source, target] = await Promise.all([
    listAdjustments(store, fromMonth),
    listAdjustments(store, toMonth),
  ]);
  const key = (adj: MonthlyAdjustment) => `${adj.label}|${adj.amount}|${adj.timing}`;
  const existing = new Set(target.map(key));

  let copied = 0;
  for (const adj of source) {
    if (existing.has(key(adj))) continue;
    await addAdjustment(store, {
      ...adj,
      id: makeId(),
      month: toMonth,
      createdAt: new Date(Date.now() + copied).toISOString(),
    });
    copied += 1;
  }
  return copied;
}

// --- 실제 지급액 ---

export async function getActualPayout(store: RecordStore, month: string): Promise<number | null> {
  const record = await store.get<MonthlyActualPayout>("actualPayouts", month);
  return record?.amount ?? null;
}

export async function setActualPayout(store: RecordStore, month: string, amount: number | null): Promise<void> {
  if (amount === null) {
    await store.delete("actualPayouts", month);
    return;
  }
  await store.put<MonthlyActualPayout>("actualPayouts", {
    month,
    amount,
    updatedAt: new Date().toISOString(),
  });
}
