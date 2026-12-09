import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { cleanWorkspaceStorage } from "./storage-clean.ts";

describe("cleanWorkspaceStorage", () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const dir of roots.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("empties dataDir/tmp and dataDir/.tmp without removing the directories themselves", () => {
    const root = mkdtempSync(join(tmpdir(), "omb-storage-clean-"));
    roots.push(root);
    const dataDir = join(root, "data");
    const tmp = join(dataDir, "tmp");
    const dotTmp = join(dataDir, ".tmp");
    const browserUploads = join(dataDir, "browser-uploads");
    mkdirSync(join(tmp, "nested"), { recursive: true });
    mkdirSync(dotTmp, { recursive: true });
    mkdirSync(browserUploads, { recursive: true });
    writeFileSync(join(tmp, "a.bin"), "hello");
    writeFileSync(join(tmp, "nested", "b.bin"), "world");
    writeFileSync(join(dotTmp, "c.bin"), "temp");
    writeFileSync(join(browserUploads, "u.bin"), "upload");

    const result = cleanWorkspaceStorage({
      dataDir,
      home: join(root, "home"),
      includeHomeCaches: false,
      busy: () => false,
      knownBotIds: new Set(),
      knownThreadIds: new Set(),
    });

    expect(result.ok).toBe(true);
    expect(result.freedBytes).toBeGreaterThan(0);
    expect(existsSync(tmp)).toBe(true);
    expect(existsSync(dotTmp)).toBe(true);
    expect(existsSync(join(tmp, "a.bin"))).toBe(false);
    expect(existsSync(join(tmp, "nested"))).toBe(false);
    expect(existsSync(join(dotTmp, "c.bin"))).toBe(false);
    expect(existsSync(browserUploads)).toBe(false);
  });
});
