// 마감일 달력. 맞는 공고(이미지·확인 필요 포함)와 지원 기록이 있는 공고를 마감일 칸에 놓는다.
import { STATUSES, type Application } from "./applications.ts";
import { matchJobs } from "./judge.ts";
import { escape, link, STYLE, type Data } from "./page.ts";
import { kstDate } from "./text.ts";
import type { Profile } from "./types.ts";

/** 주소의 값이 2000~2099년의 달이 아니거나 지난 달이면 이번 달을 쓴다. */
export const toMonth = (value: string | null, now: Date) => {
  const current = kstDate(now).slice(0, 7);
  return value && /^20\d\d-(0[1-9]|1[0-2])$/.test(value) && value > current ? value : current;
};

const shift = (month: string, by: number) => {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, number! - 1 + by, 1)).toISOString().slice(0, 7);
};

export interface Entry {
  date: string;
  title: string;
  company: string;
  url: string;
  status: string;
}

/** 마감일이 없거나 반년 넘게 남은 것(사이트의 "상시" 표시값)은 달력에 넣지 않는다. */
export function entries({ jobs, feedback = [], applications = [] }: Data, profile: Profile, now: Date): Entry[] {
  const hidden = new Set(feedback.filter((item) => item.verdict === "nofit").map((item) => item.jobId));
  const applied = new Map(applications.map((item: Application) => [item.jobId, item]));
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const ids = new Set([...matchJobs(jobs, profile, now).map((match) => match.jobId).filter((id) => !hidden.has(id)), ...applied.keys()]);
  const limit = Date.parse(kstDate(now)) + 180 * 86_400_000;
  return [...ids].flatMap((id) => {
    const record = applied.get(id);
    const job = byId.get(id) ?? record;
    if (!job?.deadline || Date.parse(job.deadline) > limit) return [];
    const { deadline: date, title, company, url } = job;
    return [{ date, title, company, url, status: record ? STATUSES[record.status] : "" }];
  }).sort((a, b) => Number(!a.status) - Number(!b.status) || a.company.localeCompare(b.company));
}

const CALENDAR_STYLE = `
.months { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 16px; white-space: nowrap; }
.months b { font-size: 18px; min-width: 110px; text-align: center; }
.months a { border: 1px solid #dcdde0; border-radius: 8px; padding: 5px 12px; font-size: 13px; font-weight: 600; }
.calendar { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-top: 1px solid #e8e8ea; border-left: 1px solid #e8e8ea; margin-bottom: 64px; }
.weekday, .day, .blank { border-right: 1px solid #e8e8ea; border-bottom: 1px solid #e8e8ea; }
.weekday { padding: 8px; font-size: 12px; font-weight: 700; color: #86888e; text-align: center; }
.day, .blank { min-height: 116px; padding: 6px; }
.date { display: inline-block; font-size: 12px; font-weight: 700; color: #6b6d72; padding: 0 5px; }
.today .date { background: #3366ff; color: #fff; border-radius: 6px; }
.past { opacity: .45; }
.event { display: block; margin-top: 4px; background: #eef3ff; color: #2b55c9; border-radius: 6px; padding: 2px 6px; font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.event.mine { background: #171719; color: #fff; }
.day summary { margin-top: 4px; font-size: 12px; color: #6b6d72; cursor: pointer; }
@media (max-width: 720px) {
  .calendar { grid-template-columns: minmax(0, 1fr); }
  .weekday, .blank, .day.none { display: none; }
  .day { min-height: 0; }
}
`;

const SHOWN = 3;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function renderCalendar(data: Data, profile: Profile, now: Date, month: string = toMonth(null, now)): string {
  const today = kstDate(now);
  const all = entries(data, profile, now);
  const first = new Date(`${month}-01T00:00:00Z`);
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const event = (item: Entry) =>
    `<a class="event${item.status ? " mine" : ""}" href="${link(item.url)}" target="_blank" rel="noreferrer" title="${escape(`${item.company} · ${item.title}`)}">${item.status ? `[${item.status}] ` : ""}${escape(item.company)}</a>`;

  const cells = Array.from({ length: days }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, "0")}`;
    const list = all.filter((item) => item.date === date);
    const rest = list.slice(SHOWN);
    const state = [date === today ? "today" : "", date < today ? "past" : "", list.length ? "" : "none"].filter(Boolean).join(" ");
    return `<div class="day ${state}"><span class="date">${index + 1}<span class="meta"> ${WEEKDAYS[(first.getUTCDay() + index) % 7]}</span></span>${list.slice(0, SHOWN).map(event).join("")}${
      rest.length ? `<details><summary>${rest.length}건 더</summary>${rest.map(event).join("")}</details>` : ""}</div>`;
  });
  const blanks = (count: number) => Array.from({ length: count }, () => `<div class="blank"></div>`);
  const count = all.filter((item) => item.date.startsWith(month)).length;

  return `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>job-match 캘린더</title><style>${STYLE}${CALENDAR_STYLE}</style></head>
<body>
<header><nav><a class="brand" href="/">job<b>match</b></a></nav></header>
<main>
<div class="title"><h1>마감일 캘린더</h1><a class="button" href="/">목록</a></div>
<p class="sub">맞는 공고와 지원 기록 중 마감일이 있는 것만 보여요. 검은색은 지원 기록이 있는 공고예요.</p>
<div class="months">${month > today.slice(0, 7) ? `<a href="/calendar?month=${shift(month, -1)}">이전 달</a>` : ""}<b>${first.getUTCFullYear()}년 ${first.getUTCMonth() + 1}월</b><a href="/calendar?month=${shift(month, 1)}">다음 달</a><a href="/calendar">이번 달</a><span class="meta">${count}건</span></div>
<div class="calendar">${WEEKDAYS.map((day) => `<div class="weekday">${day}</div>`).join("")}${blanks(first.getUTCDay()).join("")}${cells.join("")}${blanks((7 - ((first.getUTCDay() + days) % 7)) % 7).join("")}</div>
</main>
</body>
</html>`;
}
