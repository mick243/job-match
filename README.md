# job-match

```powershell
npm install
```

```powershell
npm run check
```

원티드, 사람인, 잡코리아, 인디스워크 공고와 본문을 가져와요. 요청 사이에 3초를 쉬어서 처음에는 20분 넘게 걸릴 수 있어요. 검색어와 건수는 `config/sources.json`, 내 기술과 조건은 `config/profile.json` 에서 바꿔요.

```powershell
npm run collect
```

PC에서도 매일 10:00에 돌리려면 등록해요(Vercel 예약 수집을 쓰면 필요 없어요). 기록은 `data/collect.log` 에 남아요.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/register-task.ps1
```

채용 사이트 이용약관은 허락 없는 자동 수집을 금지해요. 개인용으로만 쓰고, 거절되면 우회하지 않아요.

수집이 끝나면 새로 맞는 공고나 내일까지 마감인 공고가 있을 때 Windows 알림이 떠요. 지원 상태는 `data/applications.json` 에 남아요.

목록 화면을 켜고 http://localhost:4173 을 열어요.

```powershell
npm run web
```

## Vercel 배포

Vercel 이 매일 수집하고 화면도 보여 줘요. PC는 꺼져 있어도 돼요.

1. Vercel 에서 이 저장소를 Import 해요(Framework Preset: Other).
2. 프로젝트의 Storage 에서 Upstash Redis 를 만들어 연결해요. `KV_REST_API_URL`, `KV_REST_API_TOKEN` 이 생겨요.
3. Environment Variables 에 `APP_PASSWORD`(8자 이상)와 `CRON_SECRET`(16자 이상 임의 글자)를 넣고 다시 배포해요.
4. Settings 의 Cron Jobs 에서 `/api/collect` 를 Run 하면 바로 수집해 볼 수 있어요.

예약은 한국 시간 10:00~10:59 사이에 실행돼요. 한 번에 4분까지만 읽고, 남은 공고는 다음 실행에서 읽어요. 사이트가 거절(403·429)하면 그 사이트는 건너뛰어요. 결과는 Vercel 의 Logs 에서 봐요.

배포 주소를 열면 비밀번호를 물어요(사용자 이름은 아무거나). 비밀번호를 남에게 알려 주지 마세요. 수집한 공고를 공개하면 사이트 약관과 저작권 문제가 생길 수 있어요.
