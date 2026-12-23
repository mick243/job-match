import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const guard = fileURLToPath(new URL("../.claude/hooks/guard.mjs", import.meta.url));
const run = (tool_name: string, tool_input: object) =>
  spawnSync(process.execPath, [guard], { input: JSON.stringify({ tool_name, tool_input }) }).status;

describe("금지선 훅", () => {
  it.each([
    ["WebFetch", { url: "https://www.saramin.co.kr/zf_user/jobs/list" }],
    ["WebFetch", { url: "https://jobkorea.co.kr" }],
    ["Bash", { command: "curl -s https://www.wanted.co.kr/api/v4/jobs" }],
    ["PowerShell", { command: "Invoke-WebRequest https://www.jobkorea.co.kr/Search" }],
    ["Bash", { command: "git add -f .env" }],
    ["Bash", { command: "git add config .env.local" }],
  ])("막는다: %s %o", (tool, input) => {
    expect(run(tool, input)).toBe(2);
  });

  it.each([
    ["WebFetch", { url: "https://oapi.saramin.co.kr/guide/info" }],
    ["WebFetch", { url: "https://openapi.wanted.jobs/" }],
    ["Bash", { command: "npm run check" }],
    ["Bash", { command: "git add .env.example" }],
    ["Bash", { command: "grep -r saramin.co.kr docs" }],
  ])("통과: %s %o", (tool, input) => {
    expect(run(tool, input)).toBe(0);
  });
});
