import { describe, expect, it } from "vitest";
import { entries, renderCalendar, toMonth } from "../src/calendar.ts";
import type { Application } from "../src/applications.ts";
import type { Profile } from "../src/types.ts";

const profile: Profile = { roles: [], skills: [], locations: ["서울"], careerYears: 0, minYearsBelow: 5, excludeKeywords: [] };
const now = new Date("2026-12-24T03:00:00Z");
const record = (jobId: string, deadline: string | null): Application =>
  ({ jobId, status: "applied", at: now.toISOString(), title: "<b>개발자</b>", company: "회사<", url: "https://example.com/1", deadline });
const data = { jobs: [], applications: [record("a:1", "2026-12-28"), record("a:2", null), record("a:3", "2027-12-31")] };

describe("마감일 캘린더", () => {
  it("마감일이 없거나 상시인 것은 빼고, 지원 기록은 목록에서 사라져도 남긴다", () => {
    expect(entries(data, profile, now).map((item) => item.date)).toEqual(["2026-12-28"]);
  });

  it("달력에 놓고 글자를 이스케이프한다", () => {
    const html = renderCalendar(data, profile, now);
    expect(html).toContain("2026년 12월");
    expect(html).toContain("회사&lt;");
    expect(html).not.toContain("<b>개발자");
    expect(html).toContain("/calendar?month=2027-01");
    expect(html.match(/class="day /g)).toHaveLength(31);
  });

  it("이상한 달은 이번 달로 바꾼다", () => {
    expect(toMonth("2027-02", now)).toBe("2027-02");
    expect(toMonth("2027-13", now)).toBe("2026-12");
    expect(toMonth('"><script>', now)).toBe("2026-12");
  });

  it("지난 달로는 갈 수 없고, 이번 달에는 이전 달 버튼이 없다", () => {
    expect(toMonth("2026-11", now)).toBe("2026-12");
    expect(renderCalendar(data, profile, now)).not.toContain("이전 달");
    expect(renderCalendar(data, profile, now, "2027-01")).toContain("/calendar?month=2026-12\">이전 달");
  });
});
