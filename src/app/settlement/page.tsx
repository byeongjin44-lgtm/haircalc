"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ChoiceGroup from "@/components/ChoiceGroup";
import { FieldError } from "@/components/FieldError";
import { useSettingsGate } from "@/components/useSettingsGate";
import { calculateMonth, estimateDay, type MonthResult } from "@/lib/settlement/calc";
import { formatManWon, formatSignedWon, formatWon, normalizeAmountInput, rateToPercent } from "@/lib/settlement/format";
import { ADJUSTMENT_PRESETS, TIMING_LABELS } from "@/lib/settlement/labels";
import {
  buildDateString,
  currentMonthKey,
  formatMonthLabel,
  getDaysInMonth,
  getFirstWeekday,
  shiftMonthKey,
} from "@/lib/settlement/month";
import {
  addAdjustment,
  copyAdjustmentsFromMonth,
  deleteAdjustment,
  getActualPayout,
  getSettingsForMonth,
  listAdjustments,
  listTransactions,
  newId,
  setActualPayout,
} from "@/lib/settlement/storage";
import type { AdjustmentTiming, MonthlyAdjustment, SettlementSettings, Transaction } from "@/lib/settlement/types";

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

interface MonthData {
  month: string;
  settings: SettlementSettings;
  transactions: Transaction[];
  adjustments: MonthlyAdjustment[];
  actualPayout: number | null;
}

function Line({ label, value, sub, strong, muted }: { label: string; value: string; sub?: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${muted ? "text-zinc-500" : ""}`}>
      <span className={`text-sm ${strong ? "font-semibold" : ""}`}>
        {label}
        {sub && <span className="ml-1 text-xs text-zinc-400">{sub}</span>}
      </span>
      <span className={`shrink-0 whitespace-nowrap tabular-nums ${strong ? "text-base font-bold" : "text-sm"}`}>{value}</span>
    </div>
  );
}

function Breakdown({ result, settings, adjustments }: { result: MonthResult; settings: SettlementSettings; adjustments: MonthlyAdjustment[] }) {
  const { sales, appliedRate } = result;
  const rateLabel = `${rateToPercent(appliedRate.rate)}%`;
  const showSalesDetail = sales.prepaidSaleSales > 0 || sales.prepaidUseSales > 0;

  return (
    <div className="flex flex-col">
      <Line label="인정 매출" value={formatWon(sales.recognizedSales)} sub={`${sales.count}건`} strong />
      {showSalesDetail && (
        <div className="mb-1 ml-3 border-l border-zinc-100 pl-3 text-xs text-zinc-500">
          <div className="flex justify-between"><span>시술</span><span className="tabular-nums">{formatWon(sales.serviceSales)}</span></div>
          {sales.prepaidSaleSales > 0 && <div className="flex justify-between"><span>정액권 판매</span><span className="tabular-nums">{formatWon(sales.prepaidSaleSales)}</span></div>}
          {sales.prepaidUseSales > 0 && <div className="flex justify-between"><span>정액권 사용</span><span className="tabular-nums">{formatWon(sales.prepaidUseSales)}</span></div>}
        </div>
      )}
      {sales.excludedPrepaid > 0 && (
        <p className="mb-1 text-[11px] text-zinc-400">
          ※ {settings.prepaidRecognition === "AT_SALE" ? "정액권 결제 시술" : "정액권 판매"} {formatWon(sales.excludedPrepaid)}은 매출에서 제외 (정액권 인정 시점 설정)
        </p>
      )}
      {settings.vatExcluded && <Line label="부가세 제외" sub="÷1.1" value={formatSignedWon(-result.vatDeduction)} muted />}
      {settings.cardFeeRate > 0 && (
        <Line label="카드수수료" sub={`카드 ${formatManWon(sales.cardSales)} × ${rateToPercent(settings.cardFeeRate)}%`} value={formatSignedWon(-result.cardFee)} muted />
      )}
      {(settings.vatExcluded || settings.cardFeeRate > 0) && <Line label="정산 기준액" value={formatWon(result.baseAmount)} />}
      <Line label={`× 인센티브율 ${rateLabel}`} value="" muted />
      {appliedRate.tierIndex !== null && (
        <p className="text-[11px] text-zinc-400">
          이번 달 매출 {formatManWon(sales.recognizedSales)}원 → {appliedRate.tierIndex + 1}구간 {rateLabel}
          {appliedRate.nextTier && ` · 다음 구간(${rateToPercent(appliedRate.nextTier.rate)}%)까지 ${formatWon(appliedRate.nextTier.remaining)}`}
        </p>
      )}
      <div className="my-1 border-t border-zinc-100" />
      <Line label="정산액" value={formatWon(result.settlementAmount)} strong />
      {adjustments.filter((a) => a.timing === "BEFORE_TAX").map((a) => (
        <Line key={a.id} label={a.label} sub="3.3% 전" value={formatSignedWon(a.amount)} muted />
      ))}
      {settings.withholding3_3 && (
        <Line
          label="3.3% 원천징수"
          sub={`소득세 ${result.incomeTax.toLocaleString("ko-KR")}+지방세 ${result.localTax.toLocaleString("ko-KR")}`}
          value={formatSignedWon(-result.withholding)}
          muted
        />
      )}
      {adjustments.filter((a) => a.timing === "AFTER_TAX").map((a) => (
        <Line key={a.id} label={a.label} sub="3.3% 후" value={formatSignedWon(a.amount)} muted />
      ))}
      <div className="my-1 border-t border-zinc-300" />
      <Line label="예상 지급액" value={formatWon(result.payout)} strong />
    </div>
  );
}

function ActualPayoutInput({ month, expected, initial }: { month: string; expected: number; initial: number | null }) {
  const [text, setText] = useState(initial === null ? "" : String(initial));
  const [saved, setSaved] = useState(false);

  const value = text === "" ? null : Number(text);
  const valid = value === null || (Number.isInteger(value) && value >= 0);

  async function save() {
    if (!valid) return;
    await setActualPayout(month, value);
    setSaved(true);
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">실제 받은 금액</span>
        <input
          type="number"
          inputMode="numeric"
          placeholder="명세서 금액"
          value={text}
          onChange={(e) => {
            setText(normalizeAmountInput(e.target.value));
            setSaved(false);
          }}
          onBlur={save}
          className="min-h-[44px] w-40 rounded-lg border border-zinc-200 px-3 text-right tabular-nums"
        />
      </label>
      {!valid && <FieldError message="0 이상의 숫자로 입력해주세요." />}
      {value !== null && valid && (
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-zinc-500">차이 (실제 − 예상)</span>
          <span className={`tabular-nums font-bold ${value - expected === 0 ? "text-zinc-900" : "text-red-600"}`}>
            {formatSignedWon(value - expected)}
          </span>
        </div>
      )}
      {saved && <p className="text-right text-[11px] text-zinc-400">저장됨</p>}
    </div>
  );
}

function AdjustmentSection({ month, adjustments, onChanged }: { month: string; adjustments: MonthlyAdjustment[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [amountText, setAmountText] = useState("");
  const [sign, setSign] = useState<"minus" | "plus">("minus");
  const [timing, setTiming] = useState<AdjustmentTiming>("AFTER_TAX");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function selectSign(next: "minus" | "plus") {
    setSign(next);
    // 기본값: 지급(+)은 3.3% 전, 공제(−)는 3.3% 후 (MASTER.md 5.3)
    setTiming(next === "plus" ? "BEFORE_TAX" : "AFTER_TAX");
  }

  async function add() {
    const amount = Number(amountText);
    if (label.trim() === "") return setError("항목 이름을 입력해주세요.");
    if (!Number.isInteger(amount) || amount <= 0) return setError("금액을 1원 이상 숫자로 입력해주세요.");
    try {
      await addAdjustment({
        id: newId(),
        month,
        label: label.trim(),
        amount: sign === "minus" ? -amount : amount,
        timing,
        createdAt: new Date().toISOString(),
      });
      setLabel("");
      setAmountText("");
      setError("");
      setOpen(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장에 실패했습니다.");
    }
  }

  async function copyPrevious() {
    const copied = await copyAdjustmentsFromMonth(shiftMonthKey(month, -1), month);
    setMessage(copied > 0 ? `지난달 항목 ${copied}개를 불러왔어요.` : "불러올 지난달 항목이 없어요.");
    onChanged();
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm">
      <div>
        <p className="text-sm font-semibold">월 공제 / 수당</p>
        <p className="text-xs text-zinc-500">재료비, 인턴비, 관리비, 보너스처럼 명세서에 있는 항목을 넣어주세요.</p>
      </div>

      {adjustments.length > 0 && (
        <ul className="flex flex-col divide-y divide-zinc-100">
          {adjustments.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              <span className="text-sm">
                {a.label} <span className="text-xs text-zinc-400">{TIMING_LABELS[a.timing]}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="tabular-nums text-sm">{formatSignedWon(a.amount)}</span>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`'${a.label}' 항목을 삭제할까요?`)) return;
                    await deleteAdjustment(a.id);
                    onChanged();
                  }}
                  className="min-h-[36px] px-2 text-xs text-zinc-400"
                  aria-label={`${a.label} 삭제`}
                >
                  삭제
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <div className="flex flex-col gap-3 rounded-xl bg-zinc-50 p-3">
          <div className="flex flex-wrap gap-1">
            {ADJUSTMENT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setLabel(preset);
                  selectSign(preset === "보너스" ? "plus" : "minus");
                }}
                className={`min-h-[36px] rounded-full border px-3 text-xs ${label === preset ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white"}`}
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            type="text"
            placeholder="항목 이름"
            value={label}
            maxLength={30}
            onChange={(e) => setLabel(e.target.value)}
            className="min-h-[44px] rounded-lg border border-zinc-200 bg-white px-3"
          />
          <ChoiceGroup
            ariaLabel="공제 또는 지급"
            options={[
              { value: "minus", label: "− 공제" },
              { value: "plus", label: "+ 지급" },
            ]}
            value={sign}
            onChange={selectSign}
          />
          <input
            type="number"
            inputMode="numeric"
            placeholder="금액"
            value={amountText}
            onChange={(e) => setAmountText(normalizeAmountInput(e.target.value))}
            className="min-h-[44px] rounded-lg border border-zinc-200 bg-white px-3 tabular-nums"
          />
          <div className="flex flex-col gap-1">
            <span className="text-xs text-zinc-500">3.3%를 떼기 전에 반영하나요, 뗀 후에 반영하나요?</span>
            <ChoiceGroup
              ariaLabel="반영 시점"
              options={[
                { value: "BEFORE_TAX", label: "3.3% 전" },
                { value: "AFTER_TAX", label: "3.3% 후" },
              ]}
              value={timing}
              onChange={setTiming}
            />
          </div>
          <FieldError message={error} />
          <div className="flex gap-2">
            <button type="button" onClick={() => { setOpen(false); setError(""); }} className="min-h-[44px] flex-1 rounded-xl bg-white text-sm">취소</button>
            <button type="button" onClick={add} className="min-h-[44px] flex-1 rounded-xl bg-zinc-900 text-sm font-semibold text-white">추가</button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => { setOpen(true); setMessage(""); }} className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 text-sm">+ 항목 추가</button>
          <button type="button" onClick={copyPrevious} className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 text-sm">지난달 항목 불러오기</button>
        </div>
      )}
      {message && <p className="text-xs text-zinc-500">{message}</p>}
    </section>
  );
}

async function fetchMonth(target: string): Promise<MonthData> {
  const [{ settings }, transactions, adjustments, actualPayout] = await Promise.all([
    getSettingsForMonth(target),
    listTransactions(target),
    listAdjustments(target),
    getActualPayout(target),
  ]);
  return { month: target, settings, transactions, adjustments, actualPayout };
}

export default function SettlementPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-400">불러오는 중...</p>}>
      <SettlementView />
    </Suspense>
  );
}

function SettlementView() {
  const gate = useSettingsGate();
  const router = useRouter();
  const query = useSearchParams().get("month");
  const month = query && /^\d{4}-\d{2}$/.test(query) ? query : currentMonthKey();
  const [data, setData] = useState<MonthData | null>(null);

  const reload = useCallback(() => {
    fetchMonth(month).then(setData);
  }, [month]);

  useEffect(() => {
    if (gate) fetchMonth(month).then(setData);
  }, [gate, month]);

  function changeMonth(next: string) {
    router.replace(next === currentMonthKey() ? "/settlement" : `/settlement?month=${next}`, { scroll: false });
  }

  if (!gate || !data || data.month !== month) return <p className="text-sm text-zinc-400">불러오는 중...</p>;

  const result = calculateMonth(data.transactions, data.adjustments, data.settings);
  const daysInMonth = getDaysInMonth(month);
  const leadingBlanks = getFirstWeekday(month);
  const byDate: Record<string, Transaction[]> = {};
  for (const tx of data.transactions) (byDate[tx.date] ??= []).push(tx);
  const isPast = month < currentMonthKey();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="이전 달" onClick={() => changeMonth(shiftMonthKey(month, -1))} className="min-h-[44px] min-w-[44px] text-xl text-zinc-500">‹</button>
        <h1 className="text-lg font-bold">{formatMonthLabel(month)}</h1>
        <button type="button" aria-label="다음 달" onClick={() => changeMonth(shiftMonthKey(month, 1))} className="min-h-[44px] min-w-[44px] text-xl text-zinc-500">›</button>
      </div>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <Breakdown result={result} settings={data.settings} adjustments={data.adjustments} />
        <div className="mt-3 border-t border-zinc-100 pt-3">
          <ActualPayoutInput key={`${month}-${data.actualPayout}`} month={month} expected={result.payout} initial={data.actualPayout} />
        </div>
        <Link href={`/settings/month/${month}`} className="mt-3 block text-right text-xs text-zinc-500 underline">
          {isPast ? "이 달 규칙이 틀렸나요? 이 달 설정 고치기" : "이 달 적용 설정 보기"}
        </Link>
      </section>

      <AdjustmentSection month={month} adjustments={data.adjustments} onChanged={reload} />

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-baseline justify-between">
          <p className="text-sm font-semibold">달력</p>
          <p className="text-[10px] text-zinc-400">위: 매출 · 아래: 정산 추정</p>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-zinc-400">
          {WEEKDAY_LABELS.map((day) => (
            <div key={day} className="py-1">{day}</div>
          ))}
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <div key={`blank-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const dateStr = buildDateString(month, day);
            const dayTx = byDate[dateStr] ?? [];
            const estimate = estimateDay(dayTx, data.settings, result.appliedRate.rate);
            return (
              <Link
                key={day}
                href={`/settlement/${dateStr}`}
                className={`flex h-14 flex-col items-center justify-start gap-0.5 overflow-hidden rounded-lg border py-1 active:bg-zinc-100 ${dayTx.length > 0 ? "border-zinc-200 bg-white text-zinc-800" : "border-zinc-100 bg-white text-zinc-400"}`}
              >
                <span className="text-[11px] font-medium">{day}</span>
                <span className="max-w-full truncate text-[9px] text-zinc-500">{formatManWon(estimate.recognizedSales)}</span>
                <span className="max-w-full truncate text-[9px] font-semibold text-zinc-700">{formatManWon(estimate.estimatedSettlement)}</span>
              </Link>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] text-zinc-400">날짜별 정산은 이번 달 요율로 나눈 추정치라 월 합계와 몇 원 차이가 날 수 있어요.</p>
      </section>
    </div>
  );
}
