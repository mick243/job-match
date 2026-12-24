// Vercel 예약 실행이 부르는 함수. 실제 코드는 빌드한 dist/ 에 있다.
import { createCron } from "../dist/cron.js";

export default createCron();
