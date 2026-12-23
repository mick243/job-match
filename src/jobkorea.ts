// 잡코리아 검색 결과에서 번호를 얻고, 공고 페이지의 JobPosting 데이터를 읽는다.
import { plain, readBody, toExperience, toLocation } from "./text.ts";
import { analyze } from "./sections.ts";
import type { Job } from "./types.ts";

export function parseJobkoreaIds(html: string): string[] {
  return [...new Set([...html.matchAll(/GI_Read\/(\d+)/g)].map((m) => m[1]!))];
}

interface JobPosting {
  "@type"?: string;
  title?: string;
  description?: string;
  validThrough?: string;
  experienceRequirements?: string;
  hiringOrganization?: { name?: string };
  jobLocation?: { address?: { streetAddress?: string; addressRegion?: string; addressLocality?: string } };
}

export function parseJobkoreaJob(html: string, detail: string, id: string, collectedAt: string, extraSkills: string[] = []): Job | null {
  for (const match of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    const posting = JSON.parse(match[1]!) as JobPosting;
    if (posting["@type"] !== "JobPosting") continue;
    const company = posting.hiringOrganization?.name;
    if (!posting.title || !company || !posting.experienceRequirements) return null;
    const address = posting.jobLocation?.address;
    const body = readBody(detail);
    return analyze({
      id: `jobkorea:${id}`,
      source: "jobkorea",
      title: plain(posting.title),
      company: plain(company),
      location: toLocation([address?.streetAddress, address?.addressRegion, address?.addressLocality].filter(Boolean).join(" ")),
      experience: toExperience(html.match(/<meta name="description" content="경력 : ([^,"]+)/)?.[1] ?? posting.experienceRequirements),
      jobNames: [],
      keywords: [],
      requirement: "",
      matchedIn: [],
      deadline: /^\d{4}-\d{2}-\d{2}/.exec(posting.validThrough ?? "")?.[0] ?? null,
      url: `https://www.jobkorea.co.kr/Recruit/GI_Read/${id}`,
      collectedAt,
      body: body.kind,
      image: null,
    }, `${posting.description ?? ""}\n${body.text}`, extraSkills);
  }
  return null;
}
