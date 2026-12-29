/** schemas/ 와 같은 모양. 바꾸면 스키마·fixtures·시험도 함께 바꾼다. */
export interface Profile {
  roles: string[];
  skills: string[];
  locations: string[];
  careerYears: number;
  /** 요구 최소 경력이 이 값 이상이면 뺀다 (4 → 신입~경력 3년) */
  minYearsBelow: number;
  excludeKeywords: string[];
}

export type BodyKind = "text" | "image" | "unreadable";

export interface Job {
  id: string;
  source: "saramin" | "wanted" | "jobkorea" | "inthiswork";
  title: string;
  company: string;
  location: string;
  experience: { type: "any" | "new" | "career" | "both"; min: number; max: number };
  jobNames: string[];
  keywords: string[];
  deadline: string | null;
  url: string;
  collectedAt: string;
  body: BodyKind;
  image: string | null;
  /** 자격요건 앞부분(300자 이하). 본문 전체는 저장하지 않는다 */
  requirement: string;
  /** 내 이력과 겹친 본문 항목 이름 */
  matchedIn: string[];
  /** AI 가 매긴 유사도(0~100). 판단하지 않은 공고에는 없다 */
  score?: number;
}

/** 읽었지만 저장하지 않기로 한 공고. 30일 동안 다시 읽지 않는다 */
export interface Skipped {
  id: string;
  at: string;
}

export type Group = "fit" | "image" | "check";

export interface Match {
  jobId: string;
  group: Group;
  skills: string[];
}
