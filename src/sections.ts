// 공고 본문을 주요업무·자격요건·우대사항·기술 스택으로 나눠 내 이력과 비교한다. 본문 전체는 저장하지 않는다.
import { findSkills } from "./text.ts";
import type { Job } from "./types.ts";

export interface Sections {
  duties: string;
  requirements: string;
  preferred: string;
  stack: string;
}

export const SECTION_NAMES: Record<keyof Sections, string> = {
  duties: "주요업무", requirements: "자격요건", preferred: "우대사항", stack: "기술 스택·툴",
};

const HEADINGS: [keyof Sections | "end", RegExp][] = [
  ["duties", /주요\s*업무|담당\s*업무|업무\s*내용|하는\s*일/g],
  ["requirements", /자격\s*요건|지원\s*자격|자격\s*조건|필수\s*(?:사항|요건|조건)/g],
  ["preferred", /우대\s*(?:사항|요건|조건)/g],
  ["stack", /기술\s*(?:스택|환경)(?:\s*[•·&\/]\s*툴)?|사용\s*(?:기술|스택|툴)|개발\s*환경/g],
  ["end", /근무\s*(?:조건|환경|지|형태|시간)|전형\s*(?:절차|과정|안내)|채용\s*(?:절차|전형)|복리\s*후생|혜택\s*(?:및|&)|접수\s*(?:방법|기간)|유의\s*사항/g],
];

export function splitSections(text: string): Sections {
  const marks = HEADINGS.flatMap(([key, pattern]) =>
    [...text.matchAll(pattern)].map((m) => ({ key, start: m.index, from: m.index + m[0].length })),
  ).sort((a, b) => a.start - b.start);
  const found: Sections = { duties: "", requirements: "", preferred: "", stack: "" };
  marks.forEach((mark, i) => {
    if (mark.key === "end") return;
    const part = text.slice(mark.from, marks[i + 1]?.start ?? text.length).replace(/^[\s:\]\)】>■●\-·]+/, "").slice(0, 700).trim();
    if (part) found[mark.key] = `${found[mark.key]} ${part}`.trim();
  });
  return found;
}

/** "3년 이상", "3~7년" 가운데 가장 낮은 값. 없으면 0 */
export function requiredYears(text: string): number {
  const years = [...text.matchAll(/(\d{1,2})\s*년\s*(?:차\s*)?(?:이상|↑)|(\d{1,2})\s*[~\-]\s*\d{1,2}\s*년/g)].map((m) => Number(m[1] ?? m[2]));
  return years.length > 0 ? Math.min(...years) : 0;
}

const bodies = new WeakMap<Job, string>();
/** 방금 분석한 공고의 본문. 저장하지 않고 AI 판단에만 쓴다. */
export const bodyOf = (job: Job) => bodies.get(job) ?? "";

export function analyze(job: Job, text: string, skills: string[] = [], given?: Sections): Job {
  const sections = given ?? splitSections(text);
  const mine = new Set(skills.map((skill) => skill.toLowerCase()));
  const keywords = findSkills([job.title, ...job.jobNames, text, ...Object.values(sections)].join("\n"), skills);
  const matchedIn = (Object.keys(SECTION_NAMES) as (keyof Sections)[])
    .filter((key) => findSkills(sections[key], skills).some((word) => mine.has(word.toLowerCase())))
    .map((key) => SECTION_NAMES[key]);
  const { type, min } = job.experience;
  const experience = type === "career" && min === 0 ? { ...job.experience, min: requiredYears(sections.requirements) } : job.experience;
  const result = { ...job, experience, keywords, matchedIn, requirement: sections.requirements.replace(/[^\S\n]+/g, " ").replace(/\s*\n\s*/g, "\n").slice(0, 300) };
  bodies.set(result, text);
  return result;
}
