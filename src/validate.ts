import { readFileSync } from "node:fs";
import Ajv from "ajv";
import addFormats from "ajv-formats";

export type SchemaName = "profile" | "jobs" | "matches" | "feedback" | "applications" | "skipped";

const ajv = new Ajv({ allErrors: true });
addFormats(ajv);

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

/** 문제가 없으면 빈 배열, 있으면 "위치 이유" 목록 */
export function validate(name: SchemaName, data: unknown): string[] {
  const check = ajv.getSchema(name) ?? ajv.addSchema(read(`../schemas/${name}.schema.json`) as object, name).getSchema(name)!;
  if (check(data)) return [];
  return (check.errors ?? []).map((e) => `${e.instancePath || "/"} ${e.message}`);
}
