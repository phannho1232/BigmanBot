import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  AUTO_AI_HISTORY_IDLE_MS,
  MANUAL_AI_HISTORY_IDLE_MS,
  STALE_CURSOR_IDLE_MS,
  cleanAiEngineHistory,
  cleanIdleBotGeneratedFiles,
  cleanOldRoutineWorkspaces,
  collectLiveAiReferences,
  expireIdleResumeCursors,
} from "./ai-history-clean.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

const LIVE_UUID = "11111111-1111-4111-8111-111111111111";
const STALE_UUID = "22222222-2222-4222-8222-222222222222";
const DEAD_UUID = "33333333-3333-4333-8333-333333333333";
const FRESH_DEAD_UUID = "44444444-4444-4444-8444-444444444444";

function writeAged(path: string, content: string, mtimeMs: number): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  const at = new Date(mtimeMs);
  utimesSync(path, at, at);
  utimesSync(dirname(path), at, at);
}

describe("ai-history-clean", () => {
  const dirs: string[] = [];
  const makeRoot = () => {
    const dir = mkdtempSync(join(tmpdir(), "omb-ai-clean-"));
    dirs.push(dir);
    return dir;
  };

  afterEach(() => {
    while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
  });

  it("expires idle task resume cursors while keeping active, recent, unread, and busy ones", () => {
    const cleared: Array<[string, string]> = [];
    const bots = [{
      id: "bot-1",
      threadId: "t-recent",
      tasks: [
        { threadId: "t-recent", resumeCursors: { agy: LIVE_UUID }, updatedAt: NOW - 2 * DAY_MS },
        { threadId: "t-stale", resumeCursors: { agy: STALE_UUID }, updatedAt: NOW - STALE_CURSOR_IDLE_MS - 1_000 },
        { threadId: "t-unread", resumeCursors: { agy: "55555555-5555-4555-8555-555555555555" }, updatedAt: NOW - 30 * DAY_MS, unread: true },
        { threadId: "t-busy", resumeCursors: { agy: "66666666-6666-4666-8666-666666666666" }, updatedAt: NOW - 30 * DAY_MS },
      ],
    }];

    const count = expireIdleResumeCursors({
      bots,
      now: NOW,
      busy: (_botId, threadId) => threadId === "t-busy",
      openDirectHandoff: () => false,
      clearCursors: (botId, threadId) => cleared.push([botId, threadId]),
    });

    expect(count).toBe(1);
    expect(cleared).toEqual([["bot-1", "t-stale"]]);
  });

  it("cleans unreferenced old Antigravity, Codex, Pi, and home engine logs while preserving auth tokens and live sessions", () => {
    const root = makeRoot();
    const dataDir = join(root, "data");
    const home = join(root, "home");
    const oldAt = NOW - 10 * DAY_MS;
    const recentAt = NOW - 2 * 60 * 60 * 1000;

    const agyAcp = join(dataDir, "providers", "antigravity", "profile-a", "antigravity-acp");
    writeAged(join(agyAcp, "antigravity-oauth-token"), "secret-token", oldAt);
    writeAged(join(agyAcp, "acp_token.json"), "{}", oldAt);
    writeAged(join(agyAcp, "account-email.json"), '{"email":"u@example.com"}', oldAt);
    writeAged(join(agyAcp, "brain", LIVE_UUID, "shot.png"), "live-brain", oldAt);
    writeAged(join(agyAcp, "conversations", `${LIVE_UUID}.db`), "live-conv", oldAt);
    writeAged(join(agyAcp, "brain", DEAD_UUID, "shot.png"), "dead-brain-payload", oldAt);
    writeAged(join(agyAcp, "conversations", `${DEAD_UUID}.db`), "dead-conv-db", oldAt);
    writeAged(join(agyAcp, "conversations", `${DEAD_UUID}.meta`), "dead-meta", oldAt);
    writeAged(join(agyAcp, "brain", FRESH_DEAD_UUID, "shot.png"), "fresh-subagent", recentAt);
    writeAged(join(agyAcp, "log", "old.log"), "old-log", oldAt);

    const codexSessions = join(dataDir, "providers", "codex-own", "p1", "codex");
    writeAged(join(codexSessions, "auth.json"), '{"token":"keep"}', oldAt);
    writeAged(join(codexSessions, "sessions", "2026", "11", "01", `rollout-1-${DEAD_UUID}.jsonl`), "dead-codex", oldAt);
    writeAged(join(codexSessions, "sessions", "2026", "11", "01", `rollout-2-${LIVE_UUID}.jsonl`), "live-codex", oldAt);

    const livePiFile = resolve(dataDir, "pi-sessions", "local", "b1", "live.jsonl");
    const deadPiFile = resolve(dataDir, "pi-sessions", "local", "b2", "dead.jsonl");
    writeAged(livePiFile, "live-pi", oldAt);
    writeAged(deadPiFile, "dead-pi", oldAt);

    writeAged(join(home, ".gemini", "oauth_creds.json"), "keep-creds", oldAt);
    writeAged(join(home, ".gemini", "tmp", "proj1", "chats", "chat-1.json"), "old-gemini-chat", oldAt);
    writeAged(join(home, ".cache", "claude-cli-nodejs", "mcp.log"), "old-claude-log", oldAt);

    const refs = collectLiveAiReferences([{
      id: "bot-1",
      tasks: [{ threadId: "t1", resumeCursors: { agy: LIVE_UUID, pi: livePiFile } }],
    }]);

    const res = cleanAiEngineHistory({
      dataDir,
      home,
      includeHomeEngines: true,
      liveSessionIds: refs.sessionIds,
      liveSessionPaths: refs.sessionPaths,
      idleMs: MANUAL_AI_HISTORY_IDLE_MS,
      now: NOW,
    });

    expect(res.removedEntries).toBeGreaterThanOrEqual(7);
    expect(res.freedBytes).toBeGreaterThan(0);

    expect(existsSync(join(agyAcp, "antigravity-oauth-token"))).toBe(true);
    expect(existsSync(join(agyAcp, "acp_token.json"))).toBe(true);
    expect(existsSync(join(agyAcp, "account-email.json"))).toBe(true);
    expect(existsSync(join(agyAcp, "brain", LIVE_UUID))).toBe(true);
    expect(existsSync(join(agyAcp, "conversations", `${LIVE_UUID}.db`))).toBe(true);
    expect(existsSync(join(agyAcp, "brain", FRESH_DEAD_UUID))).toBe(true);
    expect(existsSync(join(agyAcp, "brain", DEAD_UUID))).toBe(false);
    expect(existsSync(join(agyAcp, "conversations", `${DEAD_UUID}.db`))).toBe(false);
    expect(existsSync(join(agyAcp, "conversations", `${DEAD_UUID}.meta`))).toBe(false);
    expect(existsSync(join(agyAcp, "log", "old.log"))).toBe(false);

    expect(existsSync(join(codexSessions, "auth.json"))).toBe(true);
    expect(existsSync(join(codexSessions, "sessions", "2026", "11", "01", `rollout-2-${LIVE_UUID}.jsonl`))).toBe(true);
    expect(existsSync(join(codexSessions, "sessions", "2026", "11", "01", `rollout-1-${DEAD_UUID}.jsonl`))).toBe(false);

    expect(existsSync(livePiFile)).toBe(true);
    expect(existsSync(deadPiFile)).toBe(false);

    expect(existsSync(join(home, ".gemini", "oauth_creds.json"))).toBe(true);
    expect(existsSync(join(home, ".gemini", "tmp", "proj1", "chats", "chat-1.json"))).toBe(false);
    expect(existsSync(join(home, ".cache", "claude-cli-nodejs", "mcp.log"))).toBe(false);
  });

  it("keeps dead sessions younger than the configured threshold during automatic sweeps", () => {
    const root = makeRoot();
    const dataDir = join(root, "data");
    const home = join(root, "home");
    const agyAcp = join(dataDir, "providers", "antigravity", "p", "antigravity-acp");
    writeAged(join(agyAcp, "brain", DEAD_UUID, "a.txt"), "three-days-old", NOW - 3 * DAY_MS);

    const res = cleanAiEngineHistory({
      dataDir,
      home,
      liveSessionIds: new Set(),
      liveSessionPaths: new Set(),
      idleMs: AUTO_AI_HISTORY_IDLE_MS,
      now: NOW,
    });

    expect(res.removedEntries).toBe(0);
    expect(existsSync(join(agyAcp, "brain", DEAD_UUID))).toBe(true);
  });

  it("cleans old routine task-workspaces, tool-results, and browser evidence while sparing human threads and bot workspaces", () => {
    const root = makeRoot();
    const dataDir = join(root, "data");
    const oldAt = NOW - 20 * DAY_MS;

    const oldRoutineWorkspace = join(dataDir, "task-workspaces", "bot-1", "t-routine-old");
    const humanAskedRoutineWorkspace = join(dataDir, "task-workspaces", "bot-1", "t-routine-asked");
    const normalChatWorkspace = join(dataDir, "task-workspaces", "bot-1", "t-normal");
    const botStandingWorkspace = join(dataDir, "workspaces", "bot-1");

    writeAged(join(oldRoutineWorkspace, "tap2_work", "clip.mp4"), "video-bytes", oldAt);
    writeAged(join(dataDir, "tool-results", "t-routine-old", "out.json"), "tool-out", oldAt);
    writeAged(join(dataDir, "evidence", "t-routine-old", "step-1.png"), "shot-bytes", oldAt);
    writeAged(join(humanAskedRoutineWorkspace, "keep.mp4"), "keep-human", oldAt);
    writeAged(join(normalChatWorkspace, "keep.txt"), "keep-normal", oldAt);
    writeAged(join(botStandingWorkspace, "SOUL.md"), "keep-bot-home", oldAt);

    const res = cleanOldRoutineWorkspaces({
      dataDir,
      retentionDays: 14,
      now: NOW,
      bots: [{
        id: "bot-1",
        threadId: "t-normal",
        tasks: [
          { threadId: "t-routine-old", routineRunId: "run-1", updatedAt: oldAt },
          { threadId: "t-routine-asked", routineRunId: "run-2", askedAt: oldAt, updatedAt: oldAt },
          { threadId: "t-normal", updatedAt: oldAt },
        ],
      }],
      busy: () => false,
      openDirectHandoff: () => false,
    });

    expect(res.cleanedThreads).toBe(1);
    expect(res.removedEntries).toBe(3);
    expect(existsSync(oldRoutineWorkspace)).toBe(false);
    expect(existsSync(join(dataDir, "tool-results", "t-routine-old"))).toBe(false);
    expect(existsSync(join(dataDir, "evidence", "t-routine-old"))).toBe(false);
    expect(existsSync(humanAskedRoutineWorkspace)).toBe(true);
    expect(existsSync(normalChatWorkspace)).toBe(true);
    expect(existsSync(botStandingWorkspace)).toBe(true);
  });

  it("cleans old generated bot files and browser downloads/screenshots in idle threads while sparing pinned, selected, and recent threads", () => {
    const root = makeRoot();
    const dataDir = join(root, "data");
    const oldAt = NOW - 15 * DAY_MS;
    const recentAt = NOW - 2 * DAY_MS;

    const idleChatDir = join(dataDir, "task-workspaces", "bot-1", "t-idle");
    const pinnedChatDir = join(dataDir, "task-workspaces", "bot-1", "t-pinned");
    const selectedChatDir = join(dataDir, "task-workspaces", "bot-1", "t-selected");
    const botHomeDir = join(dataDir, "workspaces", "bot-1");
    const oldDownload = join(dataDir, "browser", "downloads", "render-old.mp4");
    const recentDownload = join(dataDir, "browser", "downloads", "render-new.mp4");
    const oldScreenshot = join(dataDir, "browser", "screenshots", "step-old.png");

    writeAged(join(idleChatDir, "video.mp4"), "idle-video", oldAt);
    writeAged(join(pinnedChatDir, "keep.mp4"), "pinned-video", oldAt);
    writeAged(join(selectedChatDir, "keep.mp4"), "selected-video", oldAt);
    writeAged(join(botHomeDir, "SOUL.md"), "bot-home", oldAt);
    writeAged(oldDownload, "old-dl", oldAt);
    writeAged(recentDownload, "new-dl", recentAt);
    writeAged(oldScreenshot, "old-shot", oldAt);

    const res = cleanIdleBotGeneratedFiles({
      dataDir,
      retentionDays: 10,
      now: NOW,
      bots: [{
        id: "bot-1",
        threadId: "t-selected",
        tasks: [
          { threadId: "t-idle", updatedAt: oldAt },
          { threadId: "t-pinned", pinned: true, updatedAt: oldAt },
          { threadId: "t-selected", updatedAt: oldAt },
        ],
      }],
      busy: () => false,
      openDirectHandoff: () => false,
    });

    expect(res.cleanedThreads).toBe(1);
    expect(existsSync(idleChatDir)).toBe(false);
    expect(existsSync(oldDownload)).toBe(false);
    expect(existsSync(oldScreenshot)).toBe(false);
    expect(existsSync(recentDownload)).toBe(true);
    expect(existsSync(pinnedChatDir)).toBe(true);
    expect(existsSync(selectedChatDir)).toBe(true);
    expect(existsSync(botHomeDir)).toBe(true);
  });
});
