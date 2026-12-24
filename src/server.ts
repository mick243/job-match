// 화면과 기록 요청을 처리한다. 내 PC에서는 127.0.0.1 만, 배포하면 비밀번호를 요구한다.
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderCalendar, toMonth } from "./calendar.ts";
import { STATUSES, withApplication, type Application, type Status } from "./applications.ts";
import { withFeedback, type Feedback } from "./feedback.ts";
import { renderPage, SCRIPT, toView, viewQuery } from "./page.ts";
import { fileStore, remoteStore, type Store } from "./store.ts";
import type { Job, Profile } from "./types.ts";

const SCRIPT_HASH = createHash("sha256").update(SCRIPT).digest("base64");

export interface Options {
  store: Store;
  profile: () => Profile;
  /** 있으면 배포 모드: 이 비밀번호를 가진 사람만 본다. */
  password?: string;
}

async function readForm(req: IncomingMessage & { body?: unknown }): Promise<URLSearchParams> {
  // Vercel 은 본문을 미리 읽어 req.body 에 둔다.
  if (req.body !== undefined) {
    return new URLSearchParams(typeof req.body === "string" ? req.body : (req.body as Record<string, string>));
  }
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw new Error("요청이 너무 큼");
  }
  return new URLSearchParams(body);
}

/** 사용자 이름은 보지 않고 비밀번호만 비교한다. */
function passwordMatches(header: string | undefined, password: string): boolean {
  const decoded = Buffer.from(header?.replace(/^Basic /, "") ?? "", "base64").toString("utf8");
  const given = Buffer.from(decoded.slice(decoded.indexOf(":") + 1));
  const expected = Buffer.from(password);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function createHandler({ store, profile, password }: Options) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const reply = (status: number, body: string, type = "text/plain", headers: Record<string, string> = {}) => {
      res.writeHead(status, {
        "content-type": `${type}; charset=utf-8`,
        "content-security-policy": `default-src 'none'; img-src https:; style-src 'unsafe-inline'; script-src 'sha256-${SCRIPT_HASH}'; form-action 'self'`,
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow",
        ...headers,
      });
      res.end(body);
    };
    try {
      const host = req.headers.host ?? "";
      if (password === undefined) {
        // 다른 웹 페이지가 이 서버를 몰래 부르지 못하게 주소를 확인한다.
        const port = req.socket.localPort;
        if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return reply(403, "forbidden");
      } else if (!passwordMatches(req.headers.authorization, password)) {
        return reply(401, "비밀번호가 필요해요", "text/plain", { "www-authenticate": 'Basic realm="job-match", charset="UTF-8"' });
      }
      const origin = req.headers.origin;
      const url = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "GET" && url.pathname === "/calendar") {
        const [jobs, feedback, applications] = await Promise.all([
          store.read<Job>("jobs"), store.read<Feedback>("feedback"), store.read<Application>("applications"),
        ]);
        const now = new Date();
        return reply(200, renderCalendar({ jobs, feedback, applications }, profile(), now, toMonth(url.searchParams.get("month"), now)), "text/html");
      }
      if (req.method === "GET" && url.pathname === "/") {
        const [jobs, feedback, applications] = await Promise.all([
          store.read<Job>("jobs"), store.read<Feedback>("feedback"), store.read<Application>("applications"),
        ]);
        return reply(200, renderPage({ jobs, feedback, applications }, profile(), new Date(), toView(url.searchParams)), "text/html");
      }
      if (req.method === "POST" && (url.pathname === "/feedback" || url.pathname === "/application")) {
        const own = password === undefined ? `http://${host}` : `https://${host}`;
        // 배포 모드는 브라우저가 비밀번호를 자동으로 붙이므로 출처가 없으면 거절한다.
        if (origin !== own && (origin !== undefined || password !== undefined)) return reply(403, "forbidden");
        const form = await readForm(req);
        const jobId = form.get("jobId") ?? "";
        const job = (await store.read<Job>("jobs")).find((item) => item.id === jobId);
        const at = new Date().toISOString();
        if (url.pathname === "/feedback") {
          const verdict = form.get("verdict");
          if (verdict !== "fit" || !job) return reply(400, "bad request");
          await store.write("feedback", withFeedback(await store.read<Feedback>("feedback"), { jobId, verdict, at }));
        } else {
          const status = form.get("status") ?? "";
          const list = await store.read<Application>("applications");
          // 목록에서 사라진 공고도 이미 기록이 있으면 상태를 바꿀 수 있다.
          const known = job ?? list.find((item) => item.jobId === jobId);
          if (!known || (status !== "" && !Object.hasOwn(STATUSES, status))) return reply(400, "bad request");
          const { title, company, url: link, deadline } = known;
          const entry = status === "" ? null : { jobId, status: status as Status, at, title, company, url: link, deadline };
          await store.write("applications", withApplication(list, jobId, entry));
        }
        // 돌아갈 주소는 값만 읽어 다시 만든다.
        res.writeHead(303, { location: `/${viewQuery(toView(new URLSearchParams(form.get("back") ?? "")))}` });
        return res.end();
      }
      return reply(404, "not found");
    } catch (error) {
      console.error(error);
      return reply(500, "error");
    }
  };
}

const readProfile = (file: string) => (): Profile => JSON.parse(readFileSync(file, "utf8"));

export function createApp(dataDir: string, profileFile: string, store: Store = fileStore(dataDir)): Server {
  return createServer(createHandler({ store, profile: readProfile(profileFile) }));
}

/** 배포용. 비밀번호와 저장소가 없으면 아무것도 보여 주지 않는다. */
export function createDeployed(env: NodeJS.ProcessEnv = process.env) {
  const store = remoteStore(env);
  const password = env.APP_PASSWORD ?? "";
  if (!store || password.length < 8) {
    return async (_req: IncomingMessage, res: ServerResponse) => {
      res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
      res.end("설정이 필요해요: APP_PASSWORD(8자 이상)와 Redis 환경 변수를 넣어 주세요.");
    };
  }
  const profileFile = fileURLToPath(new URL("../config/profile.json", import.meta.url));
  return createHandler({ store, password, profile: readProfile(profileFile) });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const store = remoteStore() ?? fileStore(join(root, "data"));
  createApp(join(root, "data"), join(root, "config/profile.json"), store).listen(4173, "127.0.0.1", () =>
    console.log("http://localhost:4173"),
  );
}
