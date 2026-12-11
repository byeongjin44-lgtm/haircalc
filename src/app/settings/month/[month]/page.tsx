"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import SettingsForm from "@/components/SettingsForm";
import { useSuccessOverlay } from "@/components/SuccessOverlay";
import { formatMonthLabel } from "@/lib/settlement/month";
import { getSettingsForMonth, saveMonthSettings } from "@/lib/settlement/storage";
import type { SettlementSettings } from "@/lib/settlement/types";

/** 그 달 설정 snapshot만 고친다 (MASTER.md 7장 4번). 현재 설정은 바뀌지 않는다. */
export default function MonthSettingsPage() {
  const { month } = useParams<{ month: string }>();
  const router = useRouter();
  const { showSuccess } = useSuccessOverlay();
  const [settings, setSettings] = useState<SettlementSettings | null>(null);
  const valid = /^\d{4}-\d{2}$/.test(month);

  useEffect(() => {
    if (!valid) return;
    (async () => setSettings((await getSettingsForMonth(month)).settings))();
  }, [month, valid]);

  if (!valid) return <p className="text-sm text-zinc-500">잘못된 월입니다.</p>;
  if (!settings) return <p className="text-sm text-zinc-400">불러오는 중...</p>;

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/settlement?month=${month}`} className="text-sm text-zinc-500">‹ 월정산</Link>
      <div>
        <h1 className="text-xl font-bold">{formatMonthLabel(month)} 설정</h1>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          이 달 계산에만 적용돼요. 앞으로의 기본 설정은 바뀌지 않아요.
          급여명세와 비교하다 규칙이 틀린 걸 알았을 때 고쳐주세요.
        </p>
      </div>
      <SettingsForm
        initial={settings}
        submitLabel={`${formatMonthLabel(month)}에만 적용`}
        onSubmit={async (next) => {
          await saveMonthSettings(month, next);
          showSuccess("이 달 설정을 저장했습니다.");
          router.push(`/settlement?month=${month}`);
        }}
      />
    </div>
  );
}
