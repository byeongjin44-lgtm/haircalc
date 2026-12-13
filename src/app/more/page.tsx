"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import InstallPwaButton from "@/components/InstallPwaButton";
import { todayDateString } from "@/lib/settlement/format";
import { readLegacyData } from "@/lib/settlement/legacy";
import { exportBackup, importBackup, validateBackup, wipeAllData } from "@/lib/settlement/storage";

const LINKS = [
  { href: "/settings", label: "정산 설정", description: "인센티브율, 부가세, 카드수수료, 3.3%, 정액권" },
  { href: "/settings/guide", label: "사용 설명서", description: "설정 방법과 월말 검산하는 법" },
  { href: "/privacy", label: "개인정보처리방침", description: "데이터는 이 기기에만 저장돼요" },
] as const;

function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function MorePage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [legacy, setLegacy] = useState<Record<string, unknown[]> | null>(null);

  useEffect(() => {
    (async () => setLegacy(await readLegacyData().catch(() => null)))();
  }, []);

  async function handleExport() {
    downloadJson(await exportBackup(), `haircalc-backup-${todayDateString()}.json`);
    setMessage("백업 파일을 내려받았어요.");
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setMessage("파일을 읽을 수 없어요. 백업 JSON 파일인지 확인해주세요.");
      return;
    }
    if (!validateBackup(parsed)) {
      setMessage("이 앱(v1) 백업 파일이 아니에요. 이전 버전 백업은 복원할 수 없어요.");
      return;
    }
    if (!window.confirm("복원하면 지금 저장된 데이터가 모두 백업 내용으로 바뀝니다. 계속할까요?")) return;
    await importBackup(parsed);
    setMessage("복원했어요.");
  }

  async function handleWipe() {
    if (!window.confirm("모든 데이터(설정, 매출, 월 공제, 실제 지급액)를 삭제할까요? 되돌릴 수 없어요.")) return;
    await wipeAllData();
    setMessage("모든 데이터를 삭제했어요. 홈으로 가면 처음 설정부터 시작해요.");
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">더보기</h1>

      <ul className="flex flex-col gap-2">
        {LINKS.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm active:bg-zinc-50">
              <span>
                <span className="block font-semibold">{item.label}</span>
                <span className="block text-xs text-zinc-500">{item.description}</span>
              </span>
              <span className="text-zinc-300">›</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <InstallPwaButton />
      </div>

      <section className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <p className="font-semibold">데이터</p>
          <p className="text-xs text-zinc-500">데이터는 이 휴대폰 브라우저에만 저장돼요. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 백업하세요.</p>
        </div>
        <button type="button" onClick={handleExport} className="min-h-[48px] rounded-xl border border-zinc-200 text-sm">백업 파일 내려받기</button>
        <button type="button" onClick={() => fileInputRef.current?.click()} className="min-h-[48px] rounded-xl border border-zinc-200 text-sm">백업 파일로 복원</button>
        <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={handleFile} className="hidden" />
        <button type="button" onClick={handleWipe} className="min-h-[48px] rounded-xl border border-red-200 text-sm text-red-600">전체 삭제</button>
        {message && <p role="status" className="text-sm text-zinc-600">{message}</p>}
      </section>

      {legacy && (
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm">
          <p className="font-semibold">이전 버전(v0.1) 데이터</p>
          <p className="text-xs leading-relaxed text-zinc-500">
            이 기기에 예전 버전 기록이 남아 있어요. 새 버전과 계산 방식이 달라 자동으로 옮기지 않았어요.
            원본은 그대로 보관되어 있고, 아래 버튼으로 파일로 받아둘 수 있어요.
          </p>
          <button
            type="button"
            onClick={() => downloadJson({ app: "haircalc", format: "v0.1-raw", exportedAt: new Date().toISOString(), stores: legacy }, `haircalc-v0.1-${todayDateString()}.json`)}
            className="min-h-[48px] rounded-xl border border-zinc-200 text-sm"
          >
            이전 버전 데이터 내려받기
          </button>
        </section>
      )}
    </div>
  );
}
