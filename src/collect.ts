// 사이트별 수집. 한 곳이 거절하거나 실패해도 나머지는 계속한다.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { Application } from "./applications.ts";
import { dedupe } from "./dedupe.ts";
import { apiFetch } from "./http.ts";
import { parseInthiswork, type Post } from "./inthiswork.ts";
import { parseJobkoreaIds, parseJobkoreaJob } from "./jobkorea.ts";
import { matchJobs } from "./judge.ts";
import { buildMessage, notify } from "./notify.ts";
import { parseSaraminList, withSaraminBody } from "./saramin.ts";
import { kstDate } from "./text.ts";
import { fileStore, remoteStore } from "./store.ts";
import type { Job, Profile } from "./types.ts";
import { validate } from "./validate.ts";
import { parseJob, parseListIds } from "./wanted.ts";

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));
const load = <T>(file: string): T => JSON.parse(readFileSync(path(file), "utf8")) as T;
const save = (file: string, data: unknown) => {
  writeFileSync(`${path(file)}.tmp`, JSON.stringify(data, null, 2));
  renameSync(`${path(file)}.tmp`, path(file));
};
const check = (name: "profile" | "jobs" | "matches", data: unknown) => {
  const errors = validate(name, data);
  if (errors.length > 0) throw new Error(`${name} 형식 오류: ${errors.join(" / ")}`);
};
mkdirSync(path("../data/"), { recursive: true });
/** 예약 실행에서도 볼 수 있게 화면과 파일에 함께 남긴다. */
const log = (message: string) => {
  console.log(message);
  appendFileSync(path("../data/collect.log"), `${new Date().toLocaleString("ko-KR")} ${message}\n`);
};

interface Sources {
  delayMs: number;
  maxNewPerSite: number;
  wanted: { lists: string[] };
  saramin: { categories: string[] };
  jobkorea: { searches: string[] };
  inthiswork: { categories: number[]; tag: number; perPage: number };
}

const profile = load<Profile>("../config/profile.json");
check("profile", profile);
const sources = load<Sources>("../config/sources.json");
const now = new Date();
const collectedAt = now.toISOString();
const keepFrom = new Date(now.getTime() - 30 * 86_400_000).toISOString();
const alive = (job: Job) => job.deadline === null || job.deadline >= kstDate(now);

// 마감이 지났거나 30일 넘은 것, 본문을 확인한 적 없는 것은 버린다.
const before = existsSync(path("../data/jobs.json")) ? load<Job[]>("../data/jobs.json") : [];
// 처음 본 날은 다시 읽어도 유지한다.
const firstSeen = new Map(before.map((job) => [job.id, job.collectedAt]));
const jobs = new Map(
  before
    .filter((job) => job.requirement !== undefined && job.collectedAt >= keepFrom && alive(job))
    .map((job) => [job.id, job]),
);

class Refused extends Error {}
let requests = 0;
async function get(url: string): Promise<string> {
  if (requests++ > 0) await sleep(Math.max(sources.delayMs, 2000));
  const response = await apiFetch(url);
  if (response.status === 403 || response.status === 429) {
    throw new Refused(`요청을 거절했어요 (${response.status}). 우회하지 않고 이 사이트는 건너뛰어요.`);
  }
  if (!response.ok) throw new Error(`응답 ${response.status}: ${url}`);
  return response.text();
}
/** 공고 한 건의 실패는 그 공고만 "확인 필요"로 남긴다. 거절은 사이트 전체를 멈춘다. */
async function tryGet(url: string): Promise<string | null> {
  try {
    return await get(url);
  } catch (error) {
    if (error instanceof Refused) throw error;
    log(String(error));
    return null;
  }
}

async function collectNew(prefix: string, ids: string[], read: (id: string) => Promise<Job | null>) {
  if (ids.length === 0) throw new Error("목록에서 공고를 찾지 못했어요. 페이지 구조가 바뀌었는지 확인해 주세요.");
  const fresh = ids.filter((id) => !jobs.has(`${prefix}:${id}`)).slice(0, sources.maxNewPerSite);
  let added = 0;
  for (const id of fresh) {
    const job = await read(id);
    if (job) {
      jobs.set(job.id, { ...job, collectedAt: firstSeen.get(job.id) ?? job.collectedAt });
      added++;
    }
  }
  return `목록 ${ids.length}건, 새로 읽음 ${added}/${fresh.length}건`;
}

const tasks: Record<string, () => Promise<string>> = {
  원티드: async () => {
    const ids: string[] = [];
    for (const list of sources.wanted.lists) {
      ids.push(...parseListIds(await get(`https://www.wanted.co.kr/wdlist/${list}?years=0&years=${profile.minYearsBelow - 1}&job_sort=job.latest_order`)));
    }
    return collectNew("wanted", [...new Set(ids)], async (id) => {
      const html = await tryGet(`https://www.wanted.co.kr/wd/${id}`);
      return html ? parseJob(html, id, collectedAt, profile.skills) : null;
    });
  },
  사람인: async () => {
    const found = new Map<string, Job>();
    for (const category of sources.saramin.categories) {
      const url = `https://www.saramin.co.kr/zf_user/jobs/list/job-category?cat_kewd=${category}&exp_cd=1%2C2&exp_max=${profile.minYearsBelow - 1}&sort=RD`;
      for (const job of parseSaraminList(await get(url), now)) found.set(job.id.slice("saramin:".length), job);
    }
    return collectNew("saramin", [...found.keys()], async (id) => {
      const html = await tryGet(`https://www.saramin.co.kr/zf_user/jobs/relay/view-detail?rec_idx=${id}&rec_seq=0`);
      return withSaraminBody(found.get(id)!, html ?? "", profile.skills);
    });
  },
  잡코리아: async () => {
    const ids: string[] = [];
    for (const word of sources.jobkorea.searches) {
      ids.push(...parseJobkoreaIds(await get(`https://www.jobkorea.co.kr/Search/?stext=${encodeURIComponent(word)}&careerType=1%2C2&tabType=recruit`)));
    }
    return collectNew("jobkorea", [...new Set(ids)], async (id) => {
      const page = await tryGet(`https://www.jobkorea.co.kr/Recruit/GI_Read/${id}`);
      if (!page) return null;
      const detail = await tryGet(`https://www.jobkorea.co.kr/Recruit/GI_Read_Comt_Ifrm?Gno=${id}`);
      return parseJobkoreaJob(page, detail ?? "", id, collectedAt, profile.skills);
    });
  },
  인디스워크: async () => {
    const { categories, tag, perPage } = sources.inthiswork;
    const url = `https://inthiswork.com/wp-json/wp/v2/posts?categories=${categories.join(",")}&tags=${tag}&per_page=${perPage}`;
    const found = parseInthiswork(JSON.parse(await get(url)) as Post[], collectedAt, profile.roles, profile.skills);
    if (found.length === 0) throw new Error("읽은 공고가 없어요. 구조가 바뀌었는지 확인해 주세요.");
    for (const job of found) jobs.set(job.id, { ...job, collectedAt: firstSeen.get(job.id) ?? collectedAt });
    return `${found.length}건 읽음`;
  },
};

log("수집 시작");
for (const [name, task] of Object.entries(tasks)) {
  try {
    log(`${name}: ${await task()}`);
  } catch (error) {
    log(`${name}: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
  // 사이트 하나가 끝날 때마다 저장해 중간에 꺼져도 읽은 것은 남긴다.
  const list = dedupe([...jobs.values()].filter(alive));
  check("jobs", list);
  save("../data/jobs.json", list);
}

const list = dedupe([...jobs.values()].filter(alive));
const matches = matchJobs(list, profile, now);
check("matches", matches);
save("../data/matches.json", matches);
const count = (group: string) => matches.filter((match) => match.group === group).length;
log(`저장 ${list.length}건 · 맞음 ${count("fit")} · 본문 이미지 ${count("image")} · 확인 필요 ${count("check")}`);

const newIds = new Set(list.filter((job) => !firstSeen.has(job.id)).map((job) => job.id));
// 배포한 화면이 있으면 공고를 올리고, 지원 기록도 그쪽에서 읽는다.
const remote = remoteStore();
let applications: Application[] = [];
try {
  if (remote) {
    await remote.write("jobs", list);
    log(`배포 저장소에 공고 ${list.length}건 올림`);
  }
  applications = await (remote ?? fileStore(path("../data/"))).read<Application>("applications");
} catch (error) {
  log(`배포 저장소 실패: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
const message = buildMessage(list, matches, applications, newIds, now);
if (message) {
  await notify(message).then(() => log(`알림: ${message}`), (error) => log(`알림 실패: ${error.message}`));
}
