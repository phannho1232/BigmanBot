import type { HTMLAttributes } from "react";
import {
  AlertCircle,
  BarChart3,
  Building2,
  Compass,
  MessagesSquare,
  Moon,
  Play,
  Sun,
  SunMoon,
  Users,
  UsersRound,
} from "lucide-react";

import type { OfficeLightingMode } from "./VirtualOfficeScene";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { teamMapBotCount } from "@/lib/team-map";
import type { OfficeKpiSummary } from "@/lib/virtual-office-kpi";

export function VirtualOfficeHeader({
  dragProps,
  botCount,
  workingCount,
  talkingCount,
  waitingCount = 0,
  activeHandoffs,
  kpi,
  roundtableOpen,
  roundtableAttendeeCount,
  kpiOpen,
  demoActive,
  lightingMode,
  lightingLabel,
  onOpenWaitingQueue,
  onToggleRoundtable,
  onToggleKpi,
  onToggleDemo,
  onCycleLighting,
  onResetCamera,
  onOpenTeamMap,
}: {
  dragProps: HTMLAttributes<HTMLElement>;
  botCount: number;
  workingCount: number;
  talkingCount: number;
  waitingCount?: number;
  activeHandoffs: number;
  kpi: OfficeKpiSummary;
  roundtableOpen: boolean;
  roundtableAttendeeCount: number;
  kpiOpen: boolean;
  demoActive: boolean;
  lightingMode: OfficeLightingMode;
  lightingLabel: string;
  onOpenWaitingQueue?: () => void;
  onToggleRoundtable: () => void;
  onToggleKpi: () => void;
  onToggleDemo: () => void;
  onCycleLighting: () => void;
  onResetCamera: () => void;
  onOpenTeamMap: () => void;
}) {
  return (
    <header
      {...dragProps}
      className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-hairline/40 px-5 py-2.5 max-md:ps-12"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Building2 size={18} aria-hidden="true" className="text-accent" />
        <h1 className="text-[17px] font-semibold tracking-[-0.01em]">{t("office3d.title")}</h1>
        <span className="tabular-nums text-[12px] text-ink-secondary">{teamMapBotCount(botCount)}</span>
        {botCount > 0 && (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
              workingCount > 0 ? "bg-success/15 text-success" : "bg-control text-ink-secondary",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 rounded-full",
                workingCount > 0 ? "animate-pulse bg-success motion-reduce:animate-none" : "bg-ink-secondary/45",
              )}
            />
            {workingCount > 0
              ? t("office3d.workingCount", { count: workingCount })
              : talkingCount > 0
                ? t("office3d.talkingCount", { count: talkingCount })
                : t("office3d.allIdle")}
          </span>
        )}
        {workingCount > 0 && talkingCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-accent">
            <MessagesSquare size={11} aria-hidden="true" />
            {t("office3d.talkingCount", { count: talkingCount })}
          </span>
        )}
        {waitingCount > 0 && onOpenWaitingQueue && (
          <button
            type="button"
            onClick={onOpenWaitingQueue}
            className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-warning transition-colors hover:bg-warning/25"
          >
            <AlertCircle size={11} aria-hidden="true" />
            {t("office3d.waitingCount", { count: waitingCount })}
          </button>
        )}
        {activeHandoffs > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-accent">
            {t("office3d.handoffActive", { count: activeHandoffs })}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {botCount >= 2 && (
          <button
            type="button"
            data-office-roundtable-toggle
            onClick={onToggleRoundtable}
            aria-pressed={roundtableOpen}
            title={t("office3d.roundtable.buttonHint")}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium transition-colors motion-reduce:transition-none",
              roundtableOpen
                ? "border-accent/60 bg-accent/15 text-ink"
                : "border-hairline/60 bg-panel text-ink-secondary hover:bg-control hover:text-ink",
            )}
          >
            <Users size={14} aria-hidden="true" className={cn(roundtableOpen ? "text-accent" : "text-ink-secondary")} />
            <span>
              {roundtableOpen
                ? t("office3d.roundtable.buttonActive", { count: roundtableAttendeeCount })
                : t("office3d.roundtable.button")}
            </span>
          </button>
        )}

        {botCount > 0 && (
          <button
            type="button"
            data-office-kpi-toggle
            onClick={onToggleKpi}
            aria-pressed={kpiOpen}
            title={t("office3d.kpi.buttonHint")}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium transition-colors motion-reduce:transition-none",
              kpiOpen
                ? "border-accent/60 bg-accent/15 text-ink"
                : "border-hairline/60 bg-panel text-ink-secondary hover:bg-control hover:text-ink",
            )}
          >
            <BarChart3 size={14} aria-hidden="true" className={cn(kpiOpen ? "text-accent" : "text-ink-secondary")} />
            <span>{t("office3d.kpi.button")}</span>
            {kpi.alertCount > 0 && (
              <span
                className={cn(
                  "inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums text-danger-ink",
                  kpi.health === "critical" ? "bg-danger" : "bg-warning text-ink",
                )}
              >
                {kpi.alertCount}
              </span>
            )}
          </button>
        )}

        {botCount > 0 && (botCount <= 16 || demoActive) && (
          <button
            type="button"
            data-office-demo-toggle
            onClick={onToggleDemo}
            aria-pressed={demoActive}
            title={t("office3d.simulateHint")}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium transition-colors motion-reduce:transition-none",
              demoActive
                ? "border-success/60 bg-success/15 text-success"
                : "border-hairline/60 bg-panel text-ink-secondary hover:bg-control hover:text-ink",
            )}
          >
            <Play size={13} aria-hidden="true" className={cn(demoActive && "fill-current")} />
            <span>{demoActive ? t("office3d.simulating") : t("office3d.simulate")}</span>
          </button>
        )}

        <button
          type="button"
          data-office-lighting-toggle
          onClick={onCycleLighting}
          title={lightingLabel}
          aria-label={lightingLabel}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-panel px-3 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-control hover:text-ink motion-reduce:transition-none"
        >
          {lightingMode === "day" ? (
            <Sun size={14} aria-hidden="true" className="text-warning" />
          ) : lightingMode === "night" ? (
            <Moon size={14} aria-hidden="true" className="text-accent" />
          ) : (
            <SunMoon size={14} aria-hidden="true" />
          )}
          <span className="max-sm:hidden">{lightingLabel}</span>
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          title={t("office3d.resetCamera")}
          aria-label={t("office3d.resetCamera")}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-panel px-3 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-control hover:text-ink motion-reduce:transition-none"
        >
          <Compass size={14} aria-hidden="true" />
          <span className="max-lg:hidden">{t("office3d.resetCamera")}</span>
        </button>

        <button
          type="button"
          onClick={onOpenTeamMap}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-panel px-3 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-control hover:text-ink motion-reduce:transition-none"
        >
          <UsersRound size={14} aria-hidden="true" />
          <span>{t("office3d.openTeamMap")}</span>
        </button>
      </div>
    </header>
  );
}
