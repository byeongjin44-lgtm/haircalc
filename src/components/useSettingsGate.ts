"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getCurrentSettings } from "@/lib/settlement/storage";
import type { SettlementSettings } from "@/lib/settlement/types";

/** 현재 설정을 읽고, 아직 첫 설정을 안 했으면 /setup으로 보낸다. 로딩 중에는 null. */
export function useSettingsGate(): SettlementSettings | null {
  const router = useRouter();
  const [settings, setSettings] = useState<SettlementSettings | null>(null);

  useEffect(() => {
    (async () => {
      const current = await getCurrentSettings();
      if (!current) {
        router.replace("/setup");
        return;
      }
      setSettings(current);
    })();
  }, [router]);

  return settings;
}
