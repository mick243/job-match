import { describe, expect, it } from "vitest";
import type { Application } from "../src/applications.ts";
import { buildMessage } from "../src/notify.ts";
import { analyze, requiredYears, splitSections } from "../src/sections.ts";
import { toItems } from "../src/page.ts";
import { lines } from "../src/text.ts";
import type { Job } from "../src/types.ts";

const text = "회사 소개 주요업무 - 웹 서비스 개발 자격요건 - React 3년 이상 우대사항 - AWS 운영 기술 스택 • 툴 TypeScript, Docker 전형 절차 서류 React";
const base: Job = {
  id: "saramin:1", source: "saramin", title: "개발자", company: "예시", location: "서울", experience: { type: "career", min: 0, max: 0 },
  jobNames: [], keywords: [], deadline: "2026-12-24", url: "https://example.com/1", collectedAt: "2026-12-23T00:00:00Z",
  body: "text", image: null, requirement: "", matchedIn: [],
};
const now = new Date("2026-12-23T01:00:00Z");

describe("본문 항목 분석", () => {
  it("항목을 나누고 전형 안내에서 끊는다", () => {
    const sections = splitSections(text);
    expect(sections.duties).toBe("웹 서비스 개발");
    expect(sections.preferred).toBe("AWS 운영");
    expect(sections.stack).toBe("TypeScript, Docker");
  });

  it("겹친 항목과 요구 연차를 채운다", () => {
    const job = analyze(base, text, ["React", "TypeScript"]);
    expect(job.matchedIn).toEqual(["자격요건", "기술 스택·툴"]);
    expect(job.requirement).toBe("React 3년 이상");
    expect(job.experience.min).toBe(3);
  });

  it("가장 낮은 연차를 읽는다", () => {
    expect(requiredYears("5년 이상 또는 2~4년")).toBe(2);
    expect(requiredYears("2026년 입사")).toBe(0);
  });
});

describe("알림 문구", () => {
  const match = { jobId: "saramin:1", group: "fit" as const, skills: [] };
  const planned: Application = { jobId: "x", status: "planned", at: "2026-12-23T00:00:00Z", title: "t", company: "c", url: "https://example.com", deadline: "2026-12-23" };

  it("새 공고, 마감 임박, 지원 예정을 센다", () => {
    expect(buildMessage([base], [match], [planned], new Set(["saramin:1"]), now)).toBe("새로 맞는 공고 1건 · 내일까지 마감 1건 · 지원 예정 중 마감 임박 1건");
  });

  it("알릴 것이 없으면 null", () => {
    expect(buildMessage([{ ...base, deadline: null }], [match], [], new Set(), now)).toBeNull();
  });
});

describe("미리보기 줄 나누기", () => {
  it("줄바꿈, 글머리표, 문장 끝에서 나누고 단어 속 가운뎃점은 둔다", () => {
    expect(toItems("- React 경험\n• 기획·디자인 협업 · Git 사용 1) 영어 가능")).toEqual(["React 경험", "기획·디자인 협업", "Git 사용", "영어 가능"]);
    expect(toItems("협업이 가능합니다. 문서를 씁니다.")).toEqual(["협업이 가능합니다.", "문서를 씁니다."]);
  });

  it("HTML 본문의 줄바꿈을 남긴다", () => {
    expect(lines("<p>첫 줄<br>둘째 줄</p>\n<ul><li>셋째</li></ul>")).toBe("첫 줄\n둘째 줄\n셋째");
  });
});
