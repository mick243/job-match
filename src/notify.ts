// 수집이 끝난 뒤 Windows 알림을 띄운다. 알릴 것이 없으면 아무것도 하지 않는다.
import { execFile } from "node:child_process";
import type { Application } from "./applications.ts";
import { kstDate } from "./text.ts";
import type { Job, Match } from "./types.ts";

export function buildMessage(jobs: Job[], matches: Match[], applications: Application[], newIds: Set<string>, now: Date): string | null {
  const tomorrow = kstDate(new Date(now.getTime() + 86_400_000));
  const dueSoon = (deadline: string | null) => deadline !== null && deadline >= kstDate(now) && deadline <= tomorrow;
  const listed = new Set(matches.map((match) => match.jobId));
  const fresh = matches.filter((match) => match.group === "fit" && newIds.has(match.jobId)).length;
  const closing = jobs.filter((job) => listed.has(job.id) && dueSoon(job.deadline)).length;
  const planned = applications.filter((item) => item.status === "planned" && dueSoon(item.deadline)).length;
  const lines = [
    fresh > 0 ? `새로 맞는 공고 ${fresh}건` : "",
    closing > 0 ? `내일까지 마감 ${closing}건` : "",
    planned > 0 ? `지원 예정 중 마감 임박 ${planned}건` : "",
  ].filter(Boolean);
  return lines.length > 0 ? lines.join(" · ") : null;
}

// 글자는 환경 변수로만 넘겨 명령으로 해석되지 않게 한다.
const TOAST = `
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType = WindowsRuntime]
$text = [System.Security.SecurityElement]::Escape($env:JOB_MATCH_MESSAGE)
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml("<toast><visual><binding template='ToastGeneric'><text>job-match</text><text>$text</text></binding></visual></toast>")
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
`;

export function notify(message: string): Promise<void> {
  return new Promise((done, fail) =>
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", TOAST],
      { env: { ...process.env, JOB_MATCH_MESSAGE: message }, windowsHide: true, timeout: 30_000 },
      (error) => (error ? fail(error) : done())),
  );
}
