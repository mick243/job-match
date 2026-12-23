import type { Job } from "./types.ts";

const key = (job: Job) =>
  `${job.company} ${job.title}`.toLowerCase().replace(/\(주\)|㈜|주식회사/g, "").replace(/[^a-z0-9가-힣]/g, "");

/** 여러 사이트에 올라온 같은 회사·같은 제목의 공고는 먼저 것만 남긴다. */
export function dedupe(jobs: Job[]): Job[] {
  return [...new Map([...jobs].reverse().map((job) => [key(job), job])).values()].reverse();
}
