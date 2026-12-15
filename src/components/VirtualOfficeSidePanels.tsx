import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Focus,
  MessagesSquare,
  Search,
  X,
} from "lucide-react";

import { matchesOfficeStatusFilter, type OfficeStatusFilter } from "./VirtualOfficeGuideBar";
import { OFFICE_BOT_DRAG_MIME } from "./VirtualOfficeSceneHud";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { OfficeBotInput, OfficeDesk, OfficeZone } from "@/lib/virtual-office";
import {
  formatCompactNumber,
  formatUsdAmount,
  type OfficeKpiAlert,
  type OfficeKpiSummary,
} from "@/lib/virtual-office-kpi";

function postureMeta(posture: OfficeDesk["posture"]): {
  label: string;
  dotClass: string;
  badgeClass: string;
} {
  switch (posture) {
    case "typing":
      return {
        label: t("office3d.status.working"),
        dotClass: "animate-pulse bg-success motion-reduce:animate-none",
        badgeClass: "bg-success/15 text-success",
      };
    case "talking":
      return {
        label: t("office3d.status.talking"),
        dotClass: "animate-pulse bg-accent motion-reduce:animate-none",
        badgeClass: "bg-accent/15 text-accent",
      };
    case "waiting":
      return {
        label: t("office3d.status.waiting"),
        dotClass: "animate-pulse bg-warning motion-reduce:animate-none",
        badgeClass: "bg-warning/15 text-warning",
      };
    case "offline":
      return {
        label: t("office3d.status.offline"),
        dotClass: "bg-danger",
        badgeClass: "bg-danger/15 text-danger",
      };
    default:
      return {
        label: t("office3d.status.idle"),
        dotClass: "bg-ink-tertiary",
        badgeClass: "bg-control text-ink-tertiary",
      };
  }
}

export function VirtualOfficeRosterSidebar<T extends OfficeBotInput>({
  desks,
  zones,
  botDisplayNames,
  selectedBotId,
  activePair,
  roundtableOpen,
  roundtableAttendeeIds,
  statusFilter = "all",
  onStatusFilterChange,
  onFocusZone,
  onPairBots,
  onFocusBotDesk,
}: {
  desks: readonly OfficeDesk<T>[];
  zones: readonly OfficeZone<T>[];
  botDisplayNames: Readonly<Record<string, string>>;
  selectedBotId: string | null;
  activePair: { visitorBotId: string; hostBotId: string } | null;
  roundtableOpen: boolean;
  roundtableAttendeeIds: readonly string[];
  statusFilter?: OfficeStatusFilter;
  onStatusFilterChange?: (filter: OfficeStatusFilter) => void;
  onFocusZone?: (zoneKey: string) => void;
  onPairBots: (sourceBotId: string, targetBotId: string) => void;
  onFocusBotDesk: (botId: string) => void;
}) {
  const [rosterOpen, setRosterOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [rosterDragBotId, setRosterDragBotId] = useState<string | null>(null);
  const [rosterHoverBotId, setRosterHoverBotId] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const groupedZones = useMemo(() => {
    const groups = zones.length > 0
      ? zones.map((zone) => ({
        key: zone.key,
        name: zone.name,
        accentHex: zone.accentHex,
        desks: zone.desks,
      }))
      : [{ key: "", name: "", accentHex: "#2563EB", desks }];

    return groups
      .map((group) => ({
        ...group,
        filteredDesks: group.desks.filter((desk) => {
          if (!matchesOfficeStatusFilter(desk, statusFilter)) return false;
          if (!normalizedQuery) return true;
          const name = (botDisplayNames[desk.bot.id] ?? desk.bot.name).toLowerCase();
          return name.includes(normalizedQuery) || group.name.toLowerCase().includes(normalizedQuery);
        }),
      }))
      .filter((group) => group.filteredDesks.length > 0);
  }, [zones, desks, statusFilter, normalizedQuery, botDisplayNames]);

  if (desks.length === 0) return null;

  const totalVisible = groupedZones.reduce((sum, group) => sum + group.filteredDesks.length, 0);
  const showZoneHeaders = zones.length > 1 || (zones.length === 1 && Boolean(zones[0]?.name));

  return (
    <aside className="pointer-events-auto absolute start-4 top-4 z-20 flex max-h-[calc(100%-8.5rem)] w-56 max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-xl border border-hairline/70 bg-panel/95 shadow-lg backdrop-blur-xs">
      <button
        type="button"
        onClick={() => setRosterOpen((value) => !value)}
        aria-expanded={rosterOpen}
        className="flex w-full shrink-0 items-center justify-between gap-2 px-3.5 py-2.5 text-start text-[12px] font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
      >
        <span className="tabular-nums">
          {t("office3d.roster")} · {desks.length}
        </span>
        {rosterOpen ? (
          <ChevronUp size={14} aria-hidden="true" className="text-ink-secondary" />
        ) : (
          <ChevronDown size={14} aria-hidden="true" className="text-ink-secondary" />
        )}
      </button>

      {rosterOpen && (
        <div className="flex min-h-0 flex-1 flex-col border-t border-hairline/40">
          {desks.length >= 6 && (
            <div className="shrink-0 px-2 pt-2">
              <div className="relative flex items-center">
                <Search size={13} aria-hidden="true" className="pointer-events-none absolute start-2.5 text-ink-tertiary" />
                <input
                  type="text"
                  dir="auto"
                  data-office-roster-search
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  aria-label={t("office3d.rosterSearch")}
                  placeholder={t("office3d.rosterSearch")}
                  className="h-7 w-full rounded-lg border border-hairline/60 bg-inset pe-7 ps-7 text-[12px] text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label={t("office3d.rosterClearSearch")}
                    onClick={() => setSearchQuery("")}
                    className="absolute end-1.5 rounded p-0.5 text-ink-tertiary hover:text-ink"
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
            {totalVisible === 0 ? (
              <div className="rounded-lg bg-inset/60 px-3 py-4 text-center text-[12px] text-ink-secondary">
                <p>{t("office3d.rosterEmptyFilter")}</p>
                {(statusFilter !== "all" || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      onStatusFilterChange?.("all");
                    }}
                    className="mt-2 rounded-full border border-hairline bg-card px-2.5 py-0.5 text-[11px] font-medium text-ink hover:bg-control"
                  >
                    {t("office3d.rosterClearFilter")}
                  </button>
                )}
              </div>
            ) : (
              groupedZones.map((group) => (
                <div key={group.key || "__general__"} className="space-y-0.5">
                  {showZoneHeaders && group.name && (
                    <button
                      type="button"
                      data-office-roster-zone={group.key}
                      onClick={() => onFocusZone?.(group.key)}
                      title={t("office3d.zone.focusHint", { name: group.name })}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-start text-[11px] font-semibold text-ink-secondary transition-colors hover:bg-ink/[0.06] hover:text-ink"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: group.accentHex }}
                        />
                        <span className="truncate">{group.name}</span>
                      </span>
                      <span className="tabular-nums text-[10.5px] text-ink-tertiary">
                        {group.filteredDesks.length}
                      </span>
                    </button>
                  )}

                  {group.filteredDesks.map((desk) => {
                    const name = botDisplayNames[desk.bot.id] ?? desk.bot.name;
                    const active = selectedBotId === desk.bot.id;
                    const pairActive = activePair?.visitorBotId === desk.bot.id || activePair?.hostBotId === desk.bot.id;
                    const roundtableActive = roundtableOpen && roundtableAttendeeIds.includes(desk.bot.id);
                    const dropHovered = rosterHoverBotId === desk.bot.id;
                    const meta = postureMeta(desk.posture);

                    return (
                      <button
                        key={desk.bot.id}
                        type="button"
                        data-office-roster-bot={desk.bot.id}
                        draggable
                        onDragStart={(event) => {
                          setRosterDragBotId(desk.bot.id);
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData(OFFICE_BOT_DRAG_MIME, desk.bot.id);
                          event.dataTransfer.setData("text/plain", desk.bot.id);
                        }}
                        onDragEnd={() => {
                          setRosterDragBotId(null);
                          setRosterHoverBotId(null);
                        }}
                        onDragOver={(event) => {
                          const sourceId = event.dataTransfer.getData(OFFICE_BOT_DRAG_MIME)
                            || event.dataTransfer.getData("text/plain")
                            || rosterDragBotId;
                          if (!sourceId || sourceId === desk.bot.id) return;
                          event.preventDefault();
                          setRosterHoverBotId(desk.bot.id);
                        }}
                        onDragLeave={() => {
                          if (rosterHoverBotId === desk.bot.id) setRosterHoverBotId(null);
                        }}
                        onDrop={(event) => {
                          const sourceId = event.dataTransfer.getData(OFFICE_BOT_DRAG_MIME)
                            || event.dataTransfer.getData("text/plain")
                            || rosterDragBotId;
                          setRosterHoverBotId(null);
                          setRosterDragBotId(null);
                          if (!sourceId || sourceId === desk.bot.id) return;
                          event.preventDefault();
                          onPairBots(sourceId, desk.bot.id);
                        }}
                        onClick={() => onFocusBotDesk(desk.bot.id)}
                        className={cn(
                          "flex w-full cursor-grab items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12px] transition-colors active:cursor-grabbing motion-reduce:transition-none",
                          dropHovered
                            ? "bg-success/20 font-medium text-ink ring-1 ring-success/50"
                            : active || pairActive || roundtableActive
                              ? "bg-accent/15 font-medium text-ink"
                              : "text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn("size-2 shrink-0 rounded-full", meta.dotClass)}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium text-ink">{name}</span>
                        {desk.role === "chief" && (
                          <Crown size={11} aria-hidden="true" className="shrink-0 text-warning" />
                        )}
                        {desk.posture === "talking" ? (
                          <span className={cn("inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-medium", meta.badgeClass)}>
                            <MessagesSquare size={10} aria-hidden="true" />
                            <span>{meta.label}</span>
                          </span>
                        ) : (
                          <span className={cn("shrink-0 rounded-full px-1.5 py-0.2 text-[10px] font-medium", meta.badgeClass)}>
                            {meta.label}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

export function VirtualOfficeKpiDrawer({
  kpi,
  onFocusWall,
  onClose,
  onSelectAlert,
  onFocusDepartmentLead,
  onOpenUsage,
  onOpenRoutines,
}: {
  kpi: OfficeKpiSummary;
  onFocusWall: () => void;
  onClose: () => void;
  onSelectAlert: (alert: OfficeKpiAlert) => void;
  onFocusDepartmentLead: (botId: string) => void;
  onOpenUsage: () => void;
  onOpenRoutines: () => void;
}) {
  return (
    <aside
      data-office-kpi-panel
      aria-label={t("office3d.kpi.panelTitle")}
      className="pointer-events-auto absolute end-4 top-4 z-20 flex max-h-[calc(100%-5.25rem)] w-92 max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-xl border border-hairline/70 bg-panel/95 shadow-xl backdrop-blur-xs"
    >
      <div className="flex items-center justify-between gap-2 border-b border-hairline/40 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <BarChart3 size={15} aria-hidden="true" className="shrink-0 text-accent" />
          <h2 className="truncate text-[13px] font-semibold text-ink">{t("office3d.kpi.panelTitle")}</h2>
          {kpi.isSimulatedUsage && (
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-medium text-accent">
              {t("office3d.kpi.demoBadge")}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-office-kpi-focus-wall
            onClick={onFocusWall}
            title={t("office3d.kpi.focusWall")}
            className="flex items-center gap-1 rounded-lg border border-hairline/60 bg-card px-2 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-control hover:text-ink"
          >
            <Focus size={12} aria-hidden="true" />
            <span>{t("office3d.kpi.focusWall")}</span>
          </button>
          <button
            type="button"
            aria-label={t("common.close")}
            onClick={onClose}
            className="rounded-lg p-1 text-ink-secondary hover:bg-control hover:text-ink"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="space-y-3 overflow-y-auto p-3.5">
        {kpi.alerts.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-warning/35 bg-warning/8 p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-warning">
              <AlertTriangle size={12} aria-hidden="true" />
              <span>{t("office3d.kpi.alertsTitle")}</span>
            </div>
            <div className="space-y-1">
              {kpi.alerts.map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => onSelectAlert(alert)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-panel/90 px-2.5 py-1.5 text-start text-[11px] font-medium text-ink transition-colors hover:bg-control"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className={cn("size-2 shrink-0 rounded-full", alert.severity === "danger" ? "bg-danger" : "bg-warning")} />
                    <span className="truncate">{alert.label}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-hairline/50 bg-card p-2.5">
            <span className="text-[11px] text-ink-secondary">{t("office3d.kpi.workforce")}</span>
            <div className="mt-1 text-[19px] font-semibold leading-none tabular-nums text-ink">{kpi.utilizationPct}%</div>
            <div className="mt-1.5 truncate text-[11px] text-ink-secondary">
              {t("office3d.kpi.workforceSub", {
                active: kpi.activeBots,
                total: kpi.totalBots,
                ready: kpi.readyBots,
              })}
            </div>
          </div>

          <div className="rounded-xl border border-hairline/50 bg-card p-2.5">
            <span className="text-[11px] text-ink-secondary">{t("office3d.kpi.throughput")}</span>
            <div className="mt-1 text-[19px] font-semibold leading-none tabular-nums text-ink">
              {t("office3d.kpi.throughputValue", { turns: formatCompactNumber(kpi.totalTurns) })}
            </div>
            <div className="mt-1.5 truncate text-[11px] text-ink-secondary">
              {t("office3d.kpi.throughputSub", { done: kpi.completedThreads, open: kpi.openThreads })}
            </div>
          </div>

          <div className="rounded-xl border border-hairline/50 bg-card p-2.5">
            <span className="text-[11px] text-ink-secondary">{t("office3d.kpi.routines")}</span>
            <div className="mt-1 text-[19px] font-semibold leading-none tabular-nums text-ink">
              {kpi.routineSuccessPct !== null
                ? `${kpi.routineSuccessPct}%`
                : kpi.enabledRoutines > 0
                  ? `${kpi.enabledRoutines}`
                  : "—"}
            </div>
            <div className="mt-1.5 truncate text-[11px] text-ink-secondary">
              {kpi.totalRoutines > 0
                ? t("office3d.kpi.routinesSub", {
                  enabled: kpi.enabledRoutines,
                  ok: kpi.weekRunsOk,
                  total: kpi.weekRunsTotal,
                })
                : t("office3d.kpi.routinesNone")}
            </div>
          </div>

          <div className="rounded-xl border border-hairline/50 bg-card p-2.5">
            <span className="text-[11px] text-ink-secondary">{t("office3d.kpi.tokens")}</span>
            <div className="mt-1 text-[19px] font-semibold leading-none tabular-nums text-ink">
              {formatCompactNumber(kpi.totalTokens)}
            </div>
            <div className="mt-1.5 truncate text-[11px] text-ink-secondary">
              {t("office3d.kpi.tokensSub", {
                cache: kpi.cacheHitPct,
                cost: kpi.hasReportedCost ? formatUsdAmount(kpi.totalCostUsd) : t("office3d.kpi.costUnreported"),
              })}
            </div>
          </div>
        </div>

        {kpi.monthlyBudgetUsd !== null && kpi.budgetUsedPct !== null && (
          <div className="rounded-xl border border-hairline/50 bg-card px-3 py-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-ink">{t("office3d.kpi.budgetLabel", { pct: kpi.budgetUsedPct })}</span>
              <span className="tabular-nums text-ink-secondary">
                {formatUsdAmount(kpi.totalCostUsd)} / {formatUsdAmount(kpi.monthlyBudgetUsd)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-inset">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  kpi.budgetUsedPct >= 100
                    ? "bg-danger"
                    : kpi.budgetUsedPct >= kpi.budgetWarnPct
                      ? "bg-warning"
                      : "bg-success",
                )}
                style={{ width: `${Math.min(100, kpi.budgetUsedPct)}%` }}
              />
            </div>
          </div>
        )}

        {kpi.departments.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="px-0.5 text-[11px] font-semibold text-ink-secondary">
              {t("office3d.kpi.departmentsTitle")}
            </h3>
            <div className="space-y-1.5">
              {kpi.departments.map((dept) => {
                const maxDeptTokens = Math.max(1, ...kpi.departments.map((d) => d.totalTokens));
                const barPct = dept.totalTokens > 0
                  ? Math.max(12, Math.round((dept.totalTokens / maxDeptTokens) * 100))
                  : dept.activityPct;
                return (
                  <button
                    key={dept.key || "__general__"}
                    type="button"
                    onClick={() => {
                      if (dept.leadBotId) onFocusDepartmentLead(dept.leadBotId);
                    }}
                    className="block w-full rounded-xl border border-hairline/45 bg-card px-3 py-2 text-start transition-colors hover:border-accent/40 hover:bg-control"
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-ink">
                        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: dept.accentHex }} />
                        <span className="truncate">{dept.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[11px] text-ink-secondary">
                        {t("office3d.kpi.deptStats", {
                          active: dept.activeBots,
                          total: dept.totalBots,
                          turns: dept.turns,
                          tokens: formatCompactNumber(dept.totalTokens),
                        })}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-inset">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, barPct)}%`, backgroundColor: dept.accentHex }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-hairline/40 px-3.5 py-2.5">
        <button
          type="button"
          onClick={onOpenUsage}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-hairline/60 bg-card px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-control hover:text-ink"
        >
          <Coins size={12} aria-hidden="true" />
          <span>{t("office3d.kpi.openUsage")}</span>
        </button>
        <button
          type="button"
          onClick={onOpenRoutines}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-hairline/60 bg-card px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-control hover:text-ink"
        >
          <CalendarClock size={12} aria-hidden="true" />
          <span>{t("office3d.kpi.openRoutines")}</span>
        </button>
      </div>
    </aside>
  );
}
