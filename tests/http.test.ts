import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { apiFetch } from "../src/http.ts";

describe("외부 요청 제한", () => {
  it.each([
    "https://www.saramin.co.kr/zf_user/jobs/list",
    "https://www.jobkorea.co.kr/",
    "https://www.wanted.co.kr/api/v4/jobs",
    "https://www.wanted.co.kr/search?query=a",
    "https://www.wanted.co.kr/wd/../api/v4/jobs",
    "http://oapi.saramin.co.kr/job-search",
    "https://oapi.saramin.co.kr.example.com/",
  ])("막는다: %s", async (url) => {
    const fake = vi.fn();
    await expect(apiFetch(url, fake)).rejects.toThrow("허용되지 않은 주소");
    expect(fake).not.toHaveBeenCalled();
  });

  it("사람인 API는 통과시킨다", async () => {
    const fake = vi.fn(async () => new Response("{}"));
    await apiFetch("https://oapi.saramin.co.kr/job-search", fake);
    expect(fake).toHaveBeenCalledOnce();
  });

  it.each(["https://www.wanted.co.kr/wd/1", "https://www.wanted.co.kr/wdlist/518/872?years=0"])("원티드 허용: %s", async (url) => {
    const fake = vi.fn(async () => new Response(""));
    await apiFetch(url, fake);
    expect(fake).toHaveBeenCalledOnce();
  });

  it("src/ 에서는 http.ts 밖에서 fetch 를 부르지 않는다", () => {
    const dir = new URL("../src/", import.meta.url);
    const offenders = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts") && file !== "http.ts")
      .filter((file) => /\bfetch\s*\(/.test(readFileSync(new URL(file.replaceAll("\\", "/"), dir), "utf8")));
    expect(offenders).toEqual([]);
  });
});
