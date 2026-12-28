import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderPage, toView } from "../src/page.ts";
import { createApp } from "../src/server.ts";
import type { Job, Profile } from "../src/types.ts";

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));
const jobs: Job[] = JSON.parse(readFileSync(path("../fixtures/jobs.json"), "utf8"));
const profile: Profile = {
  roles: ["백엔드"], skills: ["Node.js", "TypeScript"], locations: ["서울"], careerYears: 0, minYearsBelow: 5, excludeKeywords: [],
};
const dir = mkdtempSync(join(tmpdir(), "job-match-"));
const app = createApp(dir, join(dir, "profile.json"));
let base = "";

beforeAll(async () => {
  writeFileSync(join(dir, "profile.json"), JSON.stringify(profile));
  copyFileSync(path("../fixtures/jobs.json"), join(dir, "jobs.json"));
  await new Promise<void>((done) => app.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterAll(() => {
  app.close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (body: Record<string, string>, headers: Record<string, string> = {}) =>
  fetch(`${base}/feedback`, { method: "POST", body: new URLSearchParams(body), headers, redirect: "manual" });
const saved = () => JSON.parse(readFileSync(join(dir, "feedback.json"), "utf8"));

describe("목록 화면", () => {
  it("저장을 누르면 기록하고, 다시 누르면 지운다. 숨김은 받지 않는다", async () => {
    expect((await post({ jobId: "saramin:10000001", verdict: "fit" })).status).toBe(303);
    expect(saved()).toHaveLength(1);
    expect(await (await fetch(`${base}/?tab=saved`)).text()).toContain('aria-pressed="true">저장');
    expect((await post({ jobId: "saramin:10000001", verdict: "fit" })).status).toBe(303);
    expect(saved()).toHaveLength(0);
    expect((await post({ jobId: "saramin:10000001", verdict: "nofit" })).status).toBe(400);
  });

  it("제외 목록은 맞는 포지션과의 유사도 낮은 순으로, 겹치는 것이 없으면 뒤에 놓는다", () => {
    const make = (id: string, keywords: string[], location: string) =>
      ({ ...jobs[0]!, id, title: id, keywords, location, experience: { type: "new" as const, min: 0, max: 0 } });
    const list: Job[] = [
      make("base:fit", ["Node.js", "TypeScript"], "서울"),
      make("out:none", ["Figma"], "부산"),
      make("out:same", ["Node.js", "TypeScript"], "부산"),
      make("out:half", ["Node.js", "Java"], "부산"),
    ];
    const order = (query: string) => {
      const html = renderPage({ jobs: list }, profile, new Date("2026-12-23T00:00:00Z"), toView(new URLSearchParams(query)));
      return [...html.matchAll(/<h2>(out:\w+)<\/h2>/g)].map((found) => found[1]);
    };
    expect(order("tab=excluded")).toEqual(["out:half", "out:same", "out:none"]);
    expect(order("tab=excluded&sort=similar")).toEqual(["out:same", "out:half", "out:none"]);
  });

  it("지원 상태를 기록하고 지원 관리에 보여 주며, 비우면 지운다", async () => {
    const apply = (status: string) => fetch(`${base}/application`, {
      method: "POST", redirect: "manual", body: new URLSearchParams({ jobId: "saramin:10000001", status, back: "?tab=applications&q=a" }),
    });
    const response = await apply("applied");
    expect(response.headers.get("location")).toBe("/?tab=applications&q=a");
    const html = await (await fetch(`${base}/?tab=applications`)).text();
    expect(html).toContain('<span class="chip">지원함</span>');
    expect((await apply("nope")).status).toBe(400);
    await apply("");
    expect(await (await fetch(`${base}/?tab=applications`)).text()).toContain("아직 기록이 없어요");
  });

  it("검색과 필터, 부족한 기술 화면", () => {
    const list: Job[] = [
      { ...jobs[0]!, id: "saramin:1", title: "Node.js 신입", keywords: ["Node.js", "Java"], experience: { type: "new", min: 0, max: 0 } },
      { ...jobs[0]!, id: "saramin:2", title: "Node.js 경력", keywords: ["Node.js"], experience: { type: "career", min: 3, max: 0 } },
    ];
    const show = (query: string) => renderPage({ jobs: list }, profile, new Date("2026-12-23T00:00:00Z"), toView(new URLSearchParams(query)));
    expect(show("career=1")).not.toContain("Node.js 경력</h2>");
    expect(show("q=java")).toContain("Node.js 신입</h2>");
    expect(show("q=java")).not.toContain("Node.js 경력</h2>");
    expect(show("q=%3Cscript%3E")).not.toContain("<script>\"");
    expect(show("q=%3Cscript%3E")).toContain("&lt;script&gt; ✕");
    expect(show("q=java")).not.toContain('type="search"');
    expect(show("tab=skills")).toContain("<b>Java</b>");
  });

  it("경력 필터는 요구 최소 연차로 나누고, 연차 미표기 경력은 전체에서만 보인다", () => {
    const make = (id: string, type: "new" | "career", min: number) =>
      ({ ...jobs[0]!, id, title: `Node.js ${id}`, experience: { type, min, max: 0 } });
    const list: Job[] = [make("a:new", "new", 0), make("a:one", "career", 1), make("a:two", "career", 2), make("a:three", "career", 3), make("a:four", "career", 4), make("a:none", "career", 0)];
    const shown = (query: string) => {
      const html = renderPage({ jobs: list }, { ...profile, minYearsBelow: 4 }, new Date("2026-12-23T00:00:00Z"), toView(new URLSearchParams(query)));
      return list.map((job) => job.id).filter((id) => html.includes(`Node.js ${id}</h2>`));
    };
    expect(shown("")).toHaveLength(5);
    expect(shown("")).not.toContain("a:four");
    expect(shown("career=1").sort()).toEqual(["a:new", "a:one"]);
    expect(shown("career=2").sort()).toEqual(["a:three", "a:two"]);
    expect(shown("career=5")).toHaveLength(5);
  });

  it("화면의 스크립트만 해시로 허용한다", async () => {
    const response = await fetch(`${base}/`);
    const script = (await response.text()).match(/<script>(.*?)<\/script>/s)![1]!;
    const hash = createHash("sha256").update(script).digest("base64");
    expect(response.headers.get("content-security-policy")).toContain(`script-src 'sha256-${hash}'`);
  });

  it("없는 공고, 이상한 값, 다른 사이트에서 온 요청을 거절한다", async () => {
    expect((await post({ jobId: "saramin:999", verdict: "fit" })).status).toBe(400);
    expect((await post({ jobId: "saramin:10000001", verdict: "maybe" })).status).toBe(400);
    const foreign = await post({ jobId: "saramin:10000001", verdict: "fit" }, { origin: "https://example.com" });
    expect(foreign.status).toBe(403);
  });

  it("다른 Host 이름으로 온 요청을 거절한다", async () => {
    const status = await new Promise((done) =>
      request(base, { headers: { host: "example.com" } }, (res) => done(res.statusCode)).end(),
    );
    expect(status).toBe(403);
  });

  it("공고 글자를 HTML로 해석하지 않고, http 가 아닌 링크를 버린다", () => {
    const bad = { ...jobs[0]!, title: "<script>alert(1)</script>", url: "javascript:alert(1)" };
    const html = renderPage({ jobs: [bad] }, profile, new Date("2026-12-23T00:00:00Z"));
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("javascript:");
  });
});
