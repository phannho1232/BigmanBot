import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { createStorageCleanupHost, protectedRoutineThreadIds } from "./storage-auto-clean.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const STALE_AGY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEAD_AGY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function writeAged(path: string, content: string, mtimeMs: number): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  const at = new Date(mtimeMs);
  utimesSync(path, at, at);
  utimesSync(dirname(path), at, at);
}

describe("storage-auto-clean", () => {
  const dirs: string[] = [];
  const makeRoot = () => {
    const dir = mkdtempSync(join(tmpdir(), "omb-storage-auto-"));
    dirs.push(dir);
    return dir;
  };

  afterEach(() => {
    while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
  });

  it("protects active routine threads and the newest thread of sameConversation routines", () => {
    const kept = protectedRoutineThreadIds(
      [
        { id: "r-same", sameConversation: true, resultsThreadId: "t-results" },
        { id: "r-each" },
      ],
      [
        { routineId: "r-same", botId: "b1", status: "completed", threadId: "t-same-old", startedAt: 100 },
        { routineId: "r-same", botId: "b1", status: "completed", threadId: "t-same-latest", startedAt: 200 },
        { routineId: "r-each", botId: "b1", status: "completed", threadId: "t-each-done", startedAt: 300 },
        { routineId: "r-each", botId: "b1", status: "running", threadId: "t-each-running", startedAt: 400 },
      ],
    );
    expect(kept.has("t-results")).toBe(true);
    expect(kept.has("t-same-latest")).toBe(true);
    expect(kept.has("t-each-running")).toBe(true);
    expect(kept.has("t-same-old")).toBe(false);
    expect(kept.has("t-each-done")).toBe(false);
  });

  it("respects configurable AI history retention (including off), routine cleanup, and idle bot files cleanup", () => {
    const root = makeRoot();
    const dataDir = join(root, "data");
    const home = join(root, "home");

    const chromeCache = join(dataDir, "browser", "profiles", "p1", "Default", "Cache", "entry.bin");
    const agyAcp = join(dataDir, "providers", "antigravity", "acc1", "antigravity-acp");
    const staleBrain = join(agyAcp, "brain", STALE_AGY, "frame.png");
    const deadBrain = join(agyAcp, "brain", DEAD_AGY, "frame.png");
    const oauthToken = join(agyAcp, "antigravity-oauth-token");
    const oldRoutineDir = join(dataDir, "task-workspaces", "bot-1", "t-routine-old");
    const oldChatDir = join(dataDir, "task-workspaces", "bot-1", "t-chat-old");
    const oldDownload = join(dataDir, "browser", "downloads", "out.mp4");

    writeAged(chromeCache, "cache-bytes", NOW - DAY_MS);
    writeAged(staleBrain, "stale-brain-bytes", NOW - 5 * DAY_MS);
    writeAged(deadBrain, "dead-brain-bytes", NOW - 4 * DAY_MS);
    writeAged(oauthToken, "keep-token", NOW - 30 * DAY_MS);
    writeAged(join(oldRoutineDir, "video.mp4"), "routine-video-bytes", NOW - 20 * DAY_MS);
    writeAged(join(oldChatDir, "clip.mp4"), "chat-video-bytes", NOW - 20 * DAY_MS);
    writeAged(oldDownload, "dl-video-bytes", NOW - 20 * DAY_MS);

    let serverBusy = false;
    let enginesLive = false;
    let aiDays: number | null = null;
    let routineDays: number | null = null;
    let idleDays: number | null = null;

    const bots = [{
      id: "bot-1",
      threadId: "t-main",
      tasks: [
        { threadId: "t-main", updatedAt: NOW - DAY_MS, resumeCursors: {} as Record<string, unknown> },
        { threadId: "t-stale", updatedAt: NOW - 5 * DAY_MS, resumeCursors: { agy: STALE_AGY } as Record<string, unknown> },
        { threadId: "t-routine-old", routineRunId: "run-1", updatedAt: NOW - 20 * DAY_MS, resumeCursors: {} as Record<string, unknown> },
        { threadId: "t-chat-old", updatedAt: NOW - 20 * DAY_MS, resumeCursors: {} as Record<string, unknown> },
      ],
    }];

    const host = createStorageCleanupHost({
      dataDir,
      home,
      includeHomeCaches: false,
      bots: () => bots,
      knownThreadIds: () => new Set(["t-main", "t-stale", "t-routine-old", "t-chat-old"]),
      aiHistoryRetentionDays: () => aiDays,
      routineWorkspaceRetentionDays: () => routineDays,
      idleWorkspaceRetentionDays: () => idleDays,
      clearCursors: (_botId, threadId) => {
        const found = bots[0]!.tasks.find((t) => t.threadId === threadId);
        if (found) found.resumeCursors = {};
      },
      threadBusy: () => false,
      openDirectHandoff: () => false,
      busy: () => serverBusy,
      enginesLive: () => enginesLive,
      now: () => NOW,
      log: () => {},
    });

    // With AI history off (`null`), cache goes but AI sessions stay.
    host.cleanNow("auto");
    expect(existsSync(chromeCache)).toBe(false);
    expect(existsSync(staleBrain)).toBe(true);
    expect(existsSync(deadBrain)).toBe(true);

    // With AI history set to 3 days, 4-day and 5-day AI sessions go while OAuth token stays.
    aiDays = 3;
    host.cleanNow("auto");
    expect(existsSync(staleBrain)).toBe(false);
    expect(existsSync(deadBrain)).toBe(false);
    expect(existsSync(oauthToken)).toBe(true);
    expect(existsSync(oldRoutineDir)).toBe(true);
    expect(existsSync(oldChatDir)).toBe(true);

    // Routine cleanup removes only the old routine folder.
    routineDays = 14;
    host.cleanNow("auto");
    expect(existsSync(oldRoutineDir)).toBe(false);
    expect(existsSync(oldChatDir)).toBe(true);
    expect(existsSync(oldDownload)).toBe(true);

    // Idle bot-generated files cleanup removes the old idle chat folder and old browser download.
    idleDays = 14;
    host.cleanNow("auto");
    expect(existsSync(oldChatDir)).toBe(false);
    expect(existsSync(oldDownload)).toBe(false);
  });
});
