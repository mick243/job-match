import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validate } from "../src/validate.ts";

const load = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

describe("스키마", () => {
  it("내 프로필이 규칙에 맞는다", () => {
    expect(validate("profile", load("../config/profile.json"))).toEqual([]);
  });

  it("예시 공고가 규칙에 맞는다", () => {
    expect(validate("jobs", load("../fixtures/jobs.json"))).toEqual([]);
  });

  it("필드가 빠진 공고를 거절한다", () => {
    const [job] = load("../fixtures/jobs.json");
    delete job.url;
    expect(validate("jobs", [job])).not.toEqual([]);
  });

  it("정해지지 않은 목록 이름을 거절한다", () => {
    const match = { jobId: "saramin:1", group: "other", skills: [] };
    expect(validate("matches", [match])).not.toEqual([]);
  });

  it("정해지지 않은 평가 값을 거절한다", () => {
    const feedback = { jobId: "saramin:1", verdict: "maybe", at: "2026-12-23T08:00:00+09:00" };
    expect(validate("feedback", [feedback])).not.toEqual([]);
  });
});
