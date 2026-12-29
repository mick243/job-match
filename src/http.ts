/**
 * 외부 요청은 이 파일만 거친다. 허용 주소를 늘리기 전에는 사람에게 묻는다.
 * 수집 사이트는 robots.txt 가 막지 않는 경로 중 필요한 것만 연다. 자소설닷컴은 요청을 거절(403)해 넣지 않는다.
 */
const ALLOWED: Record<string, RegExp> = {
  "oapi.saramin.co.kr": /^\//,
  "www.wanted.co.kr": /^\/(wdlist\/[\d/]+|wd\/\d+)$/,
  "www.saramin.co.kr": /^\/zf_user\/jobs\/(list\/job-category|relay\/view-detail)$/,
  "www.jobkorea.co.kr": /^\/(Search\/|Recruit\/GI_Read\/\d+|Recruit\/GI_Read_Comt_Ifrm)$/,
  "inthiswork.com": /^\/wp-json\/wp\/v2\/posts$/,
};

/** 정체를 숨기지 않는다. 사이트가 거절하면 우회하지 않고 멈춘다. */
export const USER_AGENT = "job-match/0.1 (personal job alert)";

export async function apiFetch(url: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const target = new URL(url);
  if (target.protocol !== "https:" || !ALLOWED[target.hostname]?.test(target.pathname)) {
    throw new Error(`허용되지 않은 주소: ${target.protocol}//${target.hostname}${target.pathname}`);
  }
  return fetchImpl(target, { redirect: "error", signal: AbortSignal.timeout(15_000), headers: { "user-agent": USER_AGENT } });
}

/** AI 유사도 판단용(2026-12-29 사용자 허용). 메시지 주소 하나만 연다. SDK 의 fetch 로 넘겨 쓴다. */
export async function aiFetch(input: string | URL | Request, init?: RequestInit, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const target = new URL(input instanceof Request ? input.url : input);
  if (target.origin !== "https://api.anthropic.com" || target.pathname !== "/v1/messages") {
    throw new Error(`허용되지 않은 주소: ${target.origin}${target.pathname}`);
  }
  return fetchImpl(input, { ...init, redirect: "error" });
}
