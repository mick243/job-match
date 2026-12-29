import { describe, expect, it, vi } from "vitest";
import { createScorer } from "../src/ai.ts";
import { collectJobs, type Sources } from "../src/collector.ts";
import { aiFetch } from "../src/http.ts";
import { excludeReason } from "../src/judge.ts";
import type { Job, Profile } from "../src/types.ts";

const profile: Profile = { roles: ["백엔드"], skills: ["Node.js"], locations: ["서울"], careerYears: 0, minYearsBelow: 4, excludeKeywords: [] };
const job: Job = { id: "wanted:1", source: "wanted", title: "담당자", company: "a", location: "서울",
  experience: { type: "new", min: 0, max: 0 }, jobNames: [], keywords: [], deadline: null,
  url: "https://www.wanted.co.kr/wd/1", collectedAt: "2026-12-29T00:00:00.000Z", body: "text", image: null, requirement: "", matchedIn: [] };
const answer = (status: number, body: unknown) => vi.fn(async (..._: Parameters<typeof aiFetch>) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const message = (stop_reason: string, text: string) => ({ id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5",
  content: [{ type: "text", text }], stop_reason, usage: { input_tokens: 1, output_tokens: 1 } });

describe("AI 유사도", () => {
  it("키가 없으면 판단하지 않는다", () => expect(createScorer(undefined, profile, () => {})).toBeUndefined());

  it("점수를 읽고, 거절된 응답은 판단하지 않은 것으로 본다", async () => {
    const fake = answer(200, message("end_turn", '{"score": 72}'));
    expect(await createScorer("k", profile, () => {}, fake)!(job, "본문")).toBe(72);
    expect(String(fake.mock.calls[0]![0])).toBe("https://api.anthropic.com/v1/messages");
    expect(await createScorer("k", profile, () => {}, answer(200, message("refusal", "")))!(job, "본문")).toBeNull();
  });

  it("키가 틀리면 한 번만 부른다", async () => {
    const fake = answer(401, { type: "error", error: { type: "authentication_error", message: "invalid" } });
    const score = createScorer("k", profile, () => {}, fake)!;
    expect(await score(job, "본문")).toBeNull();
    expect(await score(job, "본문")).toBeNull();
    expect(fake).toHaveBeenCalledOnce();
  });

  it("메시지 주소 밖으로는 보내지 않는다", async () => {
    const fake = vi.fn();
    await expect(aiFetch("https://api.anthropic.com/v1/files", {}, fake)).rejects.toThrow("허용되지 않은 주소");
    await expect(aiFetch("https://example.com/v1/messages", {}, fake)).rejects.toThrow("허용되지 않은 주소");
    expect(fake).not.toHaveBeenCalled();
  });

  it("30% 미만은 저장하지 않고 적어 둔다", async () => {
    const sources: Sources = { delayMs: 0, maxNewPerSite: 10, wanted: { lists: [] }, saramin: { categories: [] },
      jobkorea: { searches: [] }, inthiswork: { categories: [1], tag: 1, perPage: 2 } };
    const post = (id: number) => ({ id, link: `https://inthiswork.com/${id}`, categories: [], title: { rendered: `회사${id}｜개발자 ${id}` },
      content: { rendered: `<p>근무지: 서울 ${"업무 설명 ".repeat(80)}</p>` } });
    const result = await collectJobs({
      previous: [], profile, sources, log: () => {}, wait: async () => {}, now: new Date("2026-12-29T00:00:00Z"),
      request: async (url) => new Response(url.includes("inthiswork") ? JSON.stringify([post(1), post(2)]) : ""),
      score: async (found) => (found.id.endsWith(":1") ? 29 : 30),
    });
    expect(result.list.map((item) => [item.id, item.score])).toEqual([["inthiswork:2", 30]]);
    expect(result.skipped.map((item) => item.id)).toEqual(["inthiswork:1"]);
  });

  it("AI 점수가 있으면 낱말이 겹치지 않아도 남긴다", () => {
    const now = new Date("2026-12-29T00:00:00Z");
    expect(excludeReason(job, profile, now)).toBe("이력서와 겹치는 내용 없음");
    expect(excludeReason({ ...job, score: 55 }, profile, now)).toBeNull();
  });
});
