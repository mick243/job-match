export interface Feedback {
  jobId: string;
  verdict: "fit" | "nofit";
  at: string;
}

/** 공고 하나에 평가 하나. 다시 누르면 바뀐다. */
export const withFeedback = (list: Feedback[], entry: Feedback): Feedback[] =>
  [...list.filter((item) => item.jobId !== entry.jobId), entry];
