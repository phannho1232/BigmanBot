import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { writeFileAtomic } from "./atomic.ts";
import { decryptBrowserState, encryptBrowserState } from "./browser-sites.ts";

function keyFor(file: string, create: boolean): string {
  const path = file + ".key";
  if (create && !existsSync(path)) {
    writeFileSync(path, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600, flush: true });
  }
  const key = readFileSync(path, "utf8");
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("Invalid integration key");
  return key;
}

export function writeIntegration(file: string, value: object): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const sealed = encryptBrowserState(JSON.stringify(value), keyFor(file, true)).toString("base64");
  writeFileAtomic(file, JSON.stringify({ sealed }), { mode: 0o600 });
}

export function readIntegration<T extends object>(file: string): Partial<T> {
  if (!existsSync(file)) return {};
  try {
    const disk = JSON.parse(readFileSync(file, "utf8"));
    const encrypted = Object.hasOwn(disk, "sealed");
    const data = encrypted
      ? JSON.parse(decryptBrowserState(Buffer.from(disk.sealed, "base64"), keyFor(file, false)))
      : disk;
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    if (!encrypted) writeIntegration(file, data);
    return data;
  } catch {
    throw new Error("Không thể đọc cấu hình tích hợp. Hãy kiểm tra tệp cấu hình và khóa mã hóa.");
  }
}

export async function providerJson(response: Response, secret: string) {
  try {
    return JSON.parse(await response.text(), (_, value) =>
      typeof value === "string" ? value.replaceAll(secret, "[redacted]") : value);
  } catch {
    return null;
  }
}
