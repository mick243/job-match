// Vercel 함수. 컴파일하지 않고 Node 24 가 src 의 TypeScript 를 바로 읽는다.
import { createDeployed } from "../src/server.ts";

export default createDeployed();
