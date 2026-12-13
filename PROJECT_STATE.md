# PROJECT_STATE.md

# 프리랜서 미용사 월급/정산 계산기 (HairCalc) — PROJECT STATE

마지막 업데이트: 2026-12-13

## 현재 상태 — v1 MVP (14일 테스트용), Production 반영

- MASTER.md v1 개편에 맞춰 앱을 "거래는 매출만 기록, 정산은 월 단위로 한 번 계산" 구조로 다시 만들었다.
- 2026-12-11 사용자 결정(배포 방법 A)으로 `dev`를 `main`에 fast-forward 병합해 Production(https://haircalc.vercel.app/)에 반영했다.
  기존 v0.1 사용자도 v1 화면을 보게 되며, v0.1 데이터는 기기에 남아 있고 더보기에서 내려받을 수 있다.
- v0.1.0 태그(8d7a871)는 그대로 둔다. 되돌려야 하면 그 태그 기준으로 main을 복구한다.
- 검증 (2026-12-11):
  - `npm test` 55/55 통과, `npm run lint`, `npm run build` 통과
  - 로컬 프로덕션 서버 + Playwright(390px)로 전체 흐름 확인:
    첫 설정 → 매출 등록(미리보기) → 월정산 계산 내역 → 월 조정 → 실제 지급액/차이 → 새로고침 유지 →
    설정 변경 후 지난 달 불변 → 지난 달 설정만 구간제로 수정 → 일별 상세 삭제 → v0.1 데이터 내려받기 표시.
    MASTER 5.4 예시(예상 지급액 1,968,791원)와 화면 값 일치, 가로 스크롤 없음, 콘솔 오류 없음.
  - 실제 휴대폰(iOS Safari / Android Chrome) 확인은 아직 안 했다.

### v1 MVP 포함 기능
- 첫 실행 설정 (5개 질문: 인센티브율 단일/구간제, 부가세 ÷1.1, 카드수수료, 3.3%, 정액권 인정 시점)
- 매출 등록 (금액, 시술/정액권 판매, 카드/현금·이체/정액권, 날짜, 메모) + 예상 지급액 변화 미리보기
- 월정산: 급여명세 순서 계산 내역, 구간 표시/다음 구간까지 남은 매출, 실제 지급액 입력과 차이
- 월 공제/수당 (빠른 이름 선택, 3.3% 전/후, 지난달 항목 불러오기)
- 달력 (하루 매출 / 하루 정산 추정) → 일별 상세 → 거래 삭제
- 월 단위 설정 snapshot, 지난 달 설정만 따로 수정 (`/settings/month/[month]`)
- JSON 백업/복원, 전체 삭제, PWA, 사용 설명서
- v0.1 데이터가 이 기기에 있으면 원본 JSON 내려받기 (자동 이관 없음)

### 코드 구조
- `src/lib/settlement/`
  - `types.ts` 도메인 타입 / `calc.ts` 월 계산 (순수 함수) / `repository.ts` 저장 + 월 snapshot 규칙 (store 주입)
  - `storage.ts` 브라우저 IndexedDB 바인딩 / `backup.ts` 백업·복원 / `legacy.ts` v0.1 DB 읽기 전용
  - `recordStore*.ts` 저장소 추상화 (IndexedDB `haircalc-v1` / 테스트용 메모리)
  - `format.ts`, `month.ts`, `labels.ts`
- 화면: `/` 홈, `/setup`, `/entry`, `/settlement`, `/settlement/[date]`, `/settings`, `/settings/month/[month]`, `/settings/guide`, `/more`
- 하단 탭: 홈 · 등록 · 월정산 · 더보기

### 현재 정책
- 거래는 수정하지 않는다. 잘못 입력하면 삭제 후 다시 등록한다.
- 데이터는 기기 브라우저(IndexedDB)에만 저장. 기기 변경 대비는 JSON 백업.
- v0.1 DB(`haircalc`)는 건드리지 않는다. v0.1 백업 파일은 v1에서 복원할 수 없다.

## Android 출시 준비 (Play 스토어, TWA 방식)

- 결정: 도메인 구입 없이 `haircalc.vercel.app` 그대로 TWA로 감싸 출시한다.
  데이터가 도메인(origin)에 묶여 있으므로 **Vercel 프로젝트 이름 변경·삭제 금지**.
- 완료(`dev`): 개인정보처리방침 페이지 `/privacy` (더보기에 링크). 앱은 서버 전송·분석 도구가 없음을 확인하고 그대로 기술.
  Play 등록에는 공개 URL이 필요하므로 `main`(Production) 반영이 필요하다.
- 남은 단계:
  1. Google Play 개발자 계정 생성 (사용자)
  2. TWA 패키지(.aab) 생성 (Bubblewrap 또는 PWABuilder)
  3. `public/.well-known/assetlinks.json` 배포 — Play App Signing SHA-256 지문 필요
  4. 스토어 등록정보 (설명, 512 아이콘, 1024×500 대표 이미지, 스크린샷, 콘텐츠 등급, 데이터 보안)
  5. 비공개 테스트: 2023-11-13 이후 개인 계정은 테스터 12명 이상이 14일 연속 참여해야 프로덕션 신청 가능 → 14일 테스트를 이걸로 겸한다

## NEXT

1. 실제 휴대폰에서 확인 (iOS Safari, Android Chrome, 홈 화면 설치 후 실행)
2. 14일 테스트 관찰 항목
   - 실제 급여명세와 예상 지급액이 맞는지, 안 맞으면 어느 줄에서 차이가 나는지
   - 5개 질문으로 설정이 끝나는지, 구간제 이해도
   - 3.3% 절사 방식과 월 조정 3.3% 전/후 기본값이 명세서와 맞는지
   - 정액권 처리(인정 시점 한 가지)로 충분한지
   - 입력 속도, 매달 반복되는 공제 입력 부담
3. 테스트 결과에 따라 MASTER.md 11장 Later 우선순위 조정, 필요하면 v0.1 자동 이관(9.2)

## 이전 기록

v0.1.0(2026-10-14, tag `v0.1.0`, commit 8d7a871)까지의 상세 작업 기록은 git 기록에 있다
(`git show v0.1.0:PROJECT_STATE.md`).
