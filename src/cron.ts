// Vercel 예약 실행(vercel.json 의 crons). CRON_SECRET 을 가진 요청만 수집을 시작한다.
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createScorer } from "./ai.ts";
import { collectJobs, type Sources } from "./collector.ts";
import { remoteStore } from "./store.ts";
import type { Job, Profile, Skipped } from "./types.ts";

/** 함수 제한(300초)보다 먼저 멈추고 저장할 시간을 남긴다. */
export const BUDGET_MS = 240_000;

const load = <T>(file: string): T => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")) as T;

export function createCron(env: NodeJS.ProcessEnv = process.env, run: typeof collectJobs = collectJobs) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const reply = (status: number, body: string) => {
      res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
      res.end(body);
    };
    try {
      const secret = env.CRON_SECRET ?? "";
      const store = remoteStore(env);
      if (secret.length < 16 || !store) return reply(503, "설정이 필요해요: CRON_SECRET(16자 이상)과 Redis 환경 변수를 넣어 주세요.");
      const given = Buffer.from(req.headers.authorization ?? "");
      const expected = Buffer.from(`Bearer ${secret}`);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return reply(401, "unauthorized");

      const lines: string[] = [];
      const log = (message: string) => {
        lines.push(message);
        console.log(message);
      };
      const profile = load<Profile>("../config/profile.json");
      const { list, skipped, failed, total } = await run({
        previous: await store.read<Job>("jobs"),
        skipped: await store.read<Skipped>("skipped"),
        profile,
        sources: load<Sources>("../config/sources.json"),
        until: Date.now() + BUDGET_MS,
        log,
        score: createScorer(env.ANTHROPIC_API_KEY, profile, log),
        save: (jobs) => store.write("jobs", jobs),
      });
      await store.write("jobs", list);
      await store.write("skipped", skipped);
      lines.push(`저장 ${list.length}건`);
      console.log(`저장 ${list.length}건`);
      // 모든 사이트가 실패하면 Vercel 기록에 오류로 남긴다.
      return reply(failed.length === total ? 500 : 200, lines.join("\n"));
    } catch (error) {
      console.error(error);
      return reply(500, "error");
    }
  };
}
