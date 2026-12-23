// Vercel 함수. 빌드(npm run build)가 만든 dist 의 JavaScript 를 쓴다.
import { createDeployed } from "../dist/server.js";

export default createDeployed();
