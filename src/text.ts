// 사이트마다 다른 글자를 같은 모양의 값으로 바꾼다.
import type { BodyKind, Job } from "./types.ts";

const TECH = [
  "React", "Next.js", "TypeScript", "JavaScript", "HTML", "CSS", "Vite", "Vitest", "styled-components", "Redux",
  "Node.js", "Express", "Fastify", "NestJS", "PostgreSQL", "Prisma", "MySQL", "Supabase", "Docker", "k6",
  "Grafana", "Prometheus", "MCP", "Figma", "Git", "GitHub", "REST API", "CI/CD", "PWA",
  "Vue", "Angular", "Svelte", "Java", "Spring", "Kotlin", "Swift", "Python", "Django", "FastAPI", "Golang", "C#", ".NET", "PHP",
  "NestJS", "AWS", "GCP", "Azure", "Firebase", "Kubernetes", "Jenkins", "GitHub Actions", "Linux", "Nginx", "Oracle", "MariaDB",
  "MongoDB", "Redis", "Kafka", "Elasticsearch", "GraphQL", "Tailwind", "Sass", "React Query", "Zustand", "Recoil", "Webpack",
  "Jest", "Cypress", "Playwright", "Storybook", "jQuery", "JSP", "React Native", "Flutter", "TypeORM",
];

const KOREAN: Record<string, string> = { react: "리액트", typescript: "타입스크립트", javascript: "자바스크립트" };

// "Node.js"와 "NodeJS"를 같게 본다.
const normalize = (text: string) => text.toLowerCase().replace(/\.js(?![a-z0-9])/g, "js");

/** 영문·숫자 단어 중간은 일치로 보지 않는다 (Java ≠ JavaScript). "React.js"는 React 다. */
export function mentions(text: string, word: string): boolean {
  const escaped = normalize(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const korean = KOREAN[word.toLowerCase()];
  return new RegExp(`(?<![a-z0-9])${escaped}(?:js)?(?![a-z0-9])`).test(normalize(text)) || (!!korean && text.includes(korean));
}

export function findSkills(text: string, extra: string[] = []): string[] {
  const words = [...new Map([...TECH, ...extra].map((word) => [word.toLowerCase(), word])).values()];
  return words.filter((word) => mentions(text, word));
}

export const plain = (html: string) =>
  html
    .replace(/<br\s*\/?>|<\/(p|li|div|tr|td|h\d)>/gi, " ")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replaceAll("&nbsp;", " ")
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replace(/[\u200b\s]+/g, " ")
    .trim();

/** plain 과 같지만 문단·항목의 줄바꿈은 남긴다. */
export const lines = (html: string) =>
  html.replace(/\r?\n/g, " ").replace(/<br\s*\/?>|<\/(p|li|div|tr|h\d)>/gi, "\u0001").split("\u0001").map(plain).filter(Boolean).join("\n");

/** 본문 HTML이 글인지, 이미지인지, 읽을 것이 없는지 */
export function readBody(html: string): { kind: BodyKind; text: string } {
  const text = lines(html);
  if (text.length >= 300) return { kind: "text", text };
  const images = [...html.matchAll(/<img[^>]*\ssrc=["']([^"']+)/gi)].filter((m) => !/icon|logo|btn|blank|spacer|email/i.test(m[1]!));
  return { kind: images.length > 0 ? "image" : "unreadable", text };
}

/** 한국 시간 기준 YYYY-MM-DD */
export const kstDate = (date: Date) => new Date(date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

const REGIONS = "서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주";

/** "서울특별시 강남구 …" → "서울 > 강남구". 전국이거나 모르면 "" */
export function toLocation(text: string): string {
  if (text.includes("전국")) return "";
  const found = text.match(new RegExp(`(${REGIONS})(?:특별자치시|특별자치도|특별시|광역시|전체|도)?\\s*([가-힣]+[시군구](?![가-힣]))?`));
  if (found) return [found[1], found[2]].filter(Boolean).join(" > ");
  return text.includes("판교") ? "경기 > 성남시" : "";
}

/** "신입", "신입·경력", "경력무관", "경력 3년↑", "4 ~ 15년", "경력 4년↓" */
export function toExperience(text: string): Job["experience"] {
  if (/무관/.test(text)) return { type: "any", min: 0, max: 0 };
  if (text.includes("신입")) return { type: text.includes("경력") ? "both" : "new", min: 0, max: 0 };
  const years = Number(text.match(/\d+/)?.[0] ?? 0);
  return /↓|이하/.test(text) ? { type: "career", min: 0, max: years } : { type: "career", min: years, max: 0 };
}

const DAY = 86_400_000;

/** "D-4", "~01/15(금)", "오늘마감". 상시·채용시 등은 null */
export function toDeadline(text: string, now: Date): string | null {
  const after = (days: number) => kstDate(new Date(now.getTime() + days * DAY));
  const left = text.match(/D-(\d+)/);
  if (left) return after(Number(left[1]));
  if (text.includes("오늘마감")) return after(0);
  if (text.includes("내일마감")) return after(1);
  const date = text.match(/~\s*(\d{1,2})[./](\d{1,2})/);
  if (!date) return null;
  const rest = `${date[1]!.padStart(2, "0")}-${date[2]!.padStart(2, "0")}`;
  const year = Number(after(0).slice(0, 4));
  // 반년 넘게 지난 날짜면 내년 마감으로 본다.
  return `${year}-${rest}` < after(-180) ? `${year + 1}-${rest}` : `${year}-${rest}`;
}
