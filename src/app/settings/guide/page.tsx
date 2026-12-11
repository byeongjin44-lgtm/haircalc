import Link from "next/link";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="font-bold">{title}</h2>
      <div className="flex flex-col gap-2 text-sm leading-relaxed text-zinc-700">{children}</div>
    </section>
  );
}

export default function GuidePage() {
  return (
    <div className="flex flex-col gap-4">
      <Link href="/more" className="text-sm text-zinc-500">‹ 더보기</Link>
      <h1 className="text-xl font-bold">사용 설명서</h1>

      <Section title="이 앱이 하는 일">
        <p>매출만 적으면, 내 매장 정산 방식으로 이번 달 받을 돈을 <b>급여명세와 같은 순서</b>로 계산해요.</p>
        <pre className="overflow-x-auto rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600">{`월 매출 합계
 → 부가세 빼기 (÷1.1, 설정 시)
 → 카드수수료 빼기 (설정 시)
 → × 인센티브율 (단일 / 구간제)
 → ± 3.3% 전 수당 (보너스 등)
 → − 3.3%
 → ± 3.3% 후 공제 (재료비 등)
 = 예상 지급액`}</pre>
      </Section>

      <Section title="1. 처음 설정 (5가지)">
        <p><b>인센티브율</b>: 비율이 하나면 단일, 월 매출에 따라 올라가면 구간제. 구간제는 이번 달 매출이 속한 구간의 비율이 매출 <b>전체</b>에 적용돼요.</p>
        <p><b>부가세</b>: &ldquo;부가세 빼고 정산&rdquo;이면 네. 결제금액 ÷ 1.1로 계산해요.</p>
        <p><b>카드수수료</b>: 카드 매출에서 수수료를 빼는 매장이면 비율 입력.</p>
        <p><b>3.3%</b>: 프리랜서면 보통 네. 소득세 3% + 지방소득세 0.3%를 각각 10원 미만 버려서 계산해요.</p>
        <p><b>정액권</b>: 팔 때 내 매출로 잡히는지, 손님이 쓸 때 잡히는지 골라주세요.</p>
      </Section>

      <Section title="2. 매출 등록">
        <p>금액, 종류(시술 / 정액권 판매), 결제(카드 / 현금·이체 / 정액권)만 고르면 끝이에요.</p>
        <p>정액권으로 시술했다면 결제를 <b>정액권</b>으로, 금액은 정액권에서 <b>실제로 차감된 금액</b>을 넣으세요.</p>
        <p>잘못 넣은 매출은 월정산 → 날짜 → 삭제 후 다시 등록해주세요.</p>
      </Section>

      <Section title="3. 월 공제 / 수당">
        <p>재료비, 인턴비, 관리비, 보너스처럼 명세서에 있는 항목은 월정산 화면의 <b>월 공제 / 수당</b>에 넣어요.</p>
        <p>3.3%를 떼기 <b>전</b>에 반영되는지 <b>후</b>에 반영되는지 명세서를 보고 고르세요. 모르겠으면 기본값(수당은 전, 공제는 후)으로 두세요.</p>
        <p>타 디자이너가 내 정액권 손님을 시술해서 환수되는 금액도 여기에 공제로 넣으면 돼요.</p>
        <p>매달 같은 항목은 <b>지난달 항목 불러오기</b>로 한 번에 가져와요.</p>
      </Section>

      <Section title="4. 월말 검산">
        <p>급여명세를 받으면 월정산 화면 <b>실제 받은 금액</b>에 입력하세요. 예상 지급액과의 차이가 바로 보여요.</p>
        <p>차이가 나면 계산 내역을 명세서와 한 줄씩 비교해 보세요. 규칙이 틀렸다면 그 달 화면의 <b>이 달 설정 고치기</b>로 그 달만 바로잡을 수 있어요.</p>
      </Section>

      <Section title="알아두세요">
        <p>설정을 바꾸면 이번 달부터 적용되고, 지난 달 금액은 바뀌지 않아요.</p>
        <p>데이터는 이 휴대폰 브라우저에만 저장돼요. 더보기 → 백업 파일 내려받기로 가끔 백업해주세요.</p>
        <p>표시되는 금액은 예상치이며 세무 확정액이 아니에요.</p>
      </Section>
    </div>
  );
}
