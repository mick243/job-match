// 인디스워크 공개 JSON(WordPress). 본문은 기술·직무 단어와 지역·마감일을 찾는 데만 쓴다.
import { plain, readBody, toDeadline, toLocation } from "./text.ts";
import { analyze } from "./sections.ts";
import type { Job } from "./types.ts";

export const NEWCOMER = 191700167;
export const JUNIOR = 191700168;
export const CLOSED = 191700169;

export interface Post {
  jetpack_featured_media_url?: string;
  id: number;
  link: string;
  title: { rendered: string };
  content: { rendered: string };
  categories: number[];
}

export function parseInthiswork(posts: Post[], collectedAt: string, roles: string[], extraSkills: string[] = []): Job[] {
  return posts.filter((post) => !post.categories.includes(CLOSED)).flatMap((post) => {
    const heading = plain(post.title.rendered);
    const [company, ...rest] = heading.split(/\s*[｜|]\s*/);
    const title = rest.join(" | ");
    if (!company || !title) return [];
    const { kind, text } = readBody(post.content.rendered);
    // 지역·마감 글자는 줄을 이어 붙여 찾는다.
    const body = text.replaceAll("\n", " ");
    const place = body.match(/(?:근무지|근무 ?장소|근무 ?지역|근무 ?위치)[^가-힣]*(.{0,80})/)?.[1] ?? "";
    const due = body.match(/마감[^0-9]{0,10}(\d{4})[년.\-/] ?(\d{1,2})[월.\-/] ?(\d{1,2})/);
    const career = post.categories.includes(JUNIOR) || /신입 ?[\/·및,] ?경력/.test(body);
    return [analyze({
      id: `inthiswork:${post.id}`,
      source: "inthiswork" as const,
      title,
      company,
      location: toLocation(place),
      experience: { type: /경력 ?무관/.test(body) ? "any" as const : career ? "both" as const : "new" as const, min: 0, max: 0 },
      jobNames: roles.filter((role) => body.includes(role)),
      keywords: [],
      requirement: "",
      matchedIn: [],
      deadline: due ? `${due[1]}-${due[2]!.padStart(2, "0")}-${due[3]!.padStart(2, "0")}` : toDeadline(heading, new Date(collectedAt)),
      url: post.link,
      collectedAt,
      body: kind,
      image: post.jetpack_featured_media_url || null,
    }, `${heading}\n${text}`, extraSkills)];
  });
}
