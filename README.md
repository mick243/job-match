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

매일 10:00 자동 수집을 등록해요. 기록은 `data/collect.log` 에 남아요.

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

수집은 계속 내 PC에서 하고, Vercel 은 화면만 보여 줘요.

1. Vercel 에서 이 저장소를 Import 해요(Framework Preset: Other).
2. 프로젝트의 Storage 에서 Upstash Redis 를 만들어 연결해요. `KV_REST_API_URL`, `KV_REST_API_TOKEN` 이 생겨요.
3. Environment Variables 에 `APP_PASSWORD`(8자 이상, 길게)를 넣고 다시 배포해요.
4. 내 PC의 `.env` 에 2번의 두 값을 넣고 `npm run collect` 를 실행해요. 공고가 올라가요.

배포 주소를 열면 비밀번호를 물어요(사용자 이름은 아무거나). 비밀번호를 남에게 알려 주지 마세요. 수집한 공고를 공개하면 사이트 약관과 저작권 문제가 생길 수 있어요.
