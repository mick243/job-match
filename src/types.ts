/** schemas/ 와 같은 모양. 바꾸면 스키마·fixtures·시험도 함께 바꾼다. */
export interface Profile {
  roles: string[];
  skills: string[];
  locations: string[];
  careerYears: number;
  /** 요구 최소 경력이 이 값 이상이면 뺀다 (6 → 신입~경력 5년) */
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
}

export type Group = "fit" | "image" | "check";

export interface Match {
  jobId: string;
  group: Group;
  skills: string[];
}
