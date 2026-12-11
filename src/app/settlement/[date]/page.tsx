"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import TransactionActions from "@/components/TransactionActions";
import { calculateMonth, estimateDay, isRecognized } from "@/lib/settlement/calc";
import { formatWon } from "@/lib/settlement/format";
import { KIND_LABELS, PAYMENT_LABELS } from "@/lib/settlement/labels";
import { monthKeyOf } from "@/lib/settlement/month";
import { getSettingsForMonth, listAdjustments, listTransactions } from "@/lib/settlement/storage";
import type { SettlementSettings, Transaction } from "@/lib/settlement/types";

interface DayData {
  settings: SettlementSettings;
  monthTransactions: Transaction[];
  monthRate: number;
}

async function fetchDay(month: string): Promise<DayData> {
  const [{ settings }, monthTransactions, adjustments] = await Promise.all([
    getSettingsForMonth(month),
    listTransactions(month),
    listAdjustments(month),
  ]);
  const monthRate = calculateMonth(monthTransactions, adjustments, settings).appliedRate.rate;
  return { settings, monthTransactions, monthRate };
}

function formatDateLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][new Date(y, m - 1, d).getDay()];
  return `${m}월 ${d}일 (${weekday})`;
}

export default function DailyDetailPage() {
  const { date } = useParams<{ date: string }>();
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const month = valid ? monthKeyOf(date) : "";
  const [data, setData] = useState<DayData | null>(null);

  const load = useCallback(() => {
    fetchDay(month).then(setData);
  }, [month]);

  useEffect(() => {
    if (valid) fetchDay(month).then(setData);
  }, [valid, month]);

  if (!valid) return <p className="text-sm text-zinc-500">잘못된 날짜입니다.</p>;
  if (!data) return <p className="text-sm text-zinc-400">불러오는 중...</p>;

  const dayTx = data.monthTransactions.filter((tx) => tx.date === date);
  const estimate = estimateDay(dayTx, data.settings, data.monthRate);

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/settlement?month=${month}`} className="text-sm text-zinc-500">‹ 월정산</Link>
      <h1 className="text-xl font-bold">{formatDateLabel(date)}</h1>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-zinc-500">인정 매출</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{formatWon(estimate.recognizedSales)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-zinc-500">정산 추정</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{formatWon(estimate.estimatedSettlement)}</p>
        </div>
      </section>

      {dayTx.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-zinc-500">이 날 등록된 매출이 없어요.</p>
          <Link href="/entry" className="min-h-[44px] rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white">매출 등록</Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {dayTx.map((tx) => {
            const recognized = isRecognized(tx, data.settings.prepaidRecognition);
            return (
              <li key={tx.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
                <div className="min-w-0">
                  <p className="text-base font-bold tabular-nums">{formatWon(tx.amount)}</p>
                  <p className="text-xs text-zinc-500">
                    {KIND_LABELS[tx.kind]} · {PAYMENT_LABELS[tx.payment]}
                    {!recognized && <span className="ml-1 text-zinc-400">(매출 제외)</span>}
                  </p>
                  {tx.memo && <p className="mt-0.5 truncate text-xs text-zinc-400">{tx.memo}</p>}
                </div>
                <TransactionActions transaction={tx} onDeleted={load} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
