// 제외한 공고가 "맞는 포지션"과 얼마나 비슷한지 센다. 기술 이름은 2, 제목 낱말은 1로 친다.
import type { Job } from "./types.ts";

const COMMON = new Set(["채용", "모집", "신입", "경력", "경력직", "담당자", "정규직", "계약직", "인턴", "이상", "부문", "모집합니다", "채용합니다"]);

function features(job: Job): Map<string, number> {
  const words = job.title.toLowerCase().split(/[^0-9a-z가-힣.+#]+/)
    .filter((word) => word.length > 1 && !COMMON.has(word) && !/^\d/.test(word));
  return new Map<string, number>([...words.map((word) => [word, 1] as const), ...job.keywords.map((word) => [word.toLowerCase(), 2] as const)]);
}

/** 겹친 무게 / 합친 무게 (0~1) */
function overlap(a: Map<string, number>, b: Map<string, number>): number {
  let shared = 0;
  let total = 0;
  for (const [word, weight] of a) {
    const other = b.get(word) ?? 0;
    shared += Math.min(weight, other);
    total += Math.max(weight, other);
  }
  for (const [word, weight] of b) if (!a.has(word)) total += weight;
  return total ? shared / total : 0;
}

/** 가장 비슷한 기준 공고와의 유사도(%). 겹치는 것이 없으면 점수를 주지 않는다. */
export function similarity(jobs: Job[], references: Job[]): Map<string, { score: number; company: string }> {
  const targets = references.map((job) => ({ company: job.company, words: features(job) }));
  return new Map(jobs.flatMap((job) => {
    const words = features(job);
    let best = { score: 0, company: "" };
    for (const target of targets) {
      const score = overlap(words, target.words);
      if (score > best.score) best = { score, company: target.company };
    }
    const score = Math.round(best.score * 100);
    return score > 0 ? [[job.id, { score, company: best.company }] as const] : [];
  }));
}
