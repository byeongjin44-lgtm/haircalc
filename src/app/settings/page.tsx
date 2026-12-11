"use client";

import { useEffect, useState } from "react";
import SettingsForm from "@/components/SettingsForm";
import { useSuccessOverlay } from "@/components/SuccessOverlay";
import { createDefaultSettings } from "@/lib/settlement/calc";
import { currentMonthKey, formatMonthLabel } from "@/lib/settlement/month";
import { getCurrentSettings, saveCurrentSettings } from "@/lib/settlement/storage";
import type { SettlementSettings } from "@/lib/settlement/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettlementSettings | null>(null);
  const { showSuccess } = useSuccessOverlay();
  const month = currentMonthKey();

  useEffect(() => {
    (async () => setSettings((await getCurrentSettings()) ?? createDefaultSettings()))();
  }, []);

  if (!settings) return <p className="text-sm text-zinc-400">불러오는 중...</p>;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">정산 설정</h1>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          바꾼 설정은 <b>{formatMonthLabel(month)}부터</b> 적용돼요. 지난 달 금액은 바뀌지 않아요.
          지난 달 규칙이 틀렸다면 월정산 화면에서 그 달 설정만 고쳐주세요.
        </p>
      </div>
      <SettingsForm
        initial={settings}
        submitLabel="저장"
        onSubmit={async (next) => {
          await saveCurrentSettings(next, month);
          showSuccess("설정을 저장했습니다.");
        }}
      />
    </div>
  );
}
