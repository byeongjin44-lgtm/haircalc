"use client";

import { useEffect, useRef, useState } from "react";
import ChoiceGroup from "@/components/ChoiceGroup";
import { FieldError } from "@/components/FieldError";
import { useSettingsGate } from "@/components/useSettingsGate";
import { useSuccessOverlay } from "@/components/SuccessOverlay";
import { calculateMonth } from "@/lib/settlement/calc";
import { formatSignedWon, formatWon, normalizeAmountInput, todayDateString } from "@/lib/settlement/format";
import { monthKeyOf } from "@/lib/settlement/month";
import { KIND_LABELS, PAYMENT_LABELS } from "@/lib/settlement/labels";
import {
  addTransaction,
  getSettingsForMonth,
  listAdjustments,
  listTransactions,
  newId,
} from "@/lib/settlement/storage";
import type {
  MonthlyAdjustment,
  PaymentMethod,
  SettlementSettings,
  Transaction,
  TransactionKind,
} from "@/lib/settlement/types";

interface MonthContext {
  month: string;
  settings: SettlementSettings;
  transactions: Transaction[];
  adjustments: MonthlyAdjustment[];
}

const KIND_OPTIONS = (["SERVICE", "PREPAID_SALE"] as const).map((value) => ({ value, label: KIND_LABELS[value] }));
const PAYMENT_OPTIONS = (["CARD", "CASH", "PREPAID"] as const).map((value) => ({ value, label: PAYMENT_LABELS[value] }));

export default function EntryPage() {
  const gate = useSettingsGate();
  const { showSuccess } = useSuccessOverlay();
  const amountRef = useRef<HTMLInputElement>(null);

  const [date, setDate] = useState(todayDateString);
  const [amountText, setAmountText] = useState("");
  const [kind, setKind] = useState<TransactionKind>("SERVICE");
  const [payment, setPayment] = useState<PaymentMethod>("CARD");
  const [memo, setMemo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [context, setContext] = useState<MonthContext | null>(null);

  const month = monthKeyOf(date);

  useEffect(() => {
    if (!gate) return;
    let cancelled = false;
    (async () => {
      const [{ settings }, transactions, adjustments] = await Promise.all([
        getSettingsForMonth(month),
        listTransactions(month),
        listAdjustments(month),
      ]);
      if (!cancelled) setContext({ month, settings, transactions, adjustments });
    })();
    return () => {
      cancelled = true;
    };
  }, [gate, month]);

  if (!gate) return <p className="text-sm text-zinc-400">불러오는 중...</p>;

  const amount = Number(amountText);
  const amountValid = amountText !== "" && Number.isInteger(amount) && amount > 0;

  // 저장 전 미리보기: 이 거래를 넣었을 때 이번 달 예상 지급액이 얼마나 바뀌는지
  let preview: { delta: number; recognized: boolean } | null = null;
  if (amountValid && context && context.month === month) {
    const draft: Transaction = { id: "draft", date, amount, kind, payment, createdAt: "" };
    const before = calculateMonth(context.transactions, context.adjustments, context.settings);
    const after = calculateMonth([...context.transactions, draft], context.adjustments, context.settings);
    preview = { delta: after.payout - before.payout, recognized: after.sales.recognizedSales !== before.sales.recognizedSales };
  }

  function selectKind(next: TransactionKind) {
    setKind(next);
    if (next === "PREPAID_SALE" && payment === "PREPAID") setPayment("CARD");
  }

  async function handleSave() {
    if (!amountValid) {
      setError("금액을 1원 이상 숫자로 입력해주세요.");
      amountRef.current?.focus();
      return;
    }
    if (!date) {
      setError("날짜를 선택해주세요.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const tx: Transaction = {
        id: newId(),
        date,
        amount,
        kind,
        payment,
        memo: memo.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      await addTransaction(tx);
      setContext((prev) => (prev && prev.month === month ? { ...prev, transactions: [...prev.transactions, tx] } : prev));
      // 연속 입력: 금액·메모만 비우고 날짜·종류·결제는 유지
      setAmountText("");
      setMemo("");
      showSuccess(`${formatWon(amount)} 저장했습니다.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">매출 등록</h1>

      <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-zinc-500">금액</span>
          <div className="flex items-center gap-2">
            <input
              ref={amountRef}
              type="number"
              inputMode="numeric"
              placeholder="0"
              value={amountText}
              onChange={(e) => {
                setAmountText(normalizeAmountInput(e.target.value));
                setError("");
              }}
              className={`min-h-[64px] w-full rounded-xl border px-4 text-3xl font-bold tabular-nums ${error && !amountValid ? "border-red-500" : "border-zinc-200"}`}
            />
            <span className="text-lg text-zinc-500">원</span>
          </div>
          {amountValid && <span className="text-right text-xs text-zinc-400">{formatWon(amount)}</span>}
        </label>

        <div className="flex flex-col gap-1">
          <span className="text-sm text-zinc-500">종류</span>
          <ChoiceGroup ariaLabel="거래 종류" options={KIND_OPTIONS} value={kind} onChange={selectKind} />
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-sm text-zinc-500">결제</span>
          <ChoiceGroup
            ariaLabel="결제 수단"
            options={PAYMENT_OPTIONS}
            value={payment}
            onChange={setPayment}
            disabledValues={kind === "PREPAID_SALE" ? ["PREPAID"] : []}
          />
          {payment === "PREPAID" && (
            <span className="text-xs text-zinc-500">정액권에서 실제로 차감된 금액을 입력하세요.</span>
          )}
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-zinc-500">날짜</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-[48px] rounded-xl border border-zinc-200 px-3"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-zinc-500">메모 (선택)</span>
          <input
            type="text"
            value={memo}
            maxLength={100}
            onChange={(e) => setMemo(e.target.value)}
            className="min-h-[48px] rounded-xl border border-zinc-200 px-3"
          />
        </label>
      </section>

      {preview && (
        <p className="rounded-xl bg-zinc-100 px-4 py-3 text-center text-sm text-zinc-700">
          {preview.recognized ? (
            <>이번 달 예상 지급액 <b className="tabular-nums">{formatSignedWon(preview.delta)}</b></>
          ) : (
            <>현재 설정에서는 이 거래가 내 매출로 잡히지 않아요 (정액권 인정 시점 설정)</>
          )}
        </p>
      )}

      <FieldError message={error} />

      <button
        type="button"
        disabled={busy}
        onClick={handleSave}
        className="min-h-[56px] rounded-2xl bg-zinc-900 text-base font-semibold text-white disabled:opacity-50"
      >
        {busy ? "저장 중..." : "저장"}
      </button>
    </div>
  );
}
