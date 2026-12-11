"use client";

import { useState } from "react";
import ChoiceGroup from "./ChoiceGroup";
import { FieldError } from "./FieldError";
import { sortTiers, validateSettings, type SettingsValidation } from "@/lib/settlement/calc";
import { percentToRate, rateToPercent } from "@/lib/settlement/format";
import type { PrepaidRecognition, RateMode, SettlementSettings } from "@/lib/settlement/types";

interface TierRow {
  /** 만원 단위 입력 */
  minMan: string;
  ratePercent: string;
}

interface FormState {
  rateMode: RateMode;
  ratePercent: string;
  tiers: TierRow[];
  vatExcluded: boolean;
  cardFeeOn: boolean;
  cardFeePercent: string;
  withholding3_3: boolean;
  prepaidRecognition: PrepaidRecognition;
}

function toForm(settings: SettlementSettings): FormState {
  return {
    rateMode: settings.rateMode,
    ratePercent: rateToPercent(settings.rate),
    tiers: sortTiers(settings.tiers).map((tier) => ({
      minMan: String(tier.minSales / 10_000),
      ratePercent: rateToPercent(tier.rate),
    })),
    vatExcluded: settings.vatExcluded,
    cardFeeOn: settings.cardFeeRate > 0,
    cardFeePercent: settings.cardFeeRate > 0 ? rateToPercent(settings.cardFeeRate) : "",
    withholding3_3: settings.withholding3_3,
    prepaidRecognition: settings.prepaidRecognition,
  };
}

/** 빈 입력은 0%가 아니라 오류로 처리한다. */
function parsePercent(text: string): number {
  return text.trim() === "" ? NaN : percentToRate(text, NaN);
}

function toSettings(form: FormState): SettlementSettings {
  return {
    rateMode: form.rateMode,
    rate: parsePercent(form.ratePercent),
    tiers: form.tiers.map((row, index) => ({
      minSales: index === 0 ? 0 : row.minMan.trim() === "" ? NaN : Math.round(Number(row.minMan) * 10_000),
      rate: parsePercent(row.ratePercent),
    })),
    vatExcluded: form.vatExcluded,
    cardFeeRate: form.cardFeeOn ? parsePercent(form.cardFeePercent) : 0,
    withholding3_3: form.withholding3_3,
    prepaidRecognition: form.prepaidRecognition,
  };
}

const YES_NO = [
  { value: "no", label: "아니요" },
  { value: "yes", label: "네" },
] as const;

function Question({ no, title, help, children }: { no: number; title: string; help: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm">
      <div>
        <p className="text-xs font-semibold text-zinc-400">질문 {no}</p>
        <h2 className="text-base font-bold">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">{help}</p>
      </div>
      {children}
    </section>
  );
}

const inputClass = "min-h-[48px] w-full rounded-xl border border-zinc-200 px-3 text-base tabular-nums";

export default function SettingsForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: SettlementSettings;
  submitLabel: string;
  onSubmit: (settings: SettlementSettings) => Promise<void>;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(initial));
  const [errors, setErrors] = useState<SettingsValidation>({});
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");

  function update(patch: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors({});
  }

  function updateTier(index: number, patch: Partial<TierRow>) {
    update({ tiers: form.tiers.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  }

  async function handleSubmit() {
    const settings = toSettings(form);
    const found = validateSettings(settings);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    setSubmitError("");
    try {
      await onSubmit({ ...settings, tiers: sortTiers(settings.tiers) });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Question
        no={1}
        title="인센티브율은 어떻게 받나요?"
        help="매출에 상관없이 비율이 같으면 '단일 비율', 월 매출이 많을수록 비율이 올라가면 '구간제'를 고르세요."
      >
        <ChoiceGroup
          ariaLabel="인센티브 방식"
          options={[
            { value: "SINGLE", label: "단일 비율" },
            { value: "TIERED", label: "구간제" },
          ]}
          value={form.rateMode}
          onChange={(rateMode) => update({ rateMode })}
        />
        {form.rateMode === "SINGLE" ? (
          <label className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={form.ratePercent}
              onChange={(e) => update({ ratePercent: e.target.value })}
              className={inputClass}
              aria-label="인센티브율 (%)"
            />
            <span className="text-sm text-zinc-500">%</span>
          </label>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-zinc-500">
              이번 달 매출(부가세 빼기 전)이 속한 구간의 비율이 <b>매출 전체</b>에 적용돼요.
            </p>
            {form.tiers.map((row, index) => (
              <div key={index} className="flex items-center gap-2 text-sm">
                {index === 0 ? (
                  <span className="w-[112px] shrink-0 text-zinc-500">0원부터</span>
                ) : (
                  <span className="flex w-[112px] shrink-0 items-center gap-1">
                    <input
                      type="number"
                      inputMode="numeric"
                      value={row.minMan}
                      onChange={(e) => updateTier(index, { minMan: e.target.value })}
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200 px-2 tabular-nums"
                      aria-label={`${index + 1}번째 구간 시작 금액 (만원)`}
                    />
                    <span className="shrink-0 text-zinc-500">만↑</span>
                  </span>
                )}
                <input
                  type="number"
                  inputMode="decimal"
                  value={row.ratePercent}
                  onChange={(e) => updateTier(index, { ratePercent: e.target.value })}
                  className="min-h-[44px] w-full rounded-lg border border-zinc-200 px-2 tabular-nums"
                  aria-label={`${index + 1}번째 구간 비율 (%)`}
                />
                <span className="text-zinc-500">%</span>
                {index > 0 && form.tiers.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => update({ tiers: form.tiers.filter((_, i) => i !== index) })}
                    className="min-h-[44px] shrink-0 px-2 text-xs text-zinc-400"
                    aria-label={`${index + 1}번째 구간 삭제`}
                  >
                    삭제
                  </button>
                ) : (
                  <span className="w-[36px] shrink-0" />
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => update({ tiers: [...form.tiers, { minMan: "", ratePercent: "" }] })}
              className="min-h-[44px] rounded-xl border border-dashed border-zinc-300 text-sm text-zinc-600"
            >
              + 구간 추가
            </button>
          </div>
        )}
        <FieldError message={errors.rate ?? errors.tiers} />
      </Question>

      <Question
        no={2}
        title="부가세를 빼고 계산하나요?"
        help="'부가세 10% 빼고 정산'하는 매장이면 '네'. 결제금액을 1.1로 나눈 금액(공급가액)으로 계산해요. 예: 110,000원 → 100,000원"
      >
        <ChoiceGroup
          ariaLabel="부가세 제외"
          options={YES_NO}
          value={form.vatExcluded ? "yes" : "no"}
          onChange={(v) => update({ vatExcluded: v === "yes" })}
        />
      </Question>

      <Question
        no={3}
        title="카드수수료를 빼나요?"
        help="카드 결제 매출에서 수수료를 빼고 정산하는 매장이면 '네'를 고르고 비율을 적어주세요. 모르면 '아니요'로 두고 월말에 명세서와 비교해보세요."
      >
        <ChoiceGroup
          ariaLabel="카드수수료 공제"
          options={YES_NO}
          value={form.cardFeeOn ? "yes" : "no"}
          onChange={(v) => update({ cardFeeOn: v === "yes", cardFeePercent: form.cardFeePercent || "1.5" })}
        />
        {form.cardFeeOn && (
          <label className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={form.cardFeePercent}
              onChange={(e) => update({ cardFeePercent: e.target.value })}
              className={inputClass}
              aria-label="카드수수료 (%)"
            />
            <span className="text-sm text-zinc-500">%</span>
          </label>
        )}
        <FieldError message={errors.cardFeeRate} />
      </Question>

      <Question
        no={4}
        title="3.3%를 떼고 받나요?"
        help="프리랜서(사업소득)로 받으면 보통 '네'예요. 소득세 3% + 지방소득세 0.3%를 각각 10원 미만 버리고 계산해요."
      >
        <ChoiceGroup
          ariaLabel="3.3% 원천징수"
          options={YES_NO}
          value={form.withholding3_3 ? "yes" : "no"}
          onChange={(v) => update({ withholding3_3: v === "yes" })}
        />
      </Question>

      <Question
        no={5}
        title="정액권은 언제 내 매출로 잡히나요?"
        help="정액권을 팔 때 바로 내 매출로 잡히면 '판매할 때', 손님이 정액권으로 시술받을 때 잡히면 '사용할 때'를 고르세요."
      >
        <ChoiceGroup
          ariaLabel="정액권 인정 시점"
          options={[
            { value: "AT_SALE", label: "판매할 때" },
            { value: "AT_USE", label: "사용할 때" },
          ]}
          value={form.prepaidRecognition}
          onChange={(prepaidRecognition) => update({ prepaidRecognition })}
        />
      </Question>

      {Object.keys(errors).length > 0 && (
        <p role="alert" className="text-center text-sm text-red-600">입력값을 확인해주세요.</p>
      )}
      {submitError && <p role="alert" className="text-center text-sm text-red-600">{submitError}</p>}

      <button
        type="button"
        disabled={busy}
        onClick={handleSubmit}
        className="min-h-[56px] rounded-2xl bg-zinc-900 text-base font-semibold text-white disabled:opacity-50"
      >
        {busy ? "저장 중..." : submitLabel}
      </button>
    </div>
  );
}
