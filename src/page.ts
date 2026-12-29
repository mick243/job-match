import { STATUSES, type Application, type Status } from "./applications.ts";
import type { Feedback } from "./feedback.ts";
import { similarity } from "./similarity.ts";
import { excludeReason, matchJobs, requiredMin, skillGap, tooSenior } from "./judge.ts";
import { kstDate, mentions } from "./text.ts";
import type { Job, Match, Profile } from "./types.ts";

export const TABS = ["fit", "image", "check", "saved", "applications", "skills", "excluded"] as const;
export type Tab = (typeof TABS)[number];

export interface View {
  tab: Tab;
  q: string;
  career: CareerFilter | "";
  sort: "match" | "similar" | "deadline" | "new";
}

/** 요구 최소 연차로 나눈다. */
const CAREERS = { "1": "신입~경력 1년", "2": "경력 2~3년" } as const;
type CareerFilter = keyof typeof CAREERS;

/** 연차를 적지 않은 경력 공고는 어느 칸에도 넣지 않는다(전체에서만 보임). */
function careerOf(job: Job): string {
  const years = requiredMin(job);
  if (years === 0 && job.experience.type === "career") return "";
  return years <= 1 ? "1" : years <= 3 ? "2" : "";
}

/** 주소의 값을 믿지 않고 정해진 값만 받는다. */
export function toView(params: URLSearchParams): View {
  const sort = params.get("sort");
  return {
    tab: TABS.find((tab) => tab === params.get("tab")) ?? "fit",
    q: (params.get("q") ?? "").slice(0, 50).trim(),
    career: Object.hasOwn(CAREERS, params.get("career") ?? "") ? (params.get("career") as CareerFilter) : "",
    sort: sort === "similar" || sort === "deadline" || sort === "new" ? sort : "match",
  };
}

export function viewQuery(view: View): string {
  const params = new URLSearchParams({ tab: view.tab });
  if (view.q) params.set("q", view.q);
  if (view.career) params.set("career", view.career);
  if (view.sort !== "match") params.set("sort", view.sort);
  return `?${params}`;
}

const TAB_NAMES: Record<Tab, string> = {
  fit: "맞는 포지션", image: "본문이 이미지", check: "본문 확인 필요", saved: "저장", applications: "지원 관리", skills: "부족한 기술", excluded: "제외",
};
const HEADINGS: Record<Tab, string> = {
  fit: "내 이력과 맞는 포지션", image: "본문이 이미지인 포지션", check: "직접 확인이 필요한 포지션",
  saved: "저장한 포지션", applications: "지원 현황", skills: "공고가 자주 찾는데 내 목록에 없는 기술", excluded: "제외한 포지션",
};
const SOURCES: Record<Job["source"], string> = { saramin: "사람인", wanted: "원티드", jobkorea: "잡코리아", inthiswork: "인디스워크" };

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char]!);
export const link = (url: string) => (/^https?:\/\//i.test(url) ? escape(url) : "#");

/** 한 줄로 이어진 글도 글머리표·번호에서 나눈다. */
export const toItems = (text: string) =>
  text
    .split(/\n+|(?=[•■▪●ㆍ✔✅▶◆])|\s(?=[-–·*]\s)|\s(?=\d{1,2}[.)]\s)|(?<=[다요음함]\.)\s/)
    .map((item) => item.replace(/^[\s•■▪●ㆍ✔✅▶◆\-–·*:]+|^\d{1,2}[.)]\s*/g, "").trim())
    .filter(Boolean);

/** 스프링 달력 모양 아이콘 */
const CALENDAR_ICON = `<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><defs><linearGradient id="cal-back" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7b6cf6"/><stop offset="1" stop-color="#4b37d6"/></linearGradient><linearGradient id="cal-page" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f7cf7"/><stop offset="1" stop-color="#c3b8ff"/></linearGradient></defs><rect x="7" y="9" width="32" height="31" rx="6" fill="url(#cal-back)"/><path d="M5 13a5 5 0 0 1 5-5h23a5 5 0 0 1 5 5v18c-9 1-18 3-26 7-4 1-8-1-7-5z" fill="url(#cal-page)"/><g stroke="#4b37d6" stroke-width="2.6" stroke-linecap="round"><path d="M13 5v7M20 5v7M27 5v7M33 5v7"/></g><g fill="#fff"><circle cx="14" cy="21" r="2"/><circle cx="21.5" cy="21" r="2"/><circle cx="29" cy="21" r="2"/><circle cx="14" cy="28" r="2"/><circle cx="21.5" cy="28" r="2"/></g></svg>`;

/** 화면의 유일한 스크립트. 서버가 이 글자의 해시만 실행을 허용한다. */
export const SCRIPT = `for (const select of document.querySelectorAll(".search select")) select.addEventListener("change", () => select.form.submit());`;

export const STYLE = `
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: #171719; font: 15px/1.5 Pretendard, "Segoe UI", "Malgun Gothic", sans-serif; }
a { color: inherit; text-decoration: none; }
header { position: sticky; top: 0; z-index: 5; background: #fff; border-bottom: 1px solid #e8e8ea; }
nav, main { max-width: 1120px; margin: 0 auto; padding: 0 24px; }
nav { display: flex; align-items: center; gap: 24px; height: 64px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; white-space: nowrap; }
nav::-webkit-scrollbar { display: none; }
.title { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 40px 0 4px; }
.title h1 { margin: 0; }
.heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
.count { font-size: 16px; font-weight: 700; color: #3366ff; }
.calendar-link { flex: none; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; color: #6b6d72; padding: 4px 6px; border-radius: 12px; }
.calendar-link:hover { background: #f5f4ff; color: #171719; }
.calendar-link svg { transition: transform .15s; }
.calendar-link:hover svg { transform: translateY(-2px); }
.button { flex: none; background: #171719; color: #fff; border-radius: 8px; padding: 8px 14px; font-size: 13px; font-weight: 600; }
.brand { font-size: 22px; font-weight: 800; letter-spacing: -.5px; }
.brand b { color: #3366ff; }
nav a { display: flex; align-items: center; align-self: stretch; line-height: 1; }
nav a.tab { font-weight: 600; color: #6b6d72; padding-top: 5px; border-top: 2px solid transparent; border-bottom: 2px solid transparent; }
nav a.tab[aria-current] { color: #171719; border-bottom-color: #171719; }
nav a.tab span { color: #3366ff; margin-left: 4px; }
h1 { font-size: 24px; margin: 40px 0 4px; letter-spacing: -.5px; }
.sub { color: #86888e; margin: 0 0 20px; }
.search { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 28px; align-items: center; }
select { font: inherit; font-size: 14px; border: 1px solid #dcdde0; border-radius: 8px; padding: 7px 10px; background: #fff; max-width: 100%; }
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-flow: row dense; gap: 36px 20px; padding-bottom: 64px; }
article { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px 20px; }
.card { display: flex; flex-direction: column; }
.card > .thumb { flex: none; }
.card > .more { align-self: flex-start; }
article:has(.toggle:checked) { grid-column: span 2; grid-template-columns: repeat(2, minmax(0, 1fr)); }
/* 맨 오른쪽 카드는 제자리에 두고 미리보기를 왼쪽에 연다. 왼쪽 이웃 카드는 다음 줄로 보낸다. */
@media (min-width: 1041px) {
  .grid article:nth-child(4n):has(.toggle:checked) { grid-column: 3 / span 2; }
  .grid article:nth-child(4n):has(.toggle:checked) .preview { order: -1; }
  .grid article:has(+ article:nth-child(4n) .toggle:checked) { grid-column: 1; }
}
@media (min-width: 781px) and (max-width: 1040px) {
  .grid article:nth-child(3n):has(.toggle:checked) { grid-column: 2 / span 2; }
  .grid article:nth-child(3n):has(.toggle:checked) .preview { order: -1; }
  .grid article:has(+ article:nth-child(3n) .toggle:checked) { grid-column: 1; }
}
@media (min-width: 541px) and (max-width: 780px) {
  .grid article:nth-child(2n):has(.toggle:checked) .preview { order: -1; }
}
.toggle { position: absolute; opacity: 0; width: 1px; height: 1px; }
.more { display: inline-block; margin-top: 10px; font-size: 13px; font-weight: 600; color: #55575c; cursor: pointer; }
.more::before { content: "▸ "; }
.toggle:checked + .more::before { content: "▾ "; }
.toggle:focus-visible + .more { outline: 2px solid #3366ff; outline-offset: 2px; }
.preview { display: none; align-self: start; background: #f7f8fa; border-radius: 14px; padding: 18px 20px; max-height: 460px; overflow-y: auto; font-size: 14.5px; line-height: 1.7; color: #2e2f33; word-break: keep-all; overflow-wrap: anywhere; }
article:has(.toggle:checked) .preview { display: block; }
.close { position: sticky; top: 0; float: right; display: grid; place-items: center; width: 30px; height: 30px; margin: -8px -10px 4px 8px; border-radius: 50%; background: #fff; border: 1px solid #e0e1e4; color: #55575c; cursor: pointer; }
.close:hover { color: #171719; border-color: #b9bbc0; }
.preview h3 { font-size: 15px; margin: 0 0 8px; }
.preview h3:not(:first-child) { margin-top: 18px; }
.preview ul { margin: 0; padding-left: 18px; }
.preview li { margin-bottom: 6px; }
@media (max-width: 1040px) {
  .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 780px) {
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid article:has(.toggle:checked) { grid-column: 1 / -1; }
}
@media (max-width: 540px) {
  .grid { grid-template-columns: minmax(0, 1fr); }
  .grid article:has(.toggle:checked) { grid-column: auto; grid-template-columns: minmax(0, 1fr); }
}
.thumb { position: relative; aspect-ratio: 3 / 2; border-radius: 14px; overflow: hidden; background: #f2f3f5; }
.thumb > a { display: grid; place-items: center; width: 100%; height: 100%; }
.thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.letter { display: grid; place-items: center; width: 100%; height: 100%; font-size: 26px; font-weight: 800; color: #4a5a85; padding: 16px; text-align: center; background: linear-gradient(135deg, #e9efff, #f6f0ff); }
.badge { position: absolute; left: 12px; top: 12px; background: rgba(0,0,0,.62); color: #fff; font-size: 12px; font-weight: 700; padding: 3px 9px; border-radius: 6px; }
.thumb form { position: absolute; right: 8px; top: 8px; display: flex; gap: 6px; }
button { font: 600 12px/1 inherit; border: 0; border-radius: 999px; padding: 7px 11px; background: rgba(255,255,255,.92); color: #333; cursor: pointer; }
button[aria-pressed="true"] { background: #3366ff; color: #fff; }
.search button, .apply button { background: #171719; color: #fff; border-radius: 8px; padding: 9px 14px; }
h2 { font-size: 16px; margin: 12px 0 2px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.company { color: #55575c; }
.meta { color: #98999e; font-size: 13px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.chip { font-size: 12px; font-weight: 600; background: #eef3ff; color: #2b55c9; border-radius: 6px; padding: 2px 8px; }
.chip.score { background: #f1ecff; color: #5b3fc4; }
.chip.warn { background: #fff3e0; color: #a35300; }
.apply { display: flex; gap: 6px; margin-top: auto; padding-top: 10px; }
.apply select { flex: 1; font-size: 13px; }
.rows { list-style: none; padding: 0 0 64px; margin: 0; }
.rows li { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; padding: 14px 0; border-bottom: 1px solid #eee; }
.rows .grow { flex: 1 1 260px; }
.bar { height: 8px; border-radius: 4px; background: #3366ff; }
.track { flex: 1 1 160px; background: #eef0f4; border-radius: 4px; }
.empty { color: #86888e; padding: 48px 0; }
`;

const daysLeft = (deadline: string, now: Date) => Math.round((Date.parse(deadline) - Date.parse(kstDate(now))) / 86_400_000);

const due = (deadline: string | null, now: Date) => {
  // 반년 넘게 남은 마감일은 사이트의 "상시" 표시값이다.
  const left = deadline ? daysLeft(deadline, now) : null;
  return left === null || left > 180 ? "상시" : left < 0 ? "마감" : left === 0 ? "오늘 마감" : `D-${left}`;
};

const badge = (job: Job, now: Date) =>
  kstDate(new Date(job.collectedAt)) === kstDate(now) ? `NEW · ${due(job.deadline, now)}` : due(job.deadline, now);

const career = ({ experience: { type, min } }: Job) =>
  type === "new" ? "신입" : type === "any" ? "경력무관" : type === "both" ? "신입·경력" : min > 0 ? `경력 ${min}년↑` : "경력(연차 미표기)";

const applyForm = (jobId: string, current: Status | undefined, back: string) => `<form class="apply" method="post" action="/application">
      <input type="hidden" name="jobId" value="${escape(jobId)}"><input type="hidden" name="back" value="${escape(back)}">
      <select name="status" aria-label="지원 상태"><option value="">지원 기록 없음</option>${Object.entries(STATUSES)
        .map(([value, label]) => `<option value="${value}"${value === current ? " selected" : ""}>${label}</option>`).join("")}</select>
      <button>기록</button>
    </form>`;

export interface Data {
  jobs: Job[];
  feedback?: Feedback[];
  applications?: Application[];
}

export function renderPage({ jobs, feedback = [], applications = [] }: Data, profile: Profile, now: Date, view: View = toView(new URLSearchParams())): string {
  const { tab } = view;
  const back = viewQuery(view);
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const matches = matchJobs(jobs, profile, now);
  const verdicts = new Map(feedback.map((item) => [item.jobId, item.verdict]));
  const applied = new Map(applications.map((item) => [item.jobId, item.status]));
  // 연차가 넘는 공고는 수집하지 않으므로, 예전에 저장한 것도 보여 주지 않는다.
  const excluded: { match: Match; reason: string }[] = jobs.filter((job) => !tooSenior(job, profile)).flatMap((job) => {
    const reason = excludeReason(job, profile, now);
    return reason ? [{ match: { jobId: job.id, group: "fit" as const, skills: [] }, reason }] : [];
  });
  const lists: Record<Exclude<Tab, "applications" | "skills">, { match: Match; reason?: string }[]> = {
    fit: matches.filter((m) => m.group === "fit").map((match) => ({ match })),
    image: matches.filter((m) => m.group === "image").map((match) => ({ match })),
    check: matches.filter((m) => m.group === "check").map((match) => ({ match })),
    saved: matches.filter((m) => verdicts.get(m.jobId) === "fit").map((match) => ({ match })),
    excluded,
  };
  const gap = skillGap(jobs, profile, now);
  const counts: Record<Tab, number> = {
    ...(Object.fromEntries(Object.entries(lists).map(([name, list]) => [name, list.length])) as Record<keyof typeof lists, number>),
    applications: applications.length,
    skills: gap.missing.length,
  };

  const similar = tab === "excluded"
    ? similarity(excluded.map(({ match }) => byId.get(match.jobId)!), matches.filter((m) => m.group === "fit").map((m) => byId.get(m.jobId)!))
    : new Map<string, { score: number; company: string }>();

  const card = ({ match, reason }: { match: Match; reason?: string }) => {
    const job = byId.get(match.jobId)!;
    const url = link(job.url);
    const warn = reason ?? (match.group === "image" ? "본문이 이미지예요" : match.group === "check" ? "공고 본문을 확인해주세요" : "");
    const image = job.image && /^https:\/\//.test(job.image)
      ? `<img src="${escape(job.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "";
    const items = toItems(job.requirement);
    if (job.requirement.length >= 300 && items.length) items[items.length - 1] += "…";
    const preview = [
      job.matchedIn.length ? `<h3>내 이력과 겹친 항목</h3><div class="chips">${job.matchedIn.map((name) => `<span class="chip">${escape(name)}</span>`).join("")}</div>` : "",
      items.length ? `<h3>자격요건</h3><ul>${items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>` : "",
    ].join("");
    const toggle = `more-${escape(job.id)}`;
    return `<article>
  <div class="card">
  <div class="thumb">
    <a href="${url}" target="_blank" rel="noreferrer"><span class="letter">${escape(job.company)}</span>${image}</a>
    <span class="badge">${badge(job, now)}</span>
    <form method="post" action="/feedback">
      <input type="hidden" name="jobId" value="${escape(job.id)}"><input type="hidden" name="back" value="${escape(back)}">
      <button name="verdict" value="fit" aria-pressed="${verdicts.get(job.id) === "fit"}">저장</button>
    </form>
  </div>
  <a href="${url}" target="_blank" rel="noreferrer"><h2>${escape(job.title)}</h2></a>
  <div class="company">${escape(job.company)}</div>
  <div class="meta">${escape(job.location || "지역 미상")} · ${career(job)} · ${SOURCES[job.source]}</div>
  <div class="chips">${job.score !== undefined ? `<span class="chip score">AI 유사도 ${job.score}%</span>` : ""}${similar.has(job.id) ? `<span class="chip score" title="${escape(similar.get(job.id)!.company)} 공고와 가장 비슷해요">유사도 ${similar.get(job.id)!.score}%</span>` : ""}${warn ? `<span class="chip warn">${escape(warn)}</span>` : ""}${match.skills.slice(0, 6).map((s) => `<span class="chip">${escape(s)}</span>`).join("")}</div>
  ${preview ? `<input type="checkbox" class="toggle" id="${toggle}"><label class="more" for="${toggle}">지원 자격 미리보기</label>` : ""}
  ${applyForm(job.id, applied.get(job.id), back)}
  </div>
  ${preview ? `<div class="preview"><label class="close" for="${toggle}" title="닫기" aria-label="미리보기 닫기"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></label>${preview}<p><a class="more" href="${url}" target="_blank" rel="noreferrer">공고 전체 보기</a></p></div>` : ""}
</article>`;
  };

  let content: string;
  let search = "";
  let total: number | null = null;
  if (tab === "applications") {
    total = applications.length;
    const rows = Object.entries(STATUSES).flatMap(([status, label]) => applications.filter((item) => item.status === status).map((item) =>
      `<li><span class="chip">${label}</span><a class="grow" href="${link(item.url)}" target="_blank" rel="noreferrer"><b>${escape(item.title)}</b><br><span class="meta">${escape(item.company)} · ${due(item.deadline, now)} · ${kstDate(new Date(item.at))} 기록</span></a>${applyForm(item.jobId, item.status, back)}</li>`));
    content = rows.length ? `<ul class="rows">${rows.join("\n")}</ul>` : `<p class="empty">아직 기록이 없어요. 공고 카드에서 지원 상태를 고르고 "기록"을 눌러 주세요.</p>`;
  } else if (tab === "skills") {
    const rows = gap.missing.slice(0, 15).map(({ skill, count }) =>
      `<li><a class="grow" href="/?tab=fit&amp;q=${encodeURIComponent(skill)}"><b>${escape(skill)}</b></a><span class="track"><span class="bar" style="display:block;width:${Math.round((count / Math.max(gap.total, 1)) * 100)}%"></span></span><span class="meta">${count}건</span></li>`);
    content = `<p class="sub">지원할 수 있는 공고 중 본문을 읽은 ${gap.total}건 기준이에요. 이름을 누르면 맞는 포지션에서 찾아요.</p>
<ul class="rows">${rows.join("\n")}</ul>
<p class="sub">내가 가진 기술 중 많이 찾는 것: ${escape(gap.owned.slice(0, 8).map((item) => `${item.skill} ${item.count}건`).join(", "))}</p>`;
  } else {
    const query = view.q;
    const shown = lists[tab].filter(({ match }) => {
      const job = byId.get(match.jobId)!;
      const text = [job.title, job.company, job.location, job.requirement].join("\n").toLowerCase();
      return (!query || text.includes(query.toLowerCase()) || job.keywords.some((word) => mentions(word, query))) &&
        (!view.career || careerOf(job) === view.career);
    });
    const job = (item: { match: Match }) => byId.get(item.match.jobId)!;
    if (tab === "excluded" && (view.sort === "match" || view.sort === "similar")) {
      // 점수가 있는 공고를 먼저 놓고, 겹치는 것이 없는 공고는 뒤에 둔다.
      const none = view.sort === "match" ? 101 : -1;
      const score = (item: { match: Match }) => similar.get(item.match.jobId)?.score ?? none;
      shown.sort((a, b) => (view.sort === "match" ? score(a) - score(b) : score(b) - score(a)));
    }
    if (view.sort === "deadline") shown.sort((a, b) => (job(a).deadline ?? "9999").localeCompare(job(b).deadline ?? "9999"));
    if (view.sort === "new") shown.sort((a, b) => job(b).collectedAt.localeCompare(job(a).collectedAt));
    const option = (value: string, label: string, current: string) => `<option value="${value}"${value === current ? " selected" : ""}>${label}</option>`;
    search = `<form class="search" method="get" action="/">
<input type="hidden" name="tab" value="${tab}">
${view.q ? `<input type="hidden" name="q" value="${escape(view.q)}"><a class="chip" href="${escape(viewQuery({ ...view, q: "" }))}" aria-label="검색어 지우기">${escape(view.q)} ✕</a>` : ""}
<select name="career" aria-label="경력">${option("", "모든 경력", view.career)}${Object.entries(CAREERS).map(([v, l]) => option(v, l, view.career)).join("")}</select>
<select name="sort" aria-label="정렬">${tab === "excluded" ? option("match", "유사도 낮은 순", view.sort) + option("similar", "유사도 높은 순", view.sort) : option("match", "추천순", view.sort)}${option("deadline", "마감 빠른 순", view.sort)}${option("new", "최근 수집 순", view.sort)}</select>
<noscript><button>적용</button></noscript>
</form>
<script>${SCRIPT}</script>`;
    total = shown.length;
    content = shown.length ? `<div class="grid">${shown.map(card).join("\n")}</div>` : `<p class="empty">보여 줄 공고가 없어요.</p>`;
  }

  return `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>job-match</title><style>${STYLE}</style></head>
<body>
<header><nav><a class="brand" href="/">job<b>match</b></a>${TABS.map((name) =>
    `<a class="tab" href="/?tab=${name}"${name === tab ? ' aria-current="page"' : ""}>${TAB_NAMES[name]}<span>${counts[name]}</span></a>`).join("")}</nav></header>
<main>
<div class="title"><div class="heading"><h1>${HEADINGS[tab]}</h1>${total === null ? "" : `<span class="count">${total}건</span>`}</div><a class="calendar-link" href="/calendar">${CALENDAR_ICON}<span>캘린더</span></a></div>
<p class="sub">신입 ~ 경력 ${profile.minYearsBelow - 1}년 · ${escape(profile.locations.join(", "))}</p>
${search}
${content}
</main>
</body>
</html>`;
}
