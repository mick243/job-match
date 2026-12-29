import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { excludeReason, matchJobs } from "../src/judge.ts";
import { readBody } from "../src/text.ts";
import type { Job, Profile } from "../src/types.ts";
import { validate } from "../src/validate.ts";

const load = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const jobs: Job[] = load("../fixtures/jobs.json");
const profile: Profile = {
  roles: ["프론트엔드", "백엔드"], skills: ["React", "TypeScript", "Node.js", "Docker", "LLM", "Claude"],
  locations: ["서울", "경기"], careerYears: 0, minYearsBelow: 5, excludeKeywords: ["파견"],
};
const now = new Date("2026-12-23T00:00:00Z");
const job = (change: Partial<Job> = {}): Job => ({ ...jobs[0]!, ...change });
const career = (min: number) => ({ experience: { type: "career" as const, min, max: 0 } });

describe("판정", () => {
  it.each<[string, Partial<Job>, string | null]>([
    ["4년 요구는 남긴다", career(4), null],
    ["5년 요구는 뺀다", career(5), "경력 5년 이상"],
    ["제목의 7년 이상", { title: "프론트엔드 (7년 이상)" }, "경력 7년 이상"],
    ["시니어", { title: "Senior 프론트엔드" }, "시니어 공고"],
    ["겹치는 기술이 하나라도 있으면 남긴다", { title: "데이터 분석가", keywords: ["Java", "Docker"] }, null],
    ["제목이 내 직무면 남긴다", { title: "백엔드 개발자", keywords: ["Java"] }, null],
    ["LLM만 겹치면 제목이 맞아도 뺀다", { title: "백엔드 개발자", keywords: ["LLM", "Claude"] }, "겹치는 기술이 AI뿐"],
    ["AI 말고도 겹치면 남긴다", { keywords: ["LLM", "Docker"] }, null],
    ["겹치는 것이 없다", { title: "데이터 분석가", keywords: ["Java"] }, "이력서와 겹치는 내용 없음"],
    ["마감 지남", { deadline: "2026-12-22" }, "마감됨"],
    ["희망 지역 밖", { location: "부산" }, "희망 지역 밖"],
    ["본문을 못 읽으면 기술로 빼지 않는다", { body: "image", keywords: [] }, null],
  ])("%s", (_, change, reason) => {
    expect(excludeReason(job(change), profile, now)).toBe(reason);
  });

  it("본문 상태에 따라 목록을 나눈다", () => {
    const list = [job(), job({ id: "saramin:2", body: "image" }), job({ id: "saramin:3", body: "unreadable" })];
    const matches = matchJobs(list, profile, now);
    expect(Object.fromEntries(matches.map((m) => [m.jobId, m.group]))).toEqual({
      "saramin:10000001": "fit", "saramin:2": "image", "saramin:3": "check",
    });
    expect(validate("matches", matches)).toEqual([]);
  });

  it("글·이미지·읽을 것 없음을 구분한다", () => {
    expect(readBody("<p>" + "담당업무 ".repeat(80) + "</p>").kind).toBe("text");
    expect(readBody('<img src="https://a.test/post.png">').kind).toBe("image");
    expect(readBody('<img src="/icon_mail.gif"><p>문의</p>').kind).toBe("unreadable");
  });
});
