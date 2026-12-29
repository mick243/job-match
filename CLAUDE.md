# job-match
나만 쓰는 채용 공고 매칭 도구. 수집은 Vercel 예약 실행(매일 10시대), 화면은 비밀번호를 건 Vercel 또는 내 PC.

- 목표와 범위: docs/PRD.md (범위 밖 기능은 먼저 묻기)
- 데이터 모양: schemas/ (바꾸면 fixtures와 시험도 함께)
- 수집: 원티드·사람인·잡코리아·인디스워크 스크래핑(2026-12-23 사용자 결정, 2026-12-24 Vercel 에서 수집하기로 바꿈). 자소설닷컴은 거절(403)해서 안 함
- robots.txt 가 막은 경로, 로그인, 탐지 우회(가짜 User-Agent, 프록시 등)는 하지 않기. 403·429면 멈추기
- 에이전트가 직접 curl·WebFetch 로 공고를 수집하지 않기 (수집은 npm run collect 로만. 파서를 만들거나 고칠 때 구조 확인용 소량 요청만 가능)
- 외부 요청은 src/http.ts 의 apiFetch 만 쓰기 (허용 주소 추가는 먼저 묻기). 예외: 배포 저장소 src/store.ts 의 *.upstash.io, AI 판단 src/http.ts 의 aiFetch(api.anthropic.com/v1/messages, 2026-12-29 사용자 허용)
- 배포 화면은 비밀번호 없이 열리면 안 됨. 수집 결과를 공개하지 않기
- 시험은 fixtures/ 로만. npm run collect 는 실제 사이트를 부르므로 필요할 때만
- 끝났다고 말하기 전에 npm run check 결과를 보여 주기
- 에이전트가 같은 실수를 하면 docs/failures.md 에 적고 검사나 규칙을 하나 늘리기
