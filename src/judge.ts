// 점수 없이 "뺄 공고"와 "어느 목록에 넣을지"만 정한다.
import { kstDate } from "./text.ts";
import type { Job, Match, Profile } from "./types.ts";

const regions = (location: string) =>
  location.split(",").map((part) => (part.split(">")[0] ?? "").trim()).filter(Boolean);

export const matchedSkills = (job: Job, profile: Profile) => {
  const mine = new Set(profile.skills.map((skill) => skill.toLowerCase()));
  return job.keywords.filter((word) => mine.has(word.toLowerCase()));
};

const roleHit = (job: Job, profile: Profile) => {
  const title = job.title.toLowerCase();
  return profile.roles.some((role) => title.includes(role.toLowerCase()));
};

/** 공고가 요구하는 최소 연차. "경력"인데 연차를 적지 않았으면 0 */
export function requiredMin(job: Job): number {
  const inTitle = Number(job.title.match(/(\d+)\s*년\s*(?:이상|↑)/)?.[1] ?? 0);
  return Math.max(job.experience.type === "career" ? job.experience.min : 0, inTitle);
}

/** 요구 연차가 넘어 지원할 수 없는 공고. 수집하지 않는다 */
export const tooSenior = (job: Job, profile: Profile) => requiredMin(job) >= profile.minYearsBelow;

/** 마감, 경력, 지역, 제외어. 걸리지 않으면 null */
export function hardReason(job: Job, profile: Profile, now: Date): string | null {
  if (job.deadline !== null && job.deadline < kstDate(now)) return "마감됨";
  if (tooSenior(job, profile)) return `경력 ${requiredMin(job)}년 이상`;
  if (/시니어|senior|팀장/i.test(job.title)) return "시니어 공고";
  if (job.location !== "" && !regions(job.location).some((region) => profile.locations.includes(region))) return "희망 지역 밖";
  const text = [job.title, job.company, ...job.keywords].join("\n").toLowerCase();
  const word = profile.excludeKeywords.find((keyword) => text.includes(keyword.toLowerCase()));
  return word ? `제외어: ${word}` : null;
}

/** 이것만 겹치면 내 직무와 가깝다고 보기 어렵다 */
const AI_ONLY = new Set(["llm", "claude"]);

/** 본문의 어느 항목이든 내 이력과 겹치거나 제목이 내 직무면 남긴다. 못 읽은 공고는 직접 확인하도록 남긴다. */
export function excludeReason(job: Job, profile: Profile, now: Date): string | null {
  const hard = hardReason(job, profile, now);
  if (hard || job.body !== "text") return hard;
  const skills = matchedSkills(job, profile);
  if (skills.length > 0 && skills.every((skill) => AI_ONLY.has(skill.toLowerCase()))) return "겹치는 기술이 AI뿐";
  // AI 가 비슷하다고 본 공고는 낱말이 겹치지 않아도 남긴다.
  return skills.length > 0 || roleHit(job, profile) || job.score !== undefined ? null : "이력서와 겹치는 내용 없음";
}

/** 새로 찾은 날 → AI 유사도 → 겹치는 기술 수 → 마감이 가까운 순 */
export function matchJobs(jobs: Job[], profile: Profile, now: Date): Match[] {
  return jobs
    .filter((job) => excludeReason(job, profile, now) === null)
    .map((job) => ({ job, skills: matchedSkills(job, profile) }))
    .sort((a, b) =>
      kstDate(new Date(b.job.collectedAt)).localeCompare(kstDate(new Date(a.job.collectedAt))) ||
      (b.job.score ?? -1) - (a.job.score ?? -1) ||
      b.skills.length - a.skills.length ||
      (a.job.deadline ?? "9999").localeCompare(b.job.deadline ?? "9999"))
    .map(({ job, skills }) => ({ jobId: job.id, group: job.body === "text" ? "fit" as const : job.body === "image" ? "image" as const : "check" as const, skills }));
}

/** 지원할 수 있는 공고들이 요구하는 기술을 세어, 내 목록에 있는 것과 없는 것으로 나눈다. */
export function skillGap(jobs: Job[], profile: Profile, now: Date) {
  const open = jobs.filter((job) => job.body === "text" && hardReason(job, profile, now) === null && (matchedSkills(job, profile).length > 0 || roleHit(job, profile)));
  const mine = new Set(profile.skills.map((skill) => skill.toLowerCase()));
  const counts = new Map<string, number>();
  for (const job of open) for (const word of job.keywords) counts.set(word, (counts.get(word) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([skill, count]) => ({ skill, count }));
  return {
    total: open.length,
    missing: ranked.filter((item) => !mine.has(item.skill.toLowerCase())),
    owned: ranked.filter((item) => mine.has(item.skill.toLowerCase())),
  };
}
