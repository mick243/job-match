import { describe, expect, it } from "vitest";
import { dedupe } from "../src/dedupe.ts";
import { parseInthiswork, type Post } from "../src/inthiswork.ts";
import { parseJobkoreaIds, parseJobkoreaJob } from "../src/jobkorea.ts";
import { parseSaraminList } from "../src/saramin.ts";
import { toDeadline, toExperience, toLocation } from "../src/text.ts";
import { validate } from "../src/validate.ts";

const now = new Date("2026-12-23T00:00:00Z");
const at = now.toISOString();

const saramin = `<div id="rec-111" class="list_item">
  <div class="col company_nm"> <a href="/c" class="str_tit" target="_blank"> (주)예시 </a></div>
  <a class="str_tit " id="rec_link_111" onclick="x()" title="백엔드 개발자" href="/zf_user/jobs/relay/view?rec_idx=111"><span>백엔드 개발자</span></a>
  <div class="job_meta"><span class="job_sector"><span>백엔드/서버개발</span><span>Java</span> 외 </span></div>
  <p class="work_place">서울 강남구</p><p class="career">신입 · 경력 · 정규직</p>
  <span class="date">D-4</span></div>`;

const jobkorea = `<script type="application/ld+json">{"@type":"JobPosting","title":"Node.js 서버 개발자","description":"신입 채용","validThrough":"2027-01-10T15:00","experienceRequirements":"신입·경력","hiringOrganization":{"name":"예시"},"jobLocation":{"address":{"streetAddress":"서울 영등포구 선유로 1"}}}</script>`;

const post: Post = {
  id: 7,
  link: "https://inthiswork.com/archives/7",
  title: { rendered: "예시｜풀스택 개발자" },
  content: { rendered: "<p>백엔드 API, TypeScript</p><p>근무지 서울특별시 강남구</p><p>마감기한 2027년 01월 03일</p>" },
  categories: [191700167],
};

describe("사이트별 읽기", () => {
  it("사람인 목록", () => {
    const [job] = parseSaraminList(saramin, now);
    expect(validate("jobs", [job])).toEqual([]);
    expect(job).toMatchObject({ id: "saramin:111", company: "(주)예시", title: "백엔드 개발자", location: "서울 > 강남구", deadline: "2026-12-27", keywords: ["Java"] });
    expect(job!.experience.type).toBe("both");
  });

  it("잡코리아 번호와 공고", () => {
    expect(parseJobkoreaIds('<a href="/Recruit/GI_Read/1?x"></a>/Recruit/GI_Read/1 /Recruit/GI_Read/2')).toEqual(["1", "2"]);
    const job = parseJobkoreaJob(jobkorea, "<img src='https://a.test/b.png'>", "5", at)!;
    expect(validate("jobs", [job])).toEqual([]);
    expect(job).toMatchObject({ location: "서울 > 영등포구", deadline: "2027-01-10", keywords: ["Node.js"], body: "image" });
    const meta = '<meta name="description" content="경력 : 경력 5년↑ , 학력 : 무관">';
    expect(parseJobkoreaJob(meta + jobkorea, "", "5", at)!.experience).toEqual({ type: "career", min: 5, max: 0 });
    expect(parseJobkoreaJob("<html></html>", "", "5", at)).toBeNull();
  });

  it("인디스워크 글: 마감 분류는 빼고 본문은 저장하지 않는다", () => {
    const jobs = parseInthiswork([post, { ...post, id: 8, categories: [191700169] }], at, ["백엔드"]);
    expect(validate("jobs", jobs)).toEqual([]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ company: "예시", location: "서울 > 강남구", deadline: "2027-01-03", jobNames: ["백엔드"] });
    expect(JSON.stringify(jobs)).not.toContain("API");
    expect(jobs[0]!.body).toBe("unreadable");
  });

  it("지역·경력·마감 글자", () => {
    expect(toLocation("서울전체")).toBe("서울");
    expect(toLocation("경기 성남시 분당구")).toBe("경기 > 성남시");
    expect(toLocation("전국")).toBe("");
    expect(toLocation("판교 오피스")).toBe("경기 > 성남시");
    const [titled] = parseInthiswork([{ ...post, title: { rendered: "예시｜인턴(~12/28,09:00)" }, content: { rendered: "" } }], at, []);
    expect(titled!.deadline).toBe("2026-12-28");
    expect(toExperience("경력 3년↑")).toEqual({ type: "career", min: 3, max: 0 });
    expect(toDeadline("~01/15(금)", now)).toBe("2027-01-15");
    expect(toDeadline("상시채용", now)).toBeNull();
  });

  it("같은 회사·제목은 하나만 남긴다", () => {
    const [job] = parseSaraminList(saramin, now);
    const again = { ...job!, id: "jobkorea:1", company: "예시" };
    expect(dedupe([job!, again]).map((item) => item.id)).toEqual(["saramin:111"]);
  });
});
