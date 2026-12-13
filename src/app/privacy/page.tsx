import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";

export const metadata: Metadata = {
  title: `개인정보처리방침 - ${APP_NAME}`,
};

const EFFECTIVE_DATE = "2026년 12월 13일";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bold">{title}</h2>
      <div className="flex flex-col gap-2 text-sm leading-relaxed text-zinc-700">{children}</div>
    </section>
  );
}

/** Google Play 등록용 개인정보처리방침. 앱이 서버로 데이터를 보내지 않는다는 사실만 기술한다. */
export default function PrivacyPage() {
  return (
    <article className="flex flex-col gap-5 rounded-2xl bg-white p-5 shadow-sm">
      <div>
        <h1 className="text-xl font-bold">개인정보처리방침</h1>
        <p className="mt-1 text-xs text-zinc-500">시행일: {EFFECTIVE_DATE}</p>
      </div>

      <p className="text-sm leading-relaxed text-zinc-700">
        {APP_NAME}(이하 &ldquo;앱&rdquo;)은 헤어 디자이너가 자신의 매출과 예상 정산액을 기록하는 개인용 도구입니다.
        앱은 이용자의 개인정보를 수집하거나 서버로 전송하지 않습니다.
      </p>

      <Section title="1. 수집하는 정보">
        <p>앱은 회원가입이나 로그인이 없으며, 이름·연락처·고객 정보 등 개인정보를 수집하지 않습니다.</p>
      </Section>

      <Section title="2. 이용자가 입력한 데이터의 저장">
        <p>
          이용자가 입력한 정산 설정, 매출 기록, 월 공제·수당, 실제 지급액은 이용자 기기의 브라우저 저장소(IndexedDB)에만 저장됩니다.
          이 데이터는 개발자나 제3자에게 전송되지 않으며, 개발자는 이 데이터에 접근할 수 없습니다.
        </p>
        <p>
          앱을 삭제하거나 브라우저 데이터를 지우면 저장된 데이터도 함께 삭제되며 복구할 수 없습니다.
          이용자는 앱의 &ldquo;백업 파일 내려받기&rdquo; 기능으로 직접 데이터를 보관할 수 있습니다.
        </p>
      </Section>

      <Section title="3. 제3자 제공 및 분석 도구">
        <p>앱은 광고, 분석, 추적 도구를 사용하지 않으며, 어떤 데이터도 제3자에게 제공하지 않습니다.</p>
      </Section>

      <Section title="4. 호스팅 서비스">
        <p>
          앱 화면은 Vercel Inc.의 호스팅 서비스를 통해 제공됩니다. 화면을 불러올 때 호스팅 서비스가 일반적인 웹 접속 기록(IP 주소, 접속 시각, 기기·브라우저 정보 등)을 처리할 수 있으며,
          이는 Vercel의 개인정보처리방침을 따릅니다. 이 기록에는 이용자가 앱에 입력한 매출·정산 데이터가 포함되지 않습니다.
        </p>
      </Section>

      <Section title="5. 데이터 삭제">
        <p>이용자는 앱의 더보기 → 전체 삭제로 언제든지 기기에 저장된 모든 데이터를 삭제할 수 있습니다.</p>
      </Section>

      <Section title="6. 아동의 개인정보">
        <p>앱은 아동을 대상으로 하지 않으며, 아동의 개인정보를 수집하지 않습니다.</p>
      </Section>

      <Section title="7. 방침 변경">
        <p>이 방침이 바뀌면 이 페이지에 변경 내용과 시행일을 게시합니다.</p>
      </Section>

      <Section title="8. 문의">
        <p>개인정보 관련 문의는 Google Play 스토어의 앱 등록정보에 표시된 개발자 이메일로 보내주세요.</p>
      </Section>
    </article>
  );
}
