// PC 에서 직접 수집하는 명령. 배포 저장소가 설정돼 있으면 거기 있는 공고에 이어서 모아 올린다.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createScorer } from "./ai.ts";
import type { Application } from "./applications.ts";
import { collectJobs, type Sources } from "./collector.ts";
import { matchJobs } from "./judge.ts";
import { buildMessage, notify } from "./notify.ts";
import { fileStore, remoteStore } from "./store.ts";
import type { Job, Profile, Skipped } from "./types.ts";
import { validate } from "./validate.ts";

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

const profile = load<Profile>("../config/profile.json");
check("profile", profile);
const now = new Date();
const remote = remoteStore();

log("수집 시작");
// 배포 저장소의 공고가 더 새로울 수 있어 먼저 읽는다. 읽지 못하면 덮어쓰지 않도록 여기서 멈춘다.
let previous = remote ? await remote.read<Job>("jobs") : [];
if (previous.length === 0 && existsSync(path("../data/jobs.json"))) previous = load<Job[]>("../data/jobs.json");

const skippedStore = remote ?? fileStore(path("../data/"));
const { list, skipped, failed, newIds } = await collectJobs({
  previous,
  skipped: await skippedStore.read<Skipped>("skipped"),
  profile,
  sources: load<Sources>("../config/sources.json"),
  log,
  now,
  score: createScorer(process.env.ANTHROPIC_API_KEY, profile, log),
  // 사이트 하나가 끝날 때마다 저장해 중간에 꺼져도 읽은 것은 남긴다.
  save: (jobs) => {
    check("jobs", jobs);
    save("../data/jobs.json", jobs);
  },
});
if (failed.length) process.exitCode = 1;

await skippedStore.write("skipped", skipped);
const matches = matchJobs(list, profile, now);
check("matches", matches);
save("../data/matches.json", matches);
const count = (group: string) => matches.filter((match) => match.group === group).length;
log(`저장 ${list.length}건 · 맞음 ${count("fit")} · 본문 이미지 ${count("image")} · 확인 필요 ${count("check")}`);

// 배포한 화면이 있으면 공고를 올리고, 지원 기록도 그쪽에서 읽는다.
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
