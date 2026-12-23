// PreToolUse 훅: 종료 코드 2 = 차단. 실수를 막는 장치이며 모든 우회를 막지는 못한다.
let raw = "";
for await (const chunk of process.stdin) raw += chunk;

let event;
try {
  event = JSON.parse(raw);
} catch {
  process.exit(0);
}

const { tool_name: tool, tool_input: input = {} } = event;
const text = String(input.url ?? input.command ?? "");

const hosts = text.match(/(?:[a-z0-9-]+\.)*(?:saramin|jobkorea|wanted)\.co\.kr/gi) ?? [];
const blockedHost = hosts.find((host) => host.toLowerCase() !== "oapi.saramin.co.kr");
const usesNetwork = tool === "WebFetch" || /\b(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm|playwright|puppeteer)\b|fetch\s*\(/i.test(text);

if (blockedHost && usesNetwork) {
  console.error(`차단: ${blockedHost} 화면 요청은 금지. 공식 API(oapi.saramin.co.kr)만 쓰기.`);
  process.exit(2);
}

if (/\bgit\b[^;&|]*\badd\b[^;&|]*\.env(?!\.example)\b/.test(text)) {
  console.error("차단: .env 는 커밋하지 않기.");
  process.exit(2);
}
