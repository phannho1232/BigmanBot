import { join } from "node:path";

import {
  MANUAL_AI_HISTORY_IDLE_MS,
  cleanAiEngineHistory,
  cleanIdleBotGeneratedFiles,
  cleanOldRoutineWorkspaces,
  collectLiveAiReferences,
  expireIdleResumeCursors,
  type RoutineWorkspaceBotRecord,
} from "../perf/ai-history-clean.ts";
import { cleanWorkspaceStorage, type CleanStorageResult } from "../perf/storage-clean.ts";
import { PASS_EVERY_MS, schedulePasses } from "./engine-session-sweep.ts";

export const STORAGE_AUTO_CLEAN_STAMP = join("cache", "storage-auto-clean.json");

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE_RUN_STATUSES = new Set(["queued", "running", "waiting"]);

export interface RoutineSummaryForClean {
  id: string;
  sameConversation?: boolean;
  resultsThreadId?: string;
}

export interface RoutineRunSummaryForClean {
  routineId: string;
  botId: string;
  status: string;
  sameConversation?: boolean;
  threadId?: string;
  resultsThreadId?: string;
  createdAt?: number;
  startedAt?: number;
}

/** Threads an active run uses or a `sameConversation` automation will continue on its next occurrence. */
export function protectedRoutineThreadIds(
  routines: ReadonlyArray<RoutineSummaryForClean>,
  runs: ReadonlyArray<RoutineRunSummaryForClean>,
): Set<string> {
  const kept = new Set<string>();
  const sameConvRoutineIds = new Set<string>();
  for (const routine of routines) {
    if (routine.resultsThreadId) kept.add(routine.resultsThreadId);
    if (routine.sameConversation) sameConvRoutineIds.add(routine.id);
  }
  const latestSameConv = new Map<string, { at: number; threadId: string }>();
  for (const run of runs) {
    if (run.resultsThreadId) kept.add(run.resultsThreadId);
    if (ACTIVE_RUN_STATUSES.has(run.status) && run.threadId) kept.add(run.threadId);
    if (run.threadId && (run.sameConversation || sameConvRoutineIds.has(run.routineId))) {
      const key = `${run.routineId}\0${run.botId}`;
      const at = run.startedAt ?? run.createdAt ?? 0;
      const prev = latestSameConv.get(key);
      if (!prev || at >= prev.at) latestSameConv.set(key, { at, threadId: run.threadId });
    }
  }
  for (const { threadId } of latestSameConv.values()) kept.add(threadId);
  return kept;
}

export interface StorageCleanupHostDeps {
  dataDir: string;
  home: string;
  includeHomeCaches: boolean;
  bots(): ReadonlyArray<RoutineWorkspaceBotRecord>;
  knownThreadIds(): Set<string>;
  protectedRoutineThreads?(): ReadonlySet<string>;
  aiHistoryRetentionDays?(): number | null;
  routineWorkspaceRetentionDays(): number | null;
  idleWorkspaceRetentionDays?(): number | null;
  clearCursors(botId: string, threadId: string): void;
  threadBusy(botId: string, threadId: string): boolean;
  openDirectHandoff(threadId: string): boolean;
  busy(): boolean;
  enginesLive?(): boolean;
  onCleaned?(): void;
  now?(): number;
  log?(line: string): void;
}

const formatMib = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export function createStorageCleanupHost(deps: StorageCleanupHostDeps) {
  const log = deps.log ?? ((line: string) => console.log(line));
  const nowOf = deps.now ?? Date.now;

  function cleanNow(mode: "manual" | "auto" = "manual"): CleanStorageResult {
    const now = nowOf();
    const isBusy = () => deps.busy() || (mode === "auto" && (deps.enginesLive?.() ?? false));
    if (isBusy()) return { ok: false, busy: true, freedBytes: 0, removedEntries: 0 };

    const botsSnapshot = deps.bots();
    const base = cleanWorkspaceStorage({
      dataDir: deps.dataDir,
      home: deps.home,
      includeHomeCaches: deps.includeHomeCaches,
      busy: isBusy,
      knownBotIds: new Set(botsSnapshot.map((bot) => bot.id)),
      knownThreadIds: deps.knownThreadIds(),
    });
    if (!base.ok || base.busy) return base;

    let freedBytes = base.freedBytes;
    let removedEntries = base.removedEntries;
    let expiredCursors = 0;

    const aiDays = deps.aiHistoryRetentionDays ? deps.aiHistoryRetentionDays() : 7;
    if (aiDays !== null && aiDays >= 1) {
      const configuredAiMs = aiDays * DAY_MS;
      expiredCursors = expireIdleResumeCursors({
        bots: deps.bots(),
        busy: deps.threadBusy,
        openDirectHandoff: deps.openDirectHandoff,
        clearCursors: deps.clearCursors,
        staleMs: configuredAiMs,
        now,
      });

      const liveRefs = collectLiveAiReferences(deps.bots());
      const ai = cleanAiEngineHistory({
        dataDir: deps.dataDir,
        home: deps.home,
        includeHomeEngines: deps.includeHomeCaches,
        liveSessionIds: liveRefs.sessionIds,
        liveSessionPaths: liveRefs.sessionPaths,
        idleMs: mode === "manual" ? Math.min(MANUAL_AI_HISTORY_IDLE_MS, configuredAiMs) : configuredAiMs,
        homeFloorIdleMs: configuredAiMs,
        now,
      });
      freedBytes += ai.freedBytes;
      removedEntries += ai.removedEntries;
    }

    const protectedThreads = deps.protectedRoutineThreads?.();
    const routineDays = deps.routineWorkspaceRetentionDays();
    if (routineDays !== null && routineDays >= 1) {
      const routineRes = cleanOldRoutineWorkspaces({
        dataDir: deps.dataDir,
        bots: deps.bots(),
        retentionDays: routineDays,
        busy: deps.threadBusy,
        openDirectHandoff: deps.openDirectHandoff,
        keptThreadIds: protectedThreads,
        now,
      });
      freedBytes += routineRes.freedBytes;
      removedEntries += routineRes.removedEntries;
    }

    const idleDays = deps.idleWorkspaceRetentionDays?.() ?? null;
    if (idleDays !== null && idleDays >= 1) {
      const idleRes = cleanIdleBotGeneratedFiles({
        dataDir: deps.dataDir,
        bots: deps.bots(),
        retentionDays: idleDays,
        busy: deps.threadBusy,
        openDirectHandoff: deps.openDirectHandoff,
        keptThreadIds: protectedThreads,
        now,
      });
      freedBytes += idleRes.freedBytes;
      removedEntries += idleRes.removedEntries;
    }

    if (mode === "manual" || freedBytes > 0) deps.onCleaned?.();
    if (mode === "auto" && (freedBytes > 0 || expiredCursors > 0)) {
      log(`[storage-upkeep] freed ${formatMib(freedBytes)} (${removedEntries} entries, ${expiredCursors} stale session cursors retired)`);
    }
    return { ok: true, freedBytes, removedEntries };
  }

  function start(): void {
    schedulePasses(
      join(deps.dataDir, STORAGE_AUTO_CLEAN_STAMP),
      PASS_EVERY_MS,
      async () => {
        try {
          const res = cleanNow("auto");
          return res.ok && !res.busy;
        } catch (error) {
          log(`[storage-upkeep] automatic pass failed: ${error instanceof Error ? error.message : String(error)}`);
          return false;
        }
      },
      nowOf,
    );
  }

  return { cleanNow, start };
}
