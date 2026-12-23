// 지원 상태 기록. 공고가 목록에서 사라져도 남도록 제목·회사·주소를 함께 적는다.
export const STATUSES = {
  planned: "지원 예정", applied: "지원함", passed: "서류 합격", interview: "면접", offer: "최종 합격", rejected: "불합격",
} as const;
export type Status = keyof typeof STATUSES;

export interface Application {
  jobId: string;
  status: Status;
  at: string;
  title: string;
  company: string;
  url: string;
  deadline: string | null;
}

/** entry 가 null 이면 기록을 지운다. */
export const withApplication = (list: Application[], jobId: string, entry: Application | null): Application[] =>
  [...list.filter((item) => item.jobId !== jobId), ...(entry ? [entry] : [])];
