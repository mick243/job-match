import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { collectJobs, type Sources } from "../src/collector.ts";
import { createCron } from "../src/cron.ts";
import type { Profile } from "../src/types.ts";

const profile: Profile = { roles: [], skills: [], locations: ["서울"], careerYears: 0, minYearsBelow: 5, excludeKeywords: [] };
const sources: Sources = {
  delayMs: 3000, maxNewPerSite: 10, wanted: { lists: ["1"] }, saramin: { categories: ["1"] },
  jobkorea: { searches: ["a"] }, inthiswork: { categories: [1], tag: 1, perPage: 1 },
};

async function call(env: NodeJS.ProcessEnv, authorization?: string) {
  let runs = 0;
  const run = (async () => {
    runs++;
    return { list: [], failed: [], total: 4, newIds: new Set<string>() };
  }) as typeof collectJobs;
  const server = createServer(createCron(env, run));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/collect`, { headers: authorization ? { authorization } : {} });
  server.close();
  return { status: response.status, runs };
}

describe("예약 수집", () => {
  const env = { KV_REST_API_URL: "https://x.upstash.io", KV_REST_API_TOKEN: "t", CRON_SECRET: "0123456789abcdef" };

  it("비밀값이 없거나 틀리면 수집하지 않는다", async () => {
    expect(await call({ ...env, CRON_SECRET: "" }, "Bearer ")).toEqual({ status: 503, runs: 0 });
    expect(await call(env)).toEqual({ status: 401, runs: 0 });
    expect(await call(env, "Bearer wrong")).toEqual({ status: 401, runs: 0 });
  });

  it("거절(403)한 사이트는 다시 부르지 않는다", async () => {
    const asked: string[] = [];
    const logs: string[] = [];
    const result = await collectJobs({
      previous: [], profile, sources, log: (line) => logs.push(line),
      request: async (url) => {
        asked.push(new URL(url).hostname);
        return new Response("", { status: 403 });
      },
    });
    expect(result.failed).toHaveLength(4);
    expect(asked).toHaveLength(4);
    expect(logs.join()).toContain("거절");
  });

  it("시간이 다 되면 남은 공고를 읽지 않는다", async () => {
    const asked: string[] = [];
    const logs: string[] = [];
    await collectJobs({
      previous: [], profile, sources, log: (line) => logs.push(line), until: 0, wait: async () => {},
      request: async (url) => {
        asked.push(url);
        return new Response(url.includes("wdlist") ? '<a href="/wd/123">x</a>' : "[]");
      },
    });
    expect(asked.some((url) => url.includes("/wd/123"))).toBe(false);
  });
});
