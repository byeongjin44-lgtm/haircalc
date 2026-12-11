"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSettingsGate } from "@/components/useSettingsGate";
import { calculateMonth, type MonthResult } from "@/lib/settlement/calc";
import { formatWon, rateToPercent } from "@/lib/settlement/format";
import { currentMonthKey, formatMonthLabel } from "@/lib/settlement/month";
import { getSettingsForMonth, listAdjustments, listTransactions } from "@/lib/settlement/storage";

export default function HomePage() {
  const gate = useSettingsGate();
  const [result, setResult] = useState<MonthResult | null>(null);
  const month = currentMonthKey();

  useEffect(() => {
    if (!gate) return;
    (async () => {
      const [{ settings }, transactions, adjustments] = await Promise.all([
        getSettingsForMonth(month),
        listTransactions(month),
        listAdjustments(month),
      ]);
      setResult(calculateMonth(transactions, adjustments, settings));
    })();
  }, [gate, month]);

  if (!gate || !result) return <p className="text-sm text-zinc-400">불러오는 중...</p>;

  const next = result.appliedRate.nextTier;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">{formatMonthLabel(month)}</h1>

      <Link href="/settlement" className="rounded-2xl bg-white p-5 shadow-sm active:bg-zinc-50">
        <p className="text-sm text-zinc-500">이번 달 예상 지급액</p>
        <p className="mt-1 break-words text-4xl font-bold tabular-nums">{formatWon(result.payout)}</p>
        <p className="mt-2 text-xs text-zinc-400">계산 내역 보기 ›</p>
      </Link>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-zinc-500">인정 매출</p>
          <p className="mt-1 break-words text-lg font-semibold tabular-nums">{formatWon(result.sales.recognizedSales)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-zinc-500">거래 건수</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{result.sales.count}건</p>
        </div>
      </section>

      {next && (
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-zinc-500">다음 구간 ({rateToPercent(next.rate)}%)까지</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{formatWon(next.remaining)}</p>
        </section>
      )}

      <Link href="/entry" className="flex min-h-[56px] items-center justify-center rounded-2xl bg-zinc-900 text-base font-semibold text-white">
        + 매출 등록
      </Link>
    </div>
  );
}
