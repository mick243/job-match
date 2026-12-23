import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import handler from "../api/index.js";
import { createDeployed, createHandler } from "../src/server.ts";
import { redisStore, remoteStore, type Store } from "../src/store.ts";
import type { Profile } from "../src/types.ts";

const profile: Profile = { roles: [], skills: [], locations: ["서울"], careerYears: 0, minYearsBelow: 5, excludeKeywords: [] };
const empty: Store = { read: async () => [], write: async () => {} };
const app = createServer(createHandler({ store: empty, profile: () => profile, password: "correct-horse" }));
let base = "";
const auth = (password: string) => ({ authorization: `Basic ${Buffer.from(`me:${password}`).toString("base64")}` });

beforeAll(async () => {
  await new Promise<void>((done) => app.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterAll(() => app.close());

describe("배포 모드", () => {
  it("비밀번호가 없거나 틀리면 막고, 맞으면 보여 준다", async () => {
    expect((await fetch(base)).status).toBe(401);
    expect((await fetch(base, { headers: auth("wrong") })).status).toBe(401);
    expect((await fetch(base, { headers: auth("correct-horse") })).status).toBe(200);
  });

  it("출처 없는 기록 요청을 거절한다", async () => {
    const response = await fetch(`${base}/feedback`, { method: "POST", headers: auth("correct-horse"), body: new URLSearchParams() });
    expect(response.status).toBe(403);
  });

  it("설정이 없으면 503", async () => {
    expect(typeof handler).toBe("function");
    const bare = createServer(createDeployed({}));
    await new Promise<void>((done) => bare.listen(0, "127.0.0.1", done));
    expect((await fetch(`http://127.0.0.1:${(bare.address() as AddressInfo).port}`)).status).toBe(503);
    bare.close();
  });
});

describe("Redis 저장소", () => {
  it("명령을 보내고 값을 되읽는다", async () => {
    const data = new Map<string, string>();
    const fake = (async (_url: URL, init: RequestInit) => {
      const [command, key, value] = JSON.parse(init.body as string) as string[];
      if (command === "SET") data.set(key!, value!);
      return Response.json({ result: command === "GET" ? (data.get(key!) ?? null) : "OK" });
    }) as typeof fetch;
    const store = redisStore("https://x.upstash.io", "t", fake);
    expect(await store.read("feedback")).toEqual([]);
    const list = [{ jobId: "saramin:1", verdict: "fit", at: "2026-12-23T00:00:00Z" }];
    await store.write("feedback", list);
    expect(await store.read("feedback")).toEqual(list);
    await expect(store.write("feedback", [{ bad: true }])).rejects.toThrow("형식 오류");
  });

  it("다른 주소는 거절하고, 설정이 없으면 null", () => {
    expect(() => redisStore("https://example.com", "t")).toThrow();
    expect(remoteStore({})).toBeNull();
  });
});

it("Vercel 이 src/server.ts 를 서버로 자동 인식하지 않게 고정한다", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  expect(config.framework).toBeNull();
});
