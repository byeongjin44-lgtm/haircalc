"use client";

import { useRouter } from "next/navigation";
import SettingsForm from "@/components/SettingsForm";
import { createDefaultSettings } from "@/lib/settlement/calc";
import { currentMonthKey } from "@/lib/settlement/month";
import { saveCurrentSettings } from "@/lib/settlement/storage";

export default function SetupPage() {
  const router = useRouter();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">처음 설정</h1>
        <p className="mt-1 text-sm text-zinc-500">
          내 매장 정산 방식을 5가지만 알려주세요. 나중에 더보기 → 정산 설정에서 바꿀 수 있어요.
        </p>
      </div>
      <SettingsForm
        initial={createDefaultSettings()}
        submitLabel="설정 완료하고 시작하기"
        onSubmit={async (settings) => {
          await saveCurrentSettings(settings, currentMonthKey());
          router.replace("/");
        }}
      />
    </div>
  );
}
