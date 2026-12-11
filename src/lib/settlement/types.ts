// v1 정산 도메인 타입. 거래에는 매출 사실만 기록하고, 정산은 월 합계에 규칙을 한 번 적용한다.
// (MASTER.md 5~8장)

export type TransactionKind = "SERVICE" | "PREPAID_SALE";

/** PREPAID(정액권 결제)는 SERVICE에만 쓴다. */
export type PaymentMethod = "CARD" | "CASH" | "PREPAID";

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  /** 원 단위 양의 정수 */
  amount: number;
  kind: TransactionKind;
  payment: PaymentMethod;
  memo?: string;
  createdAt: string;
}

export interface RateTier {
  /** 월 인정 매출(부가세 공제 전)이 이 금액 이상이면 적용 */
  minSales: number;
  /** 0~1 */
  rate: number;
}

export type RateMode = "SINGLE" | "TIERED";
export type PrepaidRecognition = "AT_SALE" | "AT_USE";

/** 정산 설정 = 5개 질문의 답. */
export interface SettlementSettings {
  rateMode: RateMode;
  /** SINGLE일 때 0~1 */
  rate: number;
  /** TIERED일 때. minSales 오름차순, 첫 구간 minSales = 0 */
  tiers: RateTier[];
  /** true면 ÷1.1 공급가액 환산 */
  vatExcluded: boolean;
  /** 0이면 공제 안 함. 0~1 */
  cardFeeRate: number;
  withholding3_3: boolean;
  prepaidRecognition: PrepaidRecognition;
}

/** 월 단위 설정 snapshot. 설정 변경이 지난 달 금액을 조용히 바꾸지 않게 한다. */
export interface MonthSettings {
  month: string; // YYYY-MM
  settings: SettlementSettings;
  updatedAt: string;
}

export type AdjustmentTiming = "BEFORE_TAX" | "AFTER_TAX";

/** 월 조정 항목 (재료비, 인턴비, 보너스, 타 디자이너 사용 환수 등). */
export interface MonthlyAdjustment {
  id: string;
  month: string; // YYYY-MM
  label: string;
  /** + 지급 / − 공제, 원 단위 정수 */
  amount: number;
  timing: AdjustmentTiming;
  createdAt: string;
}

export interface MonthlyActualPayout {
  month: string;
  amount: number;
  updatedAt: string;
}
