import { existsSync, lstatSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

import { ANTIGRAVITY_APP_DATA_DIR } from "../drivers/antigravity-profile-paths.ts";
import { plainlyUnder } from "../host/delete-leftovers.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
export const AUTO_AI_HISTORY_IDLE_MS = 7 * DAY_MS;
export const MANUAL_AI_HISTORY_IDLE_MS = DAY_MS;
export const STALE_CURSOR_IDLE_MS = 14 * DAY_MS;

const SESSION_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const SAFE_ID = /^[\w-]{1,128}$/;
const MAX_MEASURE_ENTRIES = 50_000;
const CODEX_DEPTH = 6;
const CACHE_DEPTH = 4;

// Antigravity ACP keeps per-session artifacts under `brain/<uuid>` and conversation state under `conversations/<uuid>.{db,meta,pb}`;
// sign-in tokens (`antigravity-oauth-token`, `acp_token.json`, `account-email.json`) sit beside them in `antigravity-acp/`.
const ANTIGRAVITY_SESSION_DIRS = ["brain", "conversations"] as const;
const ANTIGRAVITY_LOG_DIRS = ["log", "crashes"] as const;
const CLAUDE_SESSION_DIRS = ["file-history", "session-env", "todos", "debug"] as const;
const CODEX_OWNED_PROVIDERS = ["codex-own", "chatgpt-plan"] as const;
const CODEX_SESSION_DIRS = ["sessions", "archived_sessions"] as const;

type Cursors = Record<string, unknown> | undefined;
type Handed = Record<string, { session?: unknown } | undefined> | undefined;

export interface AiSessionTaskRecord {
  threadId: string;
  resumeCursors?: Cursors;
  handedMessages?: Handed;
  createdAt?: number;
  updatedAt?: number;
  askedAt?: number;
  archivedAt?: number;
  closedAt?: number;
  closedBy?: { at?: number } | { kind: string };
  unread?: boolean;
}

export interface AiSessionBotRecord {
  id: string;
  threadId?: string;
  resumeCursors?: Cursors;
  handedMessages?: Handed;
  tasks?: ReadonlyArray<AiSessionTaskRecord>;
}

export interface LiveAiReferences {
  sessionIds: Set<string>;
  sessionPaths: Set<string>;
}

export function taskLastActiveAt(
  task: Pick<AiSessionTaskRecord, "createdAt" | "updatedAt" | "askedAt" | "archivedAt" | "closedAt" | "closedBy">,
): number {
  const closed = task.closedAt ?? (task.closedBy && "at" in task.closedBy ? task.closedBy.at : undefined);
  return Math.max(task.updatedAt ?? 0, task.createdAt ?? 0, task.askedAt ?? 0, closed ?? 0, task.archivedAt ?? 0);
}

/** Collects every engine session id and Pi session path that any bot or conversation can still resume. */
export function collectLiveAiReferences(bots: ReadonlyArray<AiSessionBotRecord>): LiveAiReferences {
  const sessionIds = new Set<string>();
  const sessionPaths = new Set<string>();
  const record = (value: unknown) => {
    if (typeof value !== "string" || !value) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    sessionIds.add(trimmed.toLowerCase());
    const uuid = SESSION_ID.exec(trimmed)?.[0]?.toLowerCase();
    if (uuid) sessionIds.add(uuid);
    if (isAbsolute(trimmed)) sessionPaths.add(resolve(trimmed));
  };
  for (const bot of bots) {
    for (const cursor of Object.values(bot.resumeCursors ?? {})) record(cursor);
    for (const state of Object.values(bot.handedMessages ?? {})) record(state?.session);
    for (const task of bot.tasks ?? []) {
      for (const cursor of Object.values(task.resumeCursors ?? {})) record(cursor);
      for (const state of Object.values(task.handedMessages ?? {})) record(state?.session);
    }
  }
  return { sessionIds, sessionPaths };
}

export interface ExpireIdleCursorsOptions {
  bots: ReadonlyArray<AiSessionBotRecord>;
  busy: (botId: string, threadId: string) => boolean;
  openDirectHandoff: (threadId: string) => boolean;
  clearCursors: (botId: string, threadId: string) => void;
  staleMs?: number;
  now?: number;
  maxTasks?: number;
}

/** Clears saved engine resume cursors on idle, read, unhanded-off tasks untouched for at least `staleMs`. */
export function expireIdleResumeCursors(options: ExpireIdleCursorsOptions): number {
  const now = options.now ?? Date.now();
  const staleMs = options.staleMs ?? STALE_CURSOR_IDLE_MS;
  const maxTasks = options.maxTasks ?? 500;
  let expired = 0;
  for (const bot of options.bots) {
    for (const task of bot.tasks ?? []) {
      if (expired >= maxTasks) return expired;
      if (!task.resumeCursors || Object.keys(task.resumeCursors).length === 0) continue;
      if (task.unread === true || options.busy(bot.id, task.threadId) || options.openDirectHandoff(task.threadId)) continue;
      const lastActive = taskLastActiveAt(task);
      if (lastActive <= 0 || now - lastActive < staleMs) continue;
      options.clearCursors(bot.id, task.threadId);
      expired++;
    }
  }
  return expired;
}

function safeReaddir(dir: string): string[] {
  try { return readdirSync(dir); } catch { return []; }
}

function statNoFollow(path: string) {
  try { return lstatSync(path); } catch { return null; }
}

function isRealDirectory(path: string): boolean {
  return statNoFollow(path)?.isDirectory() === true;
}

function measureEntry(target: string): { bytes: number; newestMs: number; whole: boolean } {
  let bytes = 0;
  let newestMs = 0;
  let seen = 0;
  let whole = true;
  const walk = (at: string) => {
    if (++seen > MAX_MEASURE_ENTRIES) { whole = false; return; }
    const st = statNoFollow(at);
    if (!st) { whole = false; return; }
    if (st.isSymbolicLink()) return;
    newestMs = Math.max(newestMs, st.mtimeMs);
    if (st.isFile()) { bytes += st.size; return; }
    if (st.isDirectory()) for (const name of safeReaddir(at)) walk(join(at, name));
  };
  walk(target);
  return { bytes, newestMs, whole };
}

function removeMeasured(root: string, target: string, cutoffMs: number): { freedBytes: number; removedEntries: number } {
  if (!existsSync(target) || !plainlyUnder(root, target)) return { freedBytes: 0, removedEntries: 0 };
  const st = statNoFollow(target);
  if (!st || st.isSymbolicLink()) return { freedBytes: 0, removedEntries: 0 };
  const measured = measureEntry(target);
  if (!measured.whole || measured.newestMs > cutoffMs) return { freedBytes: 0, removedEntries: 0 };
  try {
    rmSync(target, { recursive: true, force: true });
    return { freedBytes: measured.bytes, removedEntries: 1 };
  } catch {
    return { freedBytes: 0, removedEntries: 0 };
  }
}

function tryRemoveEmptyDir(root: string, dir: string): void {
  if (!plainlyUnder(root, dir) || !isRealDirectory(dir)) return;
  if (safeReaddir(dir).length === 0) {
    try { rmdirSync(dir); } catch {}
  }
}

function sweepCodexRoot(
  codexRoot: string,
  liveSessionIds: ReadonlySet<string>,
  cutoffMs: number,
  add: (res: { freedBytes: number; removedEntries: number }) => void,
): void {
  const walkCodex = (dir: string, depth: number) => {
    if (depth > CODEX_DEPTH || !isRealDirectory(dir)) return;
    for (const name of safeReaddir(dir)) {
      const entry = join(dir, name);
      const st = statNoFollow(entry);
      if (!st || st.isSymbolicLink()) continue;
      if (st.isDirectory()) {
        walkCodex(entry, depth + 1);
        if (depth > 0) tryRemoveEmptyDir(codexRoot, entry);
        continue;
      }
      const uuid = SESSION_ID.exec(name)?.[0]?.toLowerCase();
      if (!uuid || liveSessionIds.has(uuid)) continue;
      add(removeMeasured(codexRoot, entry, cutoffMs));
    }
  };
  for (const sub of CODEX_SESSION_DIRS) walkCodex(join(codexRoot, sub), 0);
}

export interface CleanAiEngineHistoryOptions {
  dataDir: string;
  home: string;
  includeHomeEngines?: boolean;
  liveSessionIds: ReadonlySet<string>;
  liveSessionPaths: ReadonlySet<string>;
  idleMs?: number;
  homeFloorIdleMs?: number;
  now?: number;
}

/** Removes idle, unreferenced AI session files across Antigravity, Codex, Pi, and (on dedicated Linux servers) HOME engine dirs. */
export function cleanAiEngineHistory(options: CleanAiEngineHistoryOptions): { freedBytes: number; removedEntries: number } {
  const dataDir = resolve(options.dataDir);
  const now = options.now ?? Date.now();
  const idleMs = options.idleMs ?? AUTO_AI_HISTORY_IDLE_MS;
  const cutoffMs = now - idleMs;
  let freedBytes = 0;
  let removedEntries = 0;
  const add = (res: { freedBytes: number; removedEntries: number }) => {
    freedBytes += res.freedBytes;
    removedEntries += res.removedEntries;
  };

  const antigravityRoot = join(dataDir, "providers", "antigravity");
  if (isRealDirectory(antigravityRoot)) {
    for (const profile of safeReaddir(antigravityRoot)) {
      const acpRoot = join(antigravityRoot, profile, ANTIGRAVITY_APP_DATA_DIR);
      if (!isRealDirectory(acpRoot) || !plainlyUnder(dataDir, acpRoot)) continue;
      for (const folder of ANTIGRAVITY_SESSION_DIRS) {
        const dir = join(acpRoot, folder);
        if (!isRealDirectory(dir)) continue;
        for (const name of safeReaddir(dir)) {
          const uuid = SESSION_ID.exec(name)?.[0]?.toLowerCase();
          if (!uuid || options.liveSessionIds.has(uuid)) continue;
          add(removeMeasured(acpRoot, join(dir, name), cutoffMs));
        }
      }
      for (const folder of ANTIGRAVITY_LOG_DIRS) {
        const dir = join(acpRoot, folder);
        if (!isRealDirectory(dir)) continue;
        for (const name of safeReaddir(dir)) add(removeMeasured(acpRoot, join(dir, name), cutoffMs));
      }
    }
  }

  for (const provider of CODEX_OWNED_PROVIDERS) {
    const providerRoot = join(dataDir, "providers", provider);
    if (!isRealDirectory(providerRoot)) continue;
    for (const profile of safeReaddir(providerRoot)) {
      const codexRoot = join(providerRoot, profile, "codex");
      if (!isRealDirectory(codexRoot) || !plainlyUnder(dataDir, codexRoot)) continue;
      sweepCodexRoot(codexRoot, options.liveSessionIds, cutoffMs, add);
    }
  }

  const piRoot = join(dataDir, "pi-sessions");
  if (isRealDirectory(piRoot) && plainlyUnder(dataDir, piRoot)) {
    for (const audience of safeReaddir(piRoot)) {
      const audienceDir = join(piRoot, audience);
      if (!isRealDirectory(audienceDir)) continue;
      for (const bucket of safeReaddir(audienceDir)) {
        const bucketDir = join(audienceDir, bucket);
        if (!isRealDirectory(bucketDir)) continue;
        for (const file of safeReaddir(bucketDir)) {
          if (!file.endsWith(".jsonl")) continue;
          const filePath = resolve(bucketDir, file);
          if (options.liveSessionPaths.has(filePath)) continue;
          add(removeMeasured(piRoot, filePath, cutoffMs));
        }
        tryRemoveEmptyDir(piRoot, bucketDir);
      }
    }
  }

  if (options.includeHomeEngines) {
    const home = resolve(options.home);
    const homeCutoffMs = now - Math.max(idleMs, options.homeFloorIdleMs ?? AUTO_AI_HISTORY_IDLE_MS);

    const claudeHome = join(home, ".claude");
    if (isRealDirectory(claudeHome) && plainlyUnder(home, claudeHome)) {
      const projects = join(claudeHome, "projects");
      const projectDirs = isRealDirectory(projects) ? safeReaddir(projects).map((name) => join(projects, name)) : [];
      for (const dir of [...projectDirs, ...CLAUDE_SESSION_DIRS.map((name) => join(claudeHome, name))]) {
        if (!isRealDirectory(dir)) continue;
        for (const name of safeReaddir(dir)) {
          const uuid = SESSION_ID.exec(name)?.[0]?.toLowerCase();
          if (!uuid || options.liveSessionIds.has(uuid)) continue;
          add(removeMeasured(claudeHome, join(dir, name), homeCutoffMs));
        }
      }
    }

    const codexHome = join(home, ".codex");
    if (isRealDirectory(codexHome) && plainlyUnder(home, codexHome)) {
      sweepCodexRoot(codexHome, options.liveSessionIds, homeCutoffMs, add);
    }

    // Gemini CLI writes transient chat transcripts under `~/.gemini/tmp/<project-hash>/chats/*.json`; sign-in lives at `~/.gemini/oauth_creds.json`.
    const geminiTmp = join(home, ".gemini", "tmp");
    if (isRealDirectory(geminiTmp) && plainlyUnder(home, geminiTmp)) {
      for (const project of safeReaddir(geminiTmp)) {
        const chatsDir = join(geminiTmp, project, "chats");
        if (!isRealDirectory(chatsDir)) continue;
        for (const name of safeReaddir(chatsDir)) {
          if (!name.endsWith(".json")) continue;
          add(removeMeasured(geminiTmp, join(chatsDir, name), homeCutoffMs));
        }
      }
    }

    const claudeCache = join(home, ".cache", "claude-cli-nodejs");
    if (isRealDirectory(claudeCache) && plainlyUnder(home, claudeCache)) {
      const walkLogs = (dir: string, depth: number) => {
        if (depth > CACHE_DEPTH || !isRealDirectory(dir)) return;
        for (const name of safeReaddir(dir)) {
          const entry = join(dir, name);
          const st = statNoFollow(entry);
          if (!st || st.isSymbolicLink()) continue;
          if (st.isDirectory()) {
            walkLogs(entry, depth + 1);
            if (depth > 0) tryRemoveEmptyDir(claudeCache, entry);
          } else if (st.isFile()) {
            add(removeMeasured(claudeCache, entry, homeCutoffMs));
          }
        }
      };
      walkLogs(claudeCache, 0);
    }

    const openCodeLogs = join(home, ".local", "share", "opencode", "log");
    if (isRealDirectory(openCodeLogs) && plainlyUnder(home, openCodeLogs)) {
      for (const name of safeReaddir(openCodeLogs)) add(removeMeasured(openCodeLogs, join(openCodeLogs, name), homeCutoffMs));
    }
  }

  return { freedBytes, removedEntries };
}

export interface RoutineWorkspaceTaskRecord extends AiSessionTaskRecord {
  routineRunId?: string;
  pinned?: boolean;
}

export interface RoutineWorkspaceBotRecord {
  id: string;
  threadId?: string;
  tasks?: ReadonlyArray<RoutineWorkspaceTaskRecord>;
}

/** Removes working folders, tool results, and browser evidence of finished routine-created conversations older than `retentionDays` that no person wrote in. */
export function cleanOldRoutineWorkspaces(options: {
  dataDir: string;
  bots: ReadonlyArray<RoutineWorkspaceBotRecord>;
  retentionDays: number;
  busy: (botId: string, threadId: string) => boolean;
  openDirectHandoff: (threadId: string) => boolean;
  keptThreadIds?: ReadonlySet<string>;
  now?: number;
}): { freedBytes: number; removedEntries: number; cleanedThreads: number } {
  if (!Number.isInteger(options.retentionDays) || options.retentionDays < 1) {
    return { freedBytes: 0, removedEntries: 0, cleanedThreads: 0 };
  }
  const dataDir = resolve(options.dataDir);
  const now = options.now ?? Date.now();
  const minIdleMs = options.retentionDays * DAY_MS;
  let freedBytes = 0;
  let removedEntries = 0;
  let cleanedThreads = 0;
  const add = (res: { freedBytes: number; removedEntries: number }) => {
    freedBytes += res.freedBytes;
    removedEntries += res.removedEntries;
  };
  const removeTree = (root: string, target: string) => {
    if (!existsSync(target) || !plainlyUnder(root, target)) return { freedBytes: 0, removedEntries: 0 };
    const st = statNoFollow(target);
    if (!st || st.isSymbolicLink()) return { freedBytes: 0, removedEntries: 0 };
    const measured = measureEntry(target);
    try {
      rmSync(target, { recursive: true, force: true });
      return { freedBytes: measured.bytes, removedEntries: 1 };
    } catch {
      return { freedBytes: 0, removedEntries: 0 };
    }
  };

  for (const bot of options.bots) {
    if (!SAFE_ID.test(bot.id)) continue;
    for (const task of bot.tasks ?? []) {
      if (!SAFE_ID.test(task.threadId)) continue;
      if (!task.routineRunId || task.askedAt !== undefined) continue;
      if (task.threadId === bot.threadId || task.unread === true) continue;
      if (options.keptThreadIds?.has(task.threadId)) continue;
      if (options.busy(bot.id, task.threadId) || options.openDirectHandoff(task.threadId)) continue;
      const lastActive = taskLastActiveAt(task);
      if (lastActive <= 0 || now - lastActive < minIdleMs) continue;
      cleanedThreads++;
      add(removeTree(dataDir, join(dataDir, "task-workspaces", bot.id, task.threadId)));
      add(removeTree(dataDir, join(dataDir, "tool-results", task.threadId)));
      add(removeTree(dataDir, join(dataDir, "evidence", task.threadId)));
    }
  }
  return { freedBytes, removedEntries, cleanedThreads };
}

/** Removes working folders, tool results, browser evidence, and old browser downloads/screenshots for idle conversations past `retentionDays`. */
export function cleanIdleBotGeneratedFiles(options: {
  dataDir: string;
  bots: ReadonlyArray<RoutineWorkspaceBotRecord>;
  retentionDays: number;
  busy: (botId: string, threadId: string) => boolean;
  openDirectHandoff: (threadId: string) => boolean;
  keptThreadIds?: ReadonlySet<string>;
  now?: number;
}): { freedBytes: number; removedEntries: number; cleanedThreads: number } {
  if (!Number.isInteger(options.retentionDays) || options.retentionDays < 1) {
    return { freedBytes: 0, removedEntries: 0, cleanedThreads: 0 };
  }
  const dataDir = resolve(options.dataDir);
  const now = options.now ?? Date.now();
  const minIdleMs = options.retentionDays * DAY_MS;
  const cutoffMs = now - minIdleMs;
  let freedBytes = 0;
  let removedEntries = 0;
  let cleanedThreads = 0;
  const add = (res: { freedBytes: number; removedEntries: number }) => {
    freedBytes += res.freedBytes;
    removedEntries += res.removedEntries;
  };

  for (const bot of options.bots) {
    if (!SAFE_ID.test(bot.id)) continue;
    for (const task of bot.tasks ?? []) {
      if (!SAFE_ID.test(task.threadId)) continue;
      if (task.threadId === bot.threadId || task.pinned === true || task.unread === true) continue;
      if (options.keptThreadIds?.has(task.threadId)) continue;
      if (options.busy(bot.id, task.threadId) || options.openDirectHandoff(task.threadId)) continue;
      const lastActive = taskLastActiveAt(task);
      if (lastActive <= 0 || now - lastActive < minIdleMs) continue;
      const before = removedEntries;
      add(removeMeasured(dataDir, join(dataDir, "task-workspaces", bot.id, task.threadId), cutoffMs));
      add(removeMeasured(dataDir, join(dataDir, "tool-results", task.threadId), cutoffMs));
      add(removeMeasured(dataDir, join(dataDir, "evidence", task.threadId), cutoffMs));
      if (removedEntries > before) cleanedThreads++;
    }
  }

  for (const folder of ["downloads", "screenshots"] as const) {
    const dir = join(dataDir, "browser", folder);
    if (!isRealDirectory(dir) || !plainlyUnder(dataDir, dir)) continue;
    for (const name of safeReaddir(dir)) {
      add(removeMeasured(dir, join(dir, name), cutoffMs));
    }
  }

  return { freedBytes, removedEntries, cleanedThreads };
}
