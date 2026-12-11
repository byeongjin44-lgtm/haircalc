// v1 정산 계산 (순수 함수). 계산 순서는 MASTER.md 6.2를 그대로 따른다.
// 결과는 저장하지 않는다. 화면은 매번 "그 달 거래 + 조정 + 설정 snapshot"으로 다시 계산한다.

import type {
  MonthlyAdjustment,
  PrepaidRecognition,
  RateTier,
  SettlementSettings,
  Transaction,
} from "./types.ts";

export function createDefaultSettings(): SettlementSettings {
  return {
    rateMode: "SINGLE",
    rate: 0.4,
    tiers: [
      { minSales: 0, rate: 0.3 },
      { minSales: 10_000_000, rate: 0.35 },
    ],
    vatExcluded: false,
    cardFeeRate: 0,
    withholding3_3: true,
    prepaidRecognition: "AT_SALE",
  };
}

/** 이 거래가 디자이너 인정 매출에 들어가는가 (MASTER.md 6.1). */
export function isRecognized(tx: Transaction, mode: PrepaidRecognition): boolean {
  if (tx.kind === "PREPAID_SALE") return mode === "AT_SALE";
  if (tx.payment === "PREPAID") return mode === "AT_USE";
  return true;
}

export function sortTiers(tiers: RateTier[]): RateTier[] {
  return [...tiers].sort((a, b) => a.minSales - b.minSales);
}

export interface AppliedRate {
  rate: number;
  /** TIERED일 때 적용 구간 index (sortTiers 기준), SINGLE이면 null */
  tierIndex: number | null;
  /** 다음 구간 정보. 없으면 null */
  nextTier: { minSales: number; rate: number; remaining: number } | null;
}

/** 구간제: 월 인정 매출이 속한 구간의 비율을 정산 기준액 전체에 적용한다. */
export function resolveRate(settings: SettlementSettings, recognizedSales: number): AppliedRate {
  if (settings.rateMode === "SINGLE") {
    return { rate: settings.rate, tierIndex: null, nextTier: null };
  }

  const tiers = sortTiers(settings.tiers);
  let tierIndex = -1;
  tiers.forEach((tier, index) => {
    if (recognizedSales >= tier.minSales) tierIndex = index;
  });

  const next = tiers[tierIndex + 1];
  return {
    rate: tierIndex >= 0 ? tiers[tierIndex].rate : 0,
    tierIndex: tierIndex >= 0 ? tierIndex : null,
    nextTier: next
      ? { minSales: next.minSales, rate: next.rate, remaining: next.minSales - recognizedSales }
      : null,
  };
}

/**
 * 3.3% 원천징수: 소득세 3%, 지방소득세(소득세의 10%)를 각각 10원 미만 절사.
 * 정수 연산만 써서 부동소수점 오차를 피한다.
 */
export function calculateWithholding(taxableAmount: number): {
  incomeTax: number;
  localTax: number;
  total: number;
} {
  if (taxableAmount <= 0) return { incomeTax: 0, localTax: 0, total: 0 };
  const incomeTax = Math.floor((taxableAmount * 3) / 1000) * 10;
  const localTax = Math.floor(incomeTax / 100) * 10;
  return { incomeTax, localTax, total: incomeTax + localTax };
}

export interface SalesBreakdown {
  /** 인정 매출 합계 */
  recognizedSales: number;
  /** 시술 (카드/현금·이체) */
  serviceSales: number;
  /** 정액권 판매 (AT_SALE 모드에서만 인정) */
  prepaidSaleSales: number;
  /** 정액권 결제 시술 (AT_USE 모드에서만 인정) */
  prepaidUseSales: number;
  /** 인정되지 않은 정액권 금액 (참고 표시용) */
  excludedPrepaid: number;
  /** 인정 매출 중 카드 결제분 */
  cardSales: number;
  /** 인정 매출에 들어간 거래 건수 */
  count: number;
}

export function summarizeSales(
  transactions: Transaction[],
  mode: PrepaidRecognition
): SalesBreakdown {
  const result: SalesBreakdown = {
    recognizedSales: 0,
    serviceSales: 0,
    prepaidSaleSales: 0,
    prepaidUseSales: 0,
    excludedPrepaid: 0,
    cardSales: 0,
    count: 0,
  };

  for (const tx of transactions) {
    if (!isRecognized(tx, mode)) {
      result.excludedPrepaid += tx.amount;
      continue;
    }
    result.recognizedSales += tx.amount;
    result.count += 1;
    if (tx.payment === "CARD") result.cardSales += tx.amount;
    if (tx.kind === "PREPAID_SALE") result.prepaidSaleSales += tx.amount;
    else if (tx.payment === "PREPAID") result.prepaidUseSales += tx.amount;
    else result.serviceSales += tx.amount;
  }

  return result;
}

/** 인정 매출 → 부가세 → 카드수수료 → 정산 기준액. */
function calculateBase(sales: SalesBreakdown, settings: SettlementSettings) {
  const vatDeduction = settings.vatExcluded
    ? sales.recognizedSales - Math.round(sales.recognizedSales / 1.1)
    : 0;
  const supplyAmount = sales.recognizedSales - vatDeduction;
  const cardFee = Math.round(sales.cardSales * settings.cardFeeRate);
  const baseAmount = Math.max(0, supplyAmount - cardFee);
  return { vatDeduction, supplyAmount, cardFee, baseAmount };
}

export interface MonthResult {
  sales: SalesBreakdown;
  vatDeduction: number;
  supplyAmount: number;
  cardFee: number;
  baseAmount: number;
  appliedRate: AppliedRate;
  settlementAmount: number;
  beforeTaxAdjustments: number;
  taxableAmount: number;
  incomeTax: number;
  localTax: number;
  withholding: number;
  afterTaxAdjustments: number;
  /** 예상 지급액 */
  payout: number;
}

/** 한 달 정산을 계산한다 (MASTER.md 6.2 순서). */
export function calculateMonth(
  transactions: Transaction[],
  adjustments: MonthlyAdjustment[],
  settings: SettlementSettings
): MonthResult {
  const sales = summarizeSales(transactions, settings.prepaidRecognition);
  const base = calculateBase(sales, settings);
  const appliedRate = resolveRate(settings, sales.recognizedSales);
  const settlementAmount = Math.round(base.baseAmount * appliedRate.rate);

  const beforeTaxAdjustments = sumAdjustments(adjustments, "BEFORE_TAX");
  const afterTaxAdjustments = sumAdjustments(adjustments, "AFTER_TAX");

  const taxableAmount = settlementAmount + beforeTaxAdjustments;
  const tax = settings.withholding3_3
    ? calculateWithholding(taxableAmount)
    : { incomeTax: 0, localTax: 0, total: 0 };

  return {
    sales,
    ...base,
    appliedRate,
    settlementAmount,
    beforeTaxAdjustments,
    taxableAmount,
    incomeTax: tax.incomeTax,
    localTax: tax.localTax,
    withholding: tax.total,
    afterTaxAdjustments,
    payout: taxableAmount - tax.total + afterTaxAdjustments,
  };
}

function sumAdjustments(adjustments: MonthlyAdjustment[], timing: MonthlyAdjustment["timing"]) {
  return adjustments
    .filter((adj) => adj.timing === timing)
    .reduce((sum, adj) => sum + adj.amount, 0);
}

/**
 * 달력용 하루 정산 추정액 = 그날 정산 기준액 × 이번 달 적용 요율.
 * 월 합계를 날짜별로 안분한 추정치라 합계와 반올림 차이가 날 수 있다.
 */
export function estimateDay(
  dayTransactions: Transaction[],
  settings: SettlementSettings,
  monthRate: number
): { recognizedSales: number; estimatedSettlement: number } {
  const sales = summarizeSales(dayTransactions, settings.prepaidRecognition);
  const base = calculateBase(sales, settings);
  return {
    recognizedSales: sales.recognizedSales,
    estimatedSettlement: Math.round(base.baseAmount * monthRate),
  };
}

export interface SettingsValidation {
  rate?: string;
  tiers?: string;
  cardFeeRate?: string;
}

/** 설정 저장 전 검증. 오류가 없으면 빈 객체. */
export function validateSettings(settings: SettlementSettings): SettingsValidation {
  const errors: SettingsValidation = {};
  const isRate = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1;

  if (settings.rateMode === "SINGLE" && !isRate(settings.rate)) {
    errors.rate = "인센티브율은 0~100% 사이로 입력해주세요.";
  }

  if (settings.rateMode === "TIERED") {
    const tiers = sortTiers(settings.tiers);
    if (tiers.length < 2) {
      errors.tiers = "구간은 2개 이상 필요해요.";
    } else if (tiers[0].minSales !== 0) {
      errors.tiers = "첫 구간은 0원부터 시작해야 해요.";
    } else if (tiers.some((tier) => !isRate(tier.rate))) {
      errors.tiers = "구간 비율은 0~100% 사이로 입력해주세요.";
    } else if (new Set(tiers.map((tier) => tier.minSales)).size !== tiers.length) {
      errors.tiers = "같은 시작 금액의 구간이 두 개 있어요.";
    } else if (tiers.some((tier) => !Number.isInteger(tier.minSales) || tier.minSales < 0)) {
      errors.tiers = "구간 시작 금액은 0 이상의 원 단위로 입력해주세요.";
    }
  }

  if (!Number.isFinite(settings.cardFeeRate) || settings.cardFeeRate < 0 || settings.cardFeeRate >= 0.2) {
    errors.cardFeeRate = "카드수수료는 0~20% 사이로 입력해주세요.";
  }

  return errors;
}
