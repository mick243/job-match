// 공고·평가·지원 기록을 두는 곳. 평소에는 data/ 파일, Redis 주소가 있으면 Upstash Redis(배포용).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validate } from "./validate.ts";

export type Name = "jobs" | "feedback" | "applications" | "skipped";

export interface Store {
  read<T>(name: Name): Promise<T[]>;
  write(name: Name, list: unknown[]): Promise<void>;
}

function check(name: Name, list: unknown[]) {
  const errors = validate(name, list);
  if (errors.length > 0) throw new Error(`${name} 형식 오류: ${errors.slice(0, 5).join(" / ")}`);
}

export function fileStore(dir: string): Store {
  return {
    async read<T>(name: Name) {
      const file = join(dir, `${name}.json`);
      return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T[]) : [];
    },
    async write(name, list) {
      check(name, list);
      mkdirSync(dir, { recursive: true });
      // 쓰다가 멈춰도 기존 파일이 깨지지 않게 새 파일을 만든 뒤 바꾼다.
      const file = join(dir, `${name}.json`);
      writeFileSync(`${file}.tmp`, JSON.stringify(list, null, 2));
      renameSync(`${file}.tmp`, file);
    },
  };
}

export function redisStore(url: string, token: string, send: typeof fetch = fetch): Store {
  const address = new URL(url);
  if (address.protocol !== "https:" || !address.hostname.endsWith(".upstash.io")) {
    throw new Error("Redis 주소는 https://*.upstash.io 만 허용해요.");
  }
  async function command(args: string[]): Promise<unknown> {
    const response = await send(address, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(args),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Redis 응답 ${response.status}`);
    return ((await response.json()) as { result?: unknown }).result;
  }
  return {
    async read<T>(name: Name) {
      const value = await command(["GET", `job-match:${name}`]);
      return typeof value === "string" ? (JSON.parse(value) as T[]) : [];
    },
    async write(name, list) {
      check(name, list);
      await command(["SET", `job-match:${name}`, JSON.stringify(list)]);
    },
  };
}

/** Vercel 연동이 만드는 이름(KV_*)과 Upstash 이름을 모두 받는다. 없으면 null */
export function remoteStore(env: NodeJS.ProcessEnv = process.env): Store | null {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? redisStore(url, token) : null;
}
