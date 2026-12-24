export interface Feedback {
  jobId: string;
  /** "nofit"(숨김)은 예전 기록에만 있고 읽지 않는다 */
  verdict: "fit" | "nofit";
  at: string;
}

/** 저장을 켜고 끈다. 저장한 공고를 다시 누르면 지운다. */
export const withFeedback = (list: Feedback[], entry: Feedback): Feedback[] => {
  const rest = list.filter((item) => item.jobId !== entry.jobId);
  return list.some((item) => item.jobId === entry.jobId && item.verdict === "fit") ? rest : [...rest, entry];
};
