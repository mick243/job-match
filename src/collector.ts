// 사이트별 수집. PC 명령(collect.ts)과 Vercel 예약 실행(cron.ts)이 함께 쓴다. 파일은 여기서 쓰지 않는다.
import { setTimeout as sleep } from "node:timers/promises";
import { MIN_SCORE, type Scorer } from "./ai.ts";
import { dedupe } from "./dedupe.ts";
import { apiFetch } from "./http.ts";
import { parseInthiswork, type Post } from "./inthiswork.ts";
import { parseJobkoreaIds, parseJobkoreaJob } from "./jobkorea.ts";
import { tooSenior } from "./judge.ts";
import { parseSaraminList, withSaraminBody } from "./saramin.ts";
import { bodyOf } from "./sections.ts";
import { kstDate } from "./text.ts";
import type { Job, Profile, Skipped } from "./types.ts";
import { parseJob, parseListIds } from "./wanted.ts";

export interface Sources {
  delayMs: number;
  maxNewPerSite: number;
  wanted: { lists: string[] };
  saramin: { categories: string[] };
  jobkorea: { searches: string[] };
  inthiswork: { categories: number[]; tag: number; perPage: number };
}

export interface Options {
  previous: Job[];
  /** 지난 실행에서 저장하지 않기로 한 공고 */
  skipped?: Skipped[];
  profile: Profile;
  sources: Sources;
  log: (message: string) => void;
  now?: Date;
  /** 이 시각(ms)이 지나면 새 공고를 더 읽지 않는다. 남은 것은 다음 실행에서 읽는다. */
  until?: number;
  /** 글로 읽은 새 공고의 유사도를 매긴다. 없으면 AI 판단 없이 저장한다. */
  score?: Scorer;
  /** 사이트 하나가 끝날 때마다 부른다. */
  save?: (jobs: Job[]) => Promise<void> | void;
  request?: (url: string) => Promise<Response>;
  wait?: (ms: number) => Promise<unknown>;
}

class Refused extends Error {}

export async function collectJobs({
  previous, skipped = [], profile, sources, log, now = new Date(), until = Infinity, save, request = apiFetch, wait = sleep, score,
}: Options) {
  const collectedAt = now.toISOString();
  const keepFrom = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const alive = (job: Job) => job.deadline === null || job.deadline >= kstDate(now);

  // 마감이 지났거나 30일 넘은 것, 본문을 확인한 적 없는 것은 버린다.
  // 처음 본 날은 다시 읽어도 유지한다.
  const firstSeen = new Map(previous.map((job) => [job.id, job.collectedAt]));
  const skip = new Map(skipped.filter((item) => item.at >= keepFrom).map((item) => [item.id, item.at]));
  /** 지원할 수 없는 연차면 저장하지 않고 적어 둔다. */
  const drop = (job: Job) => {
    if (!tooSenior(job, profile)) return false;
    skip.set(job.id, collectedAt);
    return true;
  };
  const jobs = new Map(
    previous
      .filter((job) => job.requirement !== undefined && job.collectedAt >= keepFrom && alive(job) && !drop(job))
      .map((job) => [job.id, job]),
  );
  let judged = 0;
  let low = 0;
  /** AI 가 매긴 유사도가 낮으면 저장하지 않고 적어 둔다. 본문을 못 읽었거나 판단에 실패하면 남긴다. */
  async function judge(job: Job): Promise<Job | null> {
    if (!score || job.body !== "text") return job;
    const value = await score(job, bodyOf(job));
    if (value === null) return job;
    judged++;
    if (value >= MIN_SCORE) return { ...job, score: value };
    low++;
    skip.set(job.id, collectedAt);
    return null;
  }
  const current = () => dedupe([...jobs.values()].filter(alive));

  /** 요청 간격은 사이트마다 따로 지킨다. */
  function client() {
    let requests = 0;
    const get = async (url: string): Promise<string> => {
      if (requests++ > 0) await wait(Math.max(sources.delayMs, 2000));
      const response = await request(url);
      if (response.status === 403 || response.status === 429) {
        throw new Refused(`요청을 거절했어요 (${response.status}). 우회하지 않고 이 사이트는 건너뛰어요.`);
      }
      if (!response.ok) throw new Error(`응답 ${response.status}: ${url}`);
      return response.text();
    };
    /** 공고 한 건의 실패는 그 공고만 "확인 필요"로 남긴다. 거절은 사이트 전체를 멈춘다. */
    const tryGet = async (url: string): Promise<string | null> => {
      try {
        return await get(url);
      } catch (error) {
        if (error instanceof Refused) throw error;
        log(String(error));
        return null;
      }
    };
    return { get, tryGet };
  }

  async function collectNew(prefix: string, ids: string[], read: (id: string) => Promise<Job | null>) {
    if (ids.length === 0) throw new Error("목록에서 공고를 찾지 못했어요. 페이지 구조가 바뀌었는지 확인해 주세요.");
    const fresh = ids.filter((id) => !jobs.has(`${prefix}:${id}`) && !skip.has(`${prefix}:${id}`)).slice(0, sources.maxNewPerSite);
    let tried = 0;
    let added = 0;
    for (const id of fresh) {
      if (Date.now() >= until) break;
      tried++;
      const found = await read(id);
      const job = found && !drop(found) ? await judge(found) : null;
      if (job) {
        jobs.set(job.id, { ...job, collectedAt: firstSeen.get(job.id) ?? job.collectedAt });
        added++;
      }
    }
    const left = fresh.length - tried;
    return `목록 ${ids.length}건, 새로 읽음 ${added}/${tried}건${left ? `, 시간이 다 돼 ${left}건은 다음에` : ""}`;
  }

  const tasks: Record<string, () => Promise<string>> = {
    원티드: async () => {
      const { get, tryGet } = client();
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
      const { get, tryGet } = client();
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
      const { get, tryGet } = client();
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
      const { get } = client();
      const { categories, tag, perPage } = sources.inthiswork;
      const url = `https://inthiswork.com/wp-json/wp/v2/posts?categories=${categories.join(",")}&tags=${tag}&per_page=${perPage}`;
      const found = parseInthiswork(JSON.parse(await get(url)) as Post[], collectedAt, profile.roles, profile.skills);
      if (found.length === 0) throw new Error("읽은 공고가 없어요. 구조가 바뀌었는지 확인해 주세요.");
      for (const item of found) {
        if (skip.has(item.id) || drop(item)) continue;
        // 매번 다시 읽는 사이트라 이미 매긴 점수는 그대로 쓴다.
        const before = jobs.get(item.id)?.score;
        const job = before !== undefined ? { ...item, score: before } : Date.now() < until ? await judge(item) : item;
        if (job) jobs.set(job.id, { ...job, collectedAt: firstSeen.get(job.id) ?? collectedAt });
        else jobs.delete(item.id);
      }
      return `${found.length}건 읽음`;
    },
  };

  const failed: string[] = [];
  // 서로 다른 사이트라 동시에 읽는다. 저장은 순서대로 해서 겹쳐 쓰지 않는다.
  let saving: Promise<unknown> = Promise.resolve();
  await Promise.all(Object.entries(tasks).map(async ([name, task]) => {
    try {
      log(`${name}: ${await task()}`);
    } catch (error) {
      failed.push(name);
      log(`${name}: ${error instanceof Error ? error.message : error}`);
    }
    if (save) await (saving = saving.then(() => save(current())));
  }));

  if (judged) log(`AI 판단 ${judged}건 중 유사도 ${MIN_SCORE}% 미만 ${low}건은 저장하지 않았어요.`);
  const list = current();
  return { list, skipped: [...skip].map(([id, at]) => ({ id, at })), failed, total: Object.keys(tasks).length, newIds: new Set(list.filter((job) => !firstSeen.has(job.id)).map((job) => job.id)) };
}
