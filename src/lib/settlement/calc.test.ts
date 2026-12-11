import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  calculateMonth,
  calculateWithholding,
  createDefaultSettings,
  estimateDay,
  isRecognized,
  resolveRate,
  validateSettings,
} from "./calc.ts";
import type { MonthlyAdjustment, SettlementSettings, Transaction } from "./types.ts";

let seq = 0;
function tx(amount: number, kind: Transaction["kind"] = "SERVICE", payment: Transaction["payment"] = "CASH", date = "2026-12-05"): Transaction {
  seq += 1;
  return { id: `t${seq}`, date, amount, kind, payment, createdAt: `2026-12-05T00:00:${String(seq).padStart(2, "0")}Z` };
}
function adj(amount: number, timing: MonthlyAdjustment["timing"], label = "항목"): MonthlyAdjustment {
  seq += 1;
  return { id: `a${seq}`, month: "2026-12", label, amount, timing, createdAt: "2026-12-01T00:00:00Z" };
}
function settings(overrides: Partial<SettlementSettings> = {}): SettlementSettings {
  return {
    ...createDefaultSettings(),
    rate: 0.4,
    vatExcluded: false,
    cardFeeRate: 0,
    withholding3_3: false,
    prepaidRecognition: "AT_SALE",
    ...overrides,
  };
}
const TIERED = settings({
  rateMode: "TIERED",
  tiers: [
    { minSales: 0, rate: 0.25 },
    { minSales: 6_000_000, rate: 0.3 },
    { minSales: 10_000_000, rate: 0.35 },
  ],
});

describe("단일 요율", () => {
  test("매출 × 요율", () => {
    const r = calculateMonth([tx(1_000_000), tx(500_000)], [], settings());
    assert.equal(r.sales.recognizedSales, 1_500_000);
    assert.equal(r.settlementAmount, 600_000);
    assert.equal(r.payout, 600_000);
  });

  test("거래가 없으면 0", () => {
    const r = calculateMonth([], [], settings({ withholding3_3: true }));
    assert.equal(r.payout, 0);
    assert.equal(r.withholding, 0);
  });
});

describe("구간제", () => {
  test("경계 금액 정확히 → 해당 구간", () => {
    const r = resolveRate(TIERED, 6_000_000);
    assert.equal(r.rate, 0.3);
    assert.equal(r.tierIndex, 1);
    assert.deepEqual(r.nextTier, { minSales: 10_000_000, rate: 0.35, remaining: 4_000_000 });
  });

  test("경계 −1원 → 아래 구간", () => {
    const r = resolveRate(TIERED, 5_999_999);
    assert.equal(r.rate, 0.25);
    assert.equal(r.nextTier?.remaining, 1);
  });

  test("최상위 구간은 다음 구간 없음", () => {
    assert.equal(resolveRate(TIERED, 50_000_000).nextTier, null);
  });

  test("구간 비율은 정산 기준액 전체에 적용", () => {
    const r = calculateMonth([tx(6_000_000)], [], TIERED);
    assert.equal(r.settlementAmount, 1_800_000);
  });

  test("구간 판정은 부가세 공제 전 매출 기준", () => {
    const r = calculateMonth([tx(6_000_000)], [], { ...TIERED, vatExcluded: true });
    assert.equal(r.appliedRate.rate, 0.3);
    assert.equal(r.baseAmount, 5_454_545);
    assert.equal(r.settlementAmount, Math.round(5_454_545 * 0.3));
  });

  test("입력 순서가 섞여도 정렬해서 판정", () => {
    const shuffled = { ...TIERED, tiers: [...TIERED.tiers].reverse() };
    assert.equal(resolveRate(shuffled, 7_000_000).rate, 0.3);
  });
});

describe("부가세 / 카드수수료", () => {
  test("부가세 뺌: ÷1.1", () => {
    const r = calculateMonth([tx(1_100_000)], [], settings({ vatExcluded: true }));
    assert.equal(r.vatDeduction, 100_000);
    assert.equal(r.supplyAmount, 1_000_000);
    assert.equal(r.settlementAmount, 400_000);
  });

  test("카드수수료는 카드 결제분에만", () => {
    const r = calculateMonth([tx(1_000_000, "SERVICE", "CARD"), tx(1_000_000, "SERVICE", "CASH")], [], settings({ cardFeeRate: 0.015 }));
    assert.equal(r.sales.cardSales, 1_000_000);
    assert.equal(r.cardFee, 15_000);
    assert.equal(r.baseAmount, 1_985_000);
  });

  test("MASTER 5.4 예시 숫자 재현", () => {
    const r = calculateMonth(
      [tx(3_000_000, "SERVICE", "CARD"), tx(2_800_000, "SERVICE", "CASH")],
      [adj(100_000, "BEFORE_TAX", "보너스"), adj(-150_000, "AFTER_TAX", "재료비")],
      settings({ vatExcluded: true, cardFeeRate: 0.015, withholding3_3: true })
    );
    assert.equal(r.vatDeduction, 527_273);
    assert.equal(r.cardFee, 45_000);
    assert.equal(r.baseAmount, 5_227_727);
    assert.equal(r.settlementAmount, 2_091_091);
    assert.equal(r.withholding, 72_300);
    assert.equal(r.payout, 1_968_791);
  });
});

describe("3.3% 원천징수", () => {
  test("소득세·지방소득세 각각 10원 미만 절사", () => {
    assert.deepEqual(calculateWithholding(2_191_091), { incomeTax: 65_730, localTax: 6_570, total: 72_300 });
    assert.deepEqual(calculateWithholding(1_000_000), { incomeTax: 30_000, localTax: 3_000, total: 33_000 });
  });

  test("대상액 0 이하면 0", () => {
    assert.equal(calculateWithholding(0).total, 0);
    assert.equal(calculateWithholding(-50_000).total, 0);
  });

  test("OFF면 공제 없음", () => {
    const r = calculateMonth([tx(1_000_000)], [], settings({ withholding3_3: false }));
    assert.equal(r.withholding, 0);
    assert.equal(r.payout, 400_000);
  });
});

describe("월 조정", () => {
  test("3.3% 전 조정은 원천징수 대상에 포함, 후 조정은 제외", () => {
    const r = calculateMonth(
      [tx(2_500_000)],
      [adj(100_000, "BEFORE_TAX"), adj(-200_000, "AFTER_TAX")],
      settings({ withholding3_3: true })
    );
    assert.equal(r.settlementAmount, 1_000_000);
    assert.equal(r.taxableAmount, 1_100_000);
    assert.equal(r.withholding, 36_300);
    assert.equal(r.payout, 1_100_000 - 36_300 - 200_000);
  });

  test("공제가 커서 지급액이 음수여도 그대로 표시", () => {
    const r = calculateMonth([tx(100_000)], [adj(-100_000, "AFTER_TAX")], settings());
    assert.equal(r.payout, -60_000);
  });
});

describe("정액권 인정 시점", () => {
  const sale = tx(1_000_000, "PREPAID_SALE", "CARD");
  const use = tx(200_000, "SERVICE", "PREPAID");
  const normal = tx(100_000);

  test("판매할 때: 판매 인정, 정액권 결제 시술 제외 (이중 인정 없음)", () => {
    const r = calculateMonth([sale, use, normal], [], settings({ prepaidRecognition: "AT_SALE" }));
    assert.equal(r.sales.recognizedSales, 1_100_000);
    assert.equal(r.sales.prepaidSaleSales, 1_000_000);
    assert.equal(r.sales.excludedPrepaid, 200_000);
  });

  test("사용할 때: 정액권 결제 시술 인정, 판매 제외", () => {
    const r = calculateMonth([sale, use, normal], [], settings({ prepaidRecognition: "AT_USE", cardFeeRate: 0.02 }));
    assert.equal(r.sales.recognizedSales, 300_000);
    assert.equal(r.sales.prepaidUseSales, 200_000);
    assert.equal(r.sales.excludedPrepaid, 1_000_000);
    // 인정되지 않은 정액권 카드 판매분에는 카드수수료가 붙지 않는다
    assert.equal(r.cardFee, 0);
  });

  test("isRecognized 표", () => {
    assert.equal(isRecognized(normal, "AT_SALE"), true);
    assert.equal(isRecognized(normal, "AT_USE"), true);
    assert.equal(isRecognized(sale, "AT_SALE"), true);
    assert.equal(isRecognized(sale, "AT_USE"), false);
    assert.equal(isRecognized(use, "AT_SALE"), false);
    assert.equal(isRecognized(use, "AT_USE"), true);
  });
});

describe("하루 추정액", () => {
  test("그날 기준액 × 월 적용 요율", () => {
    const s = settings({ vatExcluded: true });
    const d = estimateDay([tx(110_000)], s, 0.3);
    assert.equal(d.recognizedSales, 110_000);
    assert.equal(d.estimatedSettlement, 30_000);
  });
});

describe("설정 검증", () => {
  test("기본 설정은 통과", () => {
    assert.deepEqual(validateSettings(createDefaultSettings()), {});
  });
  test("요율 범위 밖", () => {
    assert.ok(validateSettings(settings({ rate: 1.5 })).rate);
  });
  test("구간 첫 시작이 0이 아니면 오류", () => {
    assert.ok(validateSettings({ ...TIERED, tiers: [{ minSales: 100, rate: 0.3 }, { minSales: 200, rate: 0.4 }] }).tiers);
  });
  test("구간 1개면 오류", () => {
    assert.ok(validateSettings({ ...TIERED, tiers: [{ minSales: 0, rate: 0.3 }] }).tiers);
  });
  test("같은 시작 금액 중복", () => {
    assert.ok(validateSettings({ ...TIERED, tiers: [{ minSales: 0, rate: 0.3 }, { minSales: 0, rate: 0.4 }] }).tiers);
  });
  test("카드수수료 범위", () => {
    assert.ok(validateSettings(settings({ cardFeeRate: 0.5 })).cardFeeRate);
  });
});
