import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { api, type ConfigStatus } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { SETTINGS_INLINE_INPUT, SettingRow, SettingsGroup, SettingsRows, Switch } from "./SettingsPrimitives";

const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 3650;
const DEFAULT_AI_RETENTION_DAYS = 7;
const DEFAULT_ROUTINE_RETENTION_DAYS = 14;
const DEFAULT_IDLE_FILES_RETENTION_DAYS = 14;

type CleanupKnob = "ai" | "routine" | "botFiles";

function parseDays(value: string): number | null {
  const days = Number(value);
  return Number.isInteger(days) && days >= MIN_RETENTION_DAYS && days <= MAX_RETENTION_DAYS ? days : null;
}

interface DaysCleanupRowProps {
  knob: CleanupKnob;
  switchId: string;
  inputId: string;
  titleKey: LocaleKey;
  plainKey: LocaleKey;
  shortKey: LocaleKey;
  enableKey: LocaleKey;
  confirmedDays: number | null;
  defaultDays: number;
  pendingKnob: CleanupKnob | null;
  error: string;
  errorKnob: CleanupKnob | null;
  onClearError: () => void;
  onInvalid: (knob: CleanupKnob) => void;
  onSave: (knob: CleanupKnob, days: number | null) => void;
}

function DaysCleanupRow({
  knob, switchId, inputId, titleKey, plainKey, shortKey, enableKey,
  confirmedDays, defaultDays, pendingKnob, error, errorKnob, onClearError, onInvalid, onSave,
}: DaysCleanupRowProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? (confirmedDays === null ? String(defaultDays) : String(confirmedDays));
  const hasError = Boolean(error) && errorKnob === knob;
  const isSaving = pendingKnob === knob;
  const busy = pendingKnob !== null;

  useEffect(() => {
    if (draft !== null && confirmedDays !== null && String(confirmedDays) === draft) setDraft(null);
  }, [confirmedDays, draft]);

  const toggle = (enabled: boolean) => {
    if (!enabled) {
      setDraft(null);
      onClearError();
      onSave(knob, null);
      return;
    }
    const days = parseDays(value);
    if (days === null) {
      onInvalid(knob);
      return;
    }
    onSave(knob, days);
  };

  const commit = () => {
    if (confirmedDays === null) return;
    const days = parseDays(value);
    if (days === null) {
      onInvalid(knob);
      return;
    }
    if (days === confirmedDays) {
      setDraft(null);
      onClearError();
      return;
    }
    onSave(knob, days);
  };

  const message = isSaving ? <span role="status">{t("settings.storage.routineCleanup.saving")}</span>
    : hasError ? <span role="alert" className="text-danger">{error}</span> : undefined;

  return (
    <SettingRow
      title={t(titleKey)}
      subtitle={confirmedDays !== null ? (
        <>
          {t(shortKey)}
          <span className="mt-1 flex items-center gap-2 text-[13px] leading-5 text-ink-secondary">
            <input
              id={inputId}
              type="number"
              min={MIN_RETENTION_DAYS}
              max={MAX_RETENTION_DAYS}
              step={1}
              inputMode="numeric"
              value={value}
              disabled={busy}
              aria-invalid={hasError}
              aria-label={t(enableKey)}
              onChange={(event) => {
                setDraft(event.target.value);
                onClearError();
              }}
              onBlur={commit}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
              className={cn(SETTINGS_INLINE_INPUT, hasError && "border-danger/60")}
            />
            {t("settings.storage.routineCleanup.unit")}
          </span>
        </>
      ) : t(plainKey)}
      message={message}
    >
      <Switch
        id={switchId}
        checked={confirmedDays !== null}
        disabled={busy}
        aria-label={t(titleKey)}
        onClick={() => toggle(confirmedDays === null)}
      />
    </SettingRow>
  );
}

export function RoutineWorkspaceCleanupSettings() {
  const state = useStoreSelector((s) => ({ config: s.config }), sameFields);
  const dispatch = useStoreDispatch();
  const rawAiDays = state.config?.threads?.aiHistoryRetentionDays;
  const confirmedAiDays = rawAiDays === 0 ? null : (rawAiDays ?? DEFAULT_AI_RETENTION_DAYS);
  const confirmedRoutineDays = state.config?.threads?.routineWorkspaceRetentionDays ?? null;
  const confirmedIdleDays = state.config?.threads?.idleWorkspaceRetentionDays ?? null;

  const [pendingKnob, setPendingKnob] = useState<CleanupKnob | null>(null);
  const [error, setError] = useState("");
  const [errorKnob, setErrorKnob] = useState<CleanupKnob | null>(null);
  const saving = useRef(false);

  const clearError = () => {
    setError("");
    setErrorKnob(null);
  };

  const markInvalid = (knob: CleanupKnob) => {
    setError(t("settings.storage.routineCleanup.invalid"));
    setErrorKnob(knob);
  };

  const save = async (knob: CleanupKnob, days: number | null) => {
    if (saving.current) return;
    saving.current = true;
    setPendingKnob(knob);
    clearError();
    const threadsPatch = knob === "ai"
      ? { aiHistoryRetentionDays: days === null ? 0 : days }
      : knob === "routine"
        ? { routineWorkspaceRetentionDays: days }
        : { idleWorkspaceRetentionDays: days };
    try {
      const config: ConfigStatus = await api("/api/config", {
        method: "PATCH",
        body: JSON.stringify({ threads: threadsPatch }),
      });
      dispatch({ type: "configStatus", config });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("settings.storage.routineCleanup.error"));
      setErrorKnob(knob);
    } finally {
      saving.current = false;
      setPendingKnob(null);
    }
  };

  return (
    <SettingsGroup label={t("settings.storage.routineCleanup.section")} block="storage-routine-cleanup">
      <SettingsRows>
        <DaysCleanupRow
          knob="ai"
          switchId="ai-history-retention-enabled"
          inputId="ai-history-retention-days"
          titleKey="settings.storage.aiCleanup.title"
          plainKey="settings.storage.aiCleanup.plain"
          shortKey="settings.storage.aiCleanup.short"
          enableKey="settings.storage.aiCleanup.enable"
          confirmedDays={confirmedAiDays}
          defaultDays={DEFAULT_AI_RETENTION_DAYS}
          pendingKnob={pendingKnob}
          error={error}
          errorKnob={errorKnob}
          onClearError={clearError}
          onInvalid={markInvalid}
          onSave={(k, d) => void save(k, d)}
        />
        <DaysCleanupRow
          knob="routine"
          switchId="routine-files-retention-enabled"
          inputId="routine-files-retention-days"
          titleKey="settings.storage.routineCleanup.title"
          plainKey="settings.storage.routineCleanup.plain"
          shortKey="settings.storage.routineCleanup.short"
          enableKey="settings.storage.routineCleanup.enable"
          confirmedDays={confirmedRoutineDays}
          defaultDays={DEFAULT_ROUTINE_RETENTION_DAYS}
          pendingKnob={pendingKnob}
          error={error}
          errorKnob={errorKnob}
          onClearError={clearError}
          onInvalid={markInvalid}
          onSave={(k, d) => void save(k, d)}
        />
        <DaysCleanupRow
          knob="botFiles"
          switchId="bot-files-retention-enabled"
          inputId="bot-files-retention-days"
          titleKey="settings.storage.botFilesCleanup.title"
          plainKey="settings.storage.botFilesCleanup.plain"
          shortKey="settings.storage.botFilesCleanup.short"
          enableKey="settings.storage.botFilesCleanup.enable"
          confirmedDays={confirmedIdleDays}
          defaultDays={DEFAULT_IDLE_FILES_RETENTION_DAYS}
          pendingKnob={pendingKnob}
          error={error}
          errorKnob={errorKnob}
          onClearError={clearError}
          onInvalid={markInvalid}
          onSave={(k, d) => void save(k, d)}
        />
      </SettingsRows>
    </SettingsGroup>
  );
}
