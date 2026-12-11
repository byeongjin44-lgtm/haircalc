// 화면 표시용 라벨. 계산 로직과 분리한다.

import type { AdjustmentTiming, PaymentMethod, TransactionKind } from "./types.ts";

export const KIND_LABELS: Record<TransactionKind, string> = {
  SERVICE: "시술",
  PREPAID_SALE: "정액권 판매",
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  CARD: "카드",
  CASH: "현금·이체",
  PREPAID: "정액권",
};

export const TIMING_LABELS: Record<AdjustmentTiming, string> = {
  BEFORE_TAX: "3.3% 전",
  AFTER_TAX: "3.3% 후",
};

/** 월 조정 빠른 입력 이름 */
export const ADJUSTMENT_PRESETS = ["재료비", "인턴비", "관리비", "보너스", "타 디자이너 사용 환수"] as const;
