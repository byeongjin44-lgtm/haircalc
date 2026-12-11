// UI용 저장 API. 브라우저 IndexedDB store를 repository/backup 함수에 주입한다.
// SSR(Node)에서는 IndexedDB가 없으므로 호출하지 않는다 — 페이지는 useEffect 안에서만 부른다.

import { buildBackup, restoreBackup, validateBackup, wipeAll, type BackupData } from "./backup.ts";
import { indexedDbStore as store } from "./recordStore.indexeddb.ts";
import * as repo from "./repository.ts";
import type { MonthlyAdjustment, SettlementSettings, Transaction } from "./types.ts";

export { validateBackup, type BackupData };

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const getCurrentSettings = () => repo.getCurrentSettings(store);
export const saveCurrentSettings = (settings: SettlementSettings, currentMonth: string) =>
  repo.saveCurrentSettings(store, settings, currentMonth);
export const getSettingsForMonth = (month: string) => repo.getSettingsForMonth(store, month);
export const saveMonthSettings = (month: string, settings: SettlementSettings) =>
  repo.saveMonthSettings(store, month, settings);

export const listTransactions = (month?: string) => repo.listTransactions(store, month);
export const addTransaction = (tx: Transaction) => repo.addTransaction(store, tx);
export const deleteTransaction = (id: string) => repo.deleteTransaction(store, id);

export const listAdjustments = (month: string) => repo.listAdjustments(store, month);
export const addAdjustment = (adj: MonthlyAdjustment) => repo.addAdjustment(store, adj);
export const deleteAdjustment = (id: string) => repo.deleteAdjustment(store, id);
export const copyAdjustmentsFromMonth = (fromMonth: string, toMonth: string) =>
  repo.copyAdjustmentsFromMonth(store, fromMonth, toMonth, newId);

export const getActualPayout = (month: string) => repo.getActualPayout(store, month);
export const setActualPayout = (month: string, amount: number | null) =>
  repo.setActualPayout(store, month, amount);

export const exportBackup = () => buildBackup(store);
export const importBackup = (data: BackupData) => restoreBackup(store, data);
export const wipeAllData = () => wipeAll(store);
