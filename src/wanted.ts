// 원티드 HTML에서 필요한 값만 읽는다. 공고 본문은 기술 단어를 찾는 데만 쓰고 저장하지 않는다.
import { analyze, type Sections } from "./sections.ts";
import { readBody } from "./text.ts";
import type { Job } from "./types.ts";

export function parseListIds(html: string): string[] {
  return [...new Set([...html.matchAll(/href="(?:https:\/\/www\.wanted\.co\.kr)?\/wd\/(\d+)/g)].map((m) => m[1]!))];
}

interface JobPosting {
  "@type"?: string;
  title?: string;
  description?: string;
  hiringOrganization?: { name?: string };
  occupationalCategory?: string;
  validThrough?: string;
  jobLocation?: { address?: { addressRegion?: string; addressLocality?: string } };
}

function findPosting(html: string): JobPosting | undefined {
  for (const match of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    const data = JSON.parse(match[1]!) as JobPosting;
    if (data["@type"] === "JobPosting") return data;
  }
  return undefined;
}

/** 페이지 안의 career 값: 따옴표가 \" 로 들어 있다. */
function experience(html: string): Job["experience"] | undefined {
  const found = html.match(/\\"career\\":\{\\"annual_from\\":(\d+),\\"annual_to\\":(\d+),\\"is_newbie\\":(true|false)/);
  if (!found) return undefined;
  const [min, max, newbie] = [Number(found[1]), Number(found[2]), found[3] === "true"];
  const type = !newbie ? "career" : max >= 100 ? "any" : max <= 1 ? "new" : "both";
  return { type, min, max };
}

/** 페이지 안의 긴 글 값. 줄바꿈은 \\n, 따옴표는 \\\" 로 들어 있다. */
function field(html: string, name: string): string {
  const found = html.match(new RegExp(`\\\\"${name}\\\\":\\\\"([\\s\\S]*?)\\\\",\\\\"`))?.[1] ?? "";
  return found.replace(/\\{2,}n|\\n/g, "\n").replace(/\\+"/g, '"').replace(/\\+\//g, "/");
}

/** 읽을 수 없는 페이지면 null. 경력 값을 못 읽은 공고를 신입 가능으로 넘기지 않는다. */
export function parseJob(html: string, id: string, collectedAt: string, extraSkills: string[] = []): Job | null {
  const posting = findPosting(html);
  const level = experience(html);
  if (!posting?.title || !posting.hiringOrganization?.name || !level) return null;
  const address = posting.jobLocation?.address;
  const sections: Sections = {
    duties: field(html, "main_tasks"),
    requirements: field(html, "requirements"),
    preferred: field(html, "preferred_points"),
    stack: "",
  };
  const text = [posting.description ?? "", ...Object.values(sections)].join("\n");
  return analyze({
    id: `wanted:${id}`,
    source: "wanted",
    title: posting.title,
    company: posting.hiringOrganization.name,
    location: [address?.addressRegion, address?.addressLocality].filter(Boolean).join(" > "),
    experience: level,
    jobNames: (posting.occupationalCategory ?? "").split(",").map((name) => name.trim()).filter(Boolean),
    keywords: [],
    requirement: "",
    matchedIn: [],
    deadline: /^\d{4}-\d{2}-\d{2}/.exec(posting.validThrough ?? "")?.[0] ?? null,
    url: `https://www.wanted.co.kr/wd/${id}`,
    collectedAt,
    body: readBody(text).text.length >= 100 ? "text" : "unreadable",
    image: html.match(/property="og:image" content="(https:[^"]+)"/)?.[1] ?? null,
  }, text, extraSkills, Object.values(sections).some(Boolean) ? sections : undefined);
}
