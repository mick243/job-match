// 사람인: 직무별 목록에서 기본 값을, 상세 본문 주소에서 본문을 읽는다. 본문은 저장하지 않는다.
import { analyze } from "./sections.ts";
import { findSkills, plain, readBody, toDeadline, toExperience, toLocation } from "./text.ts";
import type { Job } from "./types.ts";

export function parseSaraminList(html: string, now: Date, extraSkills: string[] = []): Job[] {
  return html.split(/<div id="rec-(?=\d)/).slice(1).flatMap((block) => {
    const id = block.match(/^(\d+)/)![1]!;
    const pick = (pattern: RegExp) => plain(block.match(pattern)?.[1] ?? "");
    const title = pick(new RegExp(`id="rec_link_${id}"[^>]*?title="([^"]*)"`));
    const company = pick(/class="col company_nm">\s*<(?:a|span)[^>]*class="str_tit[^"]*"[^>]*>([\s\S]*?)<\/(?:a|span)>/);
    const career = pick(/<p class="career">([\s\S]*?)<\/p>/);
    if (!title || !company || !career) return [];
    const sectors = [...(block.match(/class="job_sector">([\s\S]*?)<\/div>/)?.[1] ?? "").matchAll(/<span>([^<]+)<\/span>/g)]
      .map((m) => plain(m[1]!));
    return [{
      id: `saramin:${id}`,
      source: "saramin" as const,
      title,
      company,
      location: toLocation(pick(/<p class="work_place">([\s\S]*?)<\/p>/)),
      experience: toExperience(career),
      jobNames: sectors,
      keywords: findSkills([title, ...sectors].join("\n"), extraSkills),
      deadline: toDeadline(pick(/<span class="date">([\s\S]*?)<\/span>/), now),
      url: `https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=${id}`,
      collectedAt: now.toISOString(),
      body: "unreadable" as const,
      image: null,
      requirement: "",
      matchedIn: [],
    }];
  });
}

export function withSaraminBody(job: Job, html: string, extraSkills: string[] = []): Job {
  const { kind, text } = readBody(html);
  return analyze({ ...job, body: kind }, text, extraSkills);
}
