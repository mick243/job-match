import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validate } from "../src/validate.ts";
import { parseJob, parseListIds } from "../src/wanted.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const page = read("../fixtures/wanted-job.html");
const at = "2026-12-23T08:00:00+09:00";

describe("원티드 페이지 읽기", () => {
  it("목록에서 공고 번호를 중복 없이 뽑는다", () => {
    expect(parseListIds(read("../fixtures/wanted-list.html"))).toEqual(["900001", "900002"]);
  });

  it("공고를 읽고 본문은 저장하지 않는다", () => {
    const job = parseJob(page, "900001", at)!;
    expect(validate("jobs", [job])).toEqual([]);
    expect(job.location).toBe("서울 > 서초구");
    expect(job.experience).toEqual({ type: "new", min: 0, max: 1 });
    expect(job.keywords).toEqual(["TypeScript", "JavaScript", "Node.js"]);
    expect(job.requirement.length).toBeLessThanOrEqual(300);
  });

  it.each([
    ["0", "100", "true", "any"],
    ["0", "5", "true", "both"],
    ["3", "7", "false", "career"],
  ])("경력 %s~%s 신입 %s → %s", (from, to, newbie, type) => {
    const html = page.replace(
      /annual_from\\":0,\\"annual_to\\":1,\\"is_newbie\\":true/,
      `annual_from\\":${from},\\"annual_to\\":${to},\\"is_newbie\\":${newbie}`,
    );
    expect(parseJob(html, "1", at)!.experience.type).toBe(type);
  });

  it("경력 값을 읽지 못하면 공고로 만들지 않는다", () => {
    expect(parseJob(page.replace("annual_from", "changed"), "1", at)).toBeNull();
  });
});
