import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createDefaultSettings } from "./calc.ts";
import { createMemoryStore } from "./recordStore.memory.ts";
import * as repo from "./repository.ts";
import { buildBackup, restoreBackup, validateBackup, wipeAll } from "./backup.ts";
import type { MonthlyAdjustment, Transaction } from "./types.ts";

let seq = 0;
const makeId = () => `id${++seq}`;

function tx(date: string, amount = 100_000): Transaction {
  return { id: makeId(), date, amount, kind: "SERVICE", payment: "CASH", createdAt: new Date().toISOString() };
}
function adj(month: string, label: string, amount: number): MonthlyAdjustment {
  return { id: makeId(), month, label, amount, timing: "AFTER_TAX", createdAt: new Date().toISOString() };
}

describe("월 설정 snapshot", () => {
  test("첫 실행 전에는 현재 설정이 없음", async () => {
    const store = createMemoryStore();
    assert.equal(await repo.getCurrentSettings(store), null);
  });

  test("설정 변경이 지난 달 금액 규칙을 바꾸지 않음", async () => {
    const store = createMemoryStore();
    const v1 = { ...createDefaultSettings(), rate: 0.4 };
    await repo.saveCurrentSettings(store, v1, "2026-11");
    await repo.addTransaction(store, tx("2026-11-20"));

    const v2 = { ...v1, rate: 0.5 };
    await repo.saveCurrentSettings(store, v2, "2026-12");

    assert.equal((await repo.getSettingsForMonth(store, "2026-11")).settings.rate, 0.4);
    assert.equal((await repo.getSettingsForMonth(store, "2026-12")).settings.rate, 0.5);
  });

  test("현재 달과 이후 달 snapshot은 설정 변경을 따른다", async () => {
    const store = createMemoryStore();
    await repo.saveCurrentSettings(store, { ...createDefaultSettings(), rate: 0.4 }, "2026-12");
    await repo.addTransaction(store, tx("2027-01-03"));
    await repo.saveCurrentSettings(store, { ...createDefaultSettings(), rate: 0.45 }, "2026-12");
    assert.equal((await repo.getSettingsForMonth(store, "2027-01")).settings.rate, 0.45);
  });

  test("데이터가 처음 생긴 과거 달은 그때의 현재 설정으로 snapshot", async () => {
    const store = createMemoryStore();
    await repo.saveCurrentSettings(store, { ...createDefaultSettings(), rate: 0.4 }, "2026-12");
    const before = await repo.getSettingsForMonth(store, "2026-10");
    assert.equal(before.hasSnapshot, false);
    await repo.addTransaction(store, tx("2026-10-15"));
    const after = await repo.getSettingsForMonth(store, "2026-10");
    assert.equal(after.hasSnapshot, true);
    assert.equal(after.settings.rate, 0.4);
  });

  test("지난 달 설정만 명시적으로 수정", async () => {
    const store = createMemoryStore();
    await repo.saveCurrentSettings(store, { ...createDefaultSettings(), rate: 0.4 }, "2026-12");
    await repo.addTransaction(store, tx("2026-11-02"));
    await repo.saveMonthSettings(store, "2026-11", { ...createDefaultSettings(), rate: 0.33 });
    assert.equal((await repo.getSettingsForMonth(store, "2026-11")).settings.rate, 0.33);
    assert.equal((await repo.getCurrentSettings(store))?.rate, 0.4);
  });
});

describe("거래", () => {
  test("월별 조회와 삭제", async () => {
    const store = createMemoryStore();
    const a = tx("2026-11-30");
    const b = tx("2026-12-01");
    await repo.addTransaction(store, a);
    await repo.addTransaction(store, b);
    assert.deepEqual((await repo.listTransactions(store, "2026-12")).map((t) => t.id), [b.id]);
    await repo.deleteTransaction(store, b.id);
    assert.equal((await repo.listTransactions(store, "2026-12")).length, 0);
    assert.equal((await repo.listTransactions(store)).length, 1);
  });

  test("잘못된 금액·조합 거부", async () => {
    const store = createMemoryStore();
    await assert.rejects(repo.addTransaction(store, tx("2026-12-01", 0)));
    await assert.rejects(repo.addTransaction(store, tx("2026-12-01", 1.5)));
    await assert.rejects(repo.addTransaction(store, { ...tx("2026-12-01"), kind: "PREPAID_SALE", payment: "PREPAID" }));
  });
});

describe("월 조정", () => {
  test("지난달 항목 불러오기, 중복은 건너뜀", async () => {
    const store = createMemoryStore();
    await repo.addAdjustment(store, adj("2026-11", "재료비", -150_000));
    await repo.addAdjustment(store, adj("2026-11", "인턴비", -300_000));
    await repo.addAdjustment(store, adj("2026-12", "재료비", -150_000));

    const copied = await repo.copyAdjustmentsFromMonth(store, "2026-11", "2026-12", makeId);
    assert.equal(copied, 1);
    const dec = await repo.listAdjustments(store, "2026-12");
    assert.deepEqual(dec.map((a) => a.label).sort(), ["인턴비", "재료비"]);
    assert.equal((await repo.listAdjustments(store, "2026-11")).length, 2);
  });

  test("0원·빈 이름 거부", async () => {
    const store = createMemoryStore();
    await assert.rejects(repo.addAdjustment(store, adj("2026-12", "재료비", 0)));
    await assert.rejects(repo.addAdjustment(store, adj("2026-12", "  ", -1000)));
  });
});

describe("실제 지급액", () => {
  test("저장·삭제", async () => {
    const store = createMemoryStore();
    await repo.setActualPayout(store, "2026-12", 1_950_000);
    assert.equal(await repo.getActualPayout(store, "2026-12"), 1_950_000);
    await repo.setActualPayout(store, "2026-12", null);
    assert.equal(await repo.getActualPayout(store, "2026-12"), null);
  });
});

describe("백업/복원", () => {
  test("백업 → 전체 삭제 → 복원 왕복", async () => {
    const store = createMemoryStore();
    await repo.saveCurrentSettings(store, createDefaultSettings(), "2026-12");
    await repo.addTransaction(store, tx("2026-12-01"));
    await repo.addAdjustment(store, adj("2026-12", "재료비", -100_000));
    await repo.setActualPayout(store, "2026-12", 500_000);

    const backup = JSON.parse(JSON.stringify(await buildBackup(store)));
    assert.ok(validateBackup(backup));

    await wipeAll(store);
    assert.equal(await repo.getCurrentSettings(store), null);

    await restoreBackup(store, backup);
    assert.equal((await repo.listTransactions(store, "2026-12")).length, 1);
    assert.equal((await repo.listAdjustments(store, "2026-12")).length, 1);
    assert.equal(await repo.getActualPayout(store, "2026-12"), 500_000);
    assert.ok(await repo.getCurrentSettings(store));
  });

  test("v0.1 백업이나 손상된 파일은 거부", () => {
    assert.equal(validateBackup({ backupVersion: 1, schemaVersion: 2, transactions: [] }), false);
    assert.equal(validateBackup({ app: "haircalc", format: "v1", exportedAt: "x", stores: {} }), false);
    assert.equal(validateBackup(null), false);
  });
});
