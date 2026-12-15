import { useRef, useState } from "react";
import {
  Compass,
  Handshake,
  HelpCircle,
  MessageCircle,
  Users,
  X,
} from "lucide-react";

import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { OfficeDesk, OfficeZone } from "@/lib/virtual-office";

export type OfficeStatusFilter = "all" | "working" | "talking" | "waiting" | "idle";

export function matchesOfficeStatusFilter(
  desk: Pick<OfficeDesk, "posture">,
  filter: OfficeStatusFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "working") return desk.posture === "typing";
  if (filter === "talking") return desk.posture === "talking";
  if (filter === "waiting") return desk.posture === "waiting";
  return desk.posture === "idle" || desk.posture === "offline";
}

export function VirtualOfficeGuideBar({
  desks,
  zones,
  statusFilter,
  onStatusFilterChange,
  onFocusZone,
  onResetCamera,
}: {
  desks: readonly Pick<OfficeDesk, "posture">[];
  zones: readonly Pick<OfficeZone, "key" | "name" | "accentHex" | "desks">[];
  statusFilter: OfficeStatusFilter;
  onStatusFilterChange: (next: OfficeStatusFilter) => void;
  onFocusZone: (zoneKey: string) => void;
  onResetCamera: () => void;
}) {
  const [guideOpen, setGuideOpen] = useState(false);
  const guideRef = useRef<HTMLDivElement>(null);
  usePopoverDismiss(guideOpen, guideRef, () => setGuideOpen(false));

  if (desks.length === 0) return null;

  let workingCount = 0;
  let talkingCount = 0;
  let waitingCount = 0;
  let idleCount = 0;
  for (const desk of desks) {
    if (desk.posture === "typing") workingCount += 1;
    else if (desk.posture === "talking") talkingCount += 1;
    else if (desk.posture === "waiting") waitingCount += 1;
    else idleCount += 1;
  }

  const legendItems: Array<{
    key: OfficeStatusFilter;
    label: string;
    count: number;
    dotClass: string;
    activeClass: string;
  }> = [
    {
      key: "working",
      label: t("office3d.legend.working"),
      count: workingCount,
      dotClass: "bg-success",
      activeClass: "border-success/60 bg-success/15 text-ink",
    },
    {
      key: "talking",
      label: t("office3d.legend.talking"),
      count: talkingCount,
      dotClass: "bg-accent",
      activeClass: "border-accent/60 bg-accent/15 text-ink",
    },
    {
      key: "waiting",
      label: t("office3d.legend.waiting"),
      count: waitingCount,
      dotClass: "bg-warning",
      activeClass: "border-warning/60 bg-warning/15 text-ink",
    },
    {
      key: "idle",
      label: t("office3d.legend.idle"),
      count: idleCount,
      dotClass: "bg-ink-tertiary",
      activeClass: "border-hairline bg-control text-ink",
    },
  ];

  const toggleFilter = (key: OfficeStatusFilter) => {
    onStatusFilterChange(statusFilter === key ? "all" : key);
  };

  return (
    <div
      data-office-legend
      className="relative z-25 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline/50 bg-panel/85 px-5 py-1.5 text-[12px] max-md:ps-12"
    >
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          data-office-filter="all"
          aria-pressed={statusFilter === "all"}
          onClick={() => onStatusFilterChange("all")}
          className={cn(
            "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px] font-medium transition-colors motion-reduce:transition-none",
            statusFilter === "all"
              ? "border-accent/60 bg-accent/15 text-ink"
              : "border-transparent text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
          )}
        >
          <span>{t("office3d.legend.all")}</span>
          <span className="tabular-nums text-[11px] text-ink-tertiary">{desks.length}</span>
        </button>

        {legendItems.map((item) => {
          const active = statusFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              data-office-filter={item.key}
              aria-pressed={active}
              onClick={() => toggleFilter(item.key)}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px] font-medium transition-colors motion-reduce:transition-none",
                active
                  ? item.activeClass
                  : "border-transparent text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
              )}
            >
              <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", item.dotClass)} />
              <span>{item.label}</span>
              <span className="tabular-nums text-[11px] text-ink-tertiary">{item.count}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5">
        {zones.length > 1 && (
          <div className="hidden items-center gap-1 lg:flex">
            {zones.slice(0, 5).map((zone) => (
              <button
                key={zone.key || "__general__"}
                type="button"
                data-office-jump-zone={zone.key}
                onClick={() => onFocusZone(zone.key)}
                title={t("office3d.zone.focusHint", { name: zone.name })}
                style={{ borderColor: `color-mix(in srgb, ${zone.accentHex} 45%, transparent)` }}
                className="inline-flex h-6 max-w-[116px] items-center gap-1.5 rounded-full border bg-card px-2.5 text-[11.5px] font-medium text-ink transition-colors hover:bg-control motion-reduce:transition-none"
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: zone.accentHex }}
                />
                <span className="truncate">{zone.name}</span>
              </button>
            ))}
            {zones.length > 5 && (
              <button
                type="button"
                onClick={onResetCamera}
                className="inline-flex h-6 items-center rounded-full px-1.5 text-[11px] font-medium text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink"
              >
                +{zones.length - 5}
              </button>
            )}
          </div>
        )}

        <div ref={guideRef} className="relative">
          <button
            type="button"
            data-office-guide-toggle
            aria-expanded={guideOpen}
            aria-controls="office3d-quick-guide"
            onClick={() => setGuideOpen((value) => !value)}
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-[12px] font-medium transition-colors motion-reduce:transition-none",
              guideOpen
                ? "border-accent/60 bg-accent/15 text-ink"
                : "border-hairline/60 bg-card text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
            )}
          >
            <HelpCircle size={13} aria-hidden="true" />
            <span>{t("office3d.guide.button")}</span>
          </button>

          {guideOpen && (
            <div
              id="office3d-quick-guide"
              data-office-guide-card
              className="popover-surface animate-pop-in motion-reduce:animate-none absolute end-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-hairline bg-menu p-3.5 text-ink shadow-xl"
            >
              <div className="flex items-center justify-between gap-2 pb-2">
                <span className="text-[13px] font-semibold text-ink">{t("office3d.guide.title")}</span>
                <button
                  type="button"
                  aria-label={t("common.close")}
                  onClick={() => setGuideOpen(false)}
                  className="rounded-md p-1 text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <ul className="space-y-2.5 text-[12px] leading-4 text-ink-secondary">
                <li className="flex items-start gap-2.5">
                  <MessageCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                  <div>
                    <span className="font-medium text-ink">{t("office3d.guide.clickBotTitle")}</span>{" "}
                    <span>{t("office3d.guide.clickBotBody")}</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <Handshake size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-success" />
                  <div>
                    <span className="font-medium text-ink">{t("office3d.guide.dragPairTitle")}</span>{" "}
                    <span>{t("office3d.guide.dragPairBody")}</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <Users size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />
                  <div>
                    <span className="font-medium text-ink">{t("office3d.guide.dragTableTitle")}</span>{" "}
                    <span>{t("office3d.guide.dragTableBody")}</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <Compass size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-secondary" />
                  <div>
                    <span className="font-medium text-ink">{t("office3d.guide.cameraTitle")}</span>{" "}
                    <span>{t("office3d.guide.cameraBody")}</span>
                  </div>
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
